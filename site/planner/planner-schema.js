/* =====================================================================
 * planner-schema.js — 规划 Agent 输出契约与硬约束校验器
 * 纯计算模块：不依赖 DOM、不依赖网络、不读取 localStorage。
 * 契约来源：发给 WorkBuddy 的完整指令 · 第四/五部分。
 * 规则来源分类：'research' 研究证据 / 'practice' 公开实践 / 'project' 项目要求 / 'coach' 教练默认值。
 * ===================================================================== */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PlannerSchema = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var VERSION = 'planner-schema-1.0.0';

  /* ---------- 项目硬性要求（★⑤，来自用户文字规则 + 标准计划示例） ---------- */
  var PROJECT_RULES = [
    { id: 'PR01', text: '上下肢严格分课，不在同一课混合上肢与下肢抗阻主项。', source: 'project', ref: '示例计划/用户文字' },
    { id: 'PR02', text: '独立专项体能（田径场）每周最多一次，且不与上一周/下一周相邻；课后仅白名单无器械核心。', source: 'project', ref: '指令第四部分/R06' },
    { id: 'PR03', text: '仅中腿拉（动态）、高翻、颈后急推、高抓四个动作可设群聚/传统双模式；分腿挺举不得设为群聚。', source: 'project', ref: '指令第四部分/R04' },
    { id: 'PR04', text: '1×15 群聚必须解释为一大组内 15 个单次、单次之间有间歇，不是连续 15 次。', source: 'project', ref: '指令第四部分/R05' },
    { id: 'PR05', text: '奥举（高翻/颈后急推/分腿挺举）为功率主项，只做主项不进辅助，每组≤5 次。', source: 'project', ref: '用户文字规则' },
    { id: 'PR06', text: '储备/最大力量阶段群聚从 80% 开把递增；速度力量/专项阶段从 75% 开把。', source: 'coach', ref: '用户文字规则（教练默认值）' },
    { id: 'PR07', text: '增强式按阶段限制：储备期仅跳绳/跨步跳/跌落跳/POGO；速度力量与专项阶段才多样化。', source: 'project', ref: '用户文字规则' },
    { id: 'PR08', text: '主项组间歇 5–6 分钟，辅助 2–3 分钟。', source: 'coach', ref: '用户文字规则（教练默认值）' },
    { id: 'PR09', text: '辅助动作按弱项补强（后链/单侧/腘绳/内收肌/推拉等），不随机选动作。', source: 'project', ref: '用户文字规则' },
    { id: 'PR10', text: '周与周之间必须有可解释的变化，不得生成互相独立的复制周模板。', source: 'project', ref: '用户文字规则/指令阶段二' },
    { id: 'PR11', text: '负荷单位必须明确：杠铃总重/哑铃每手/单个器械/体重外加；单侧次数注明每侧或总计。', source: 'project', ref: '指令第五部分' },
    { id: 'PR12', text: 'RPE/RIR 是历史依据与后续调整输入，不得当作本次已完成事实自动递增负荷。', source: 'project', ref: '指令第六部分/第五部分' },
    { id: 'PR13', text: 'PAPE/法式对比块只算一个动作块，但必须计入其中的力量与跳跃剂量；替代主块后不得重复叠加原主块。', source: 'project', ref: '指令第四部分' },
    { id: 'PR14', text: '不得跨动作或跨单位虚构 1RM/工作重量；不得改写已完成或锁定历史。', source: 'project', ref: '指令第四部分' }
  ];

  /* ---------- 输出结构（指令第五部分）必填字段 ---------- */
  var CONTRACT = {
    assessment: ['goals', 'priorities', 'evidence', 'assumptions', 'informationGaps', 'coachConfirmations'],
    periodization: ['cycleGoal', 'phaseFocus', 'weeklyBudget', 'retestAndDeload', 'phaseTransitions'],
    days: ['date', 'type', 'availableMinutes', 'objective', 'blocks', 'estimatedMinutes', 'weeklyLoad'],
    block: ['id', 'type', 'exerciseId', 'purpose', 'order', 'prescription', 'rationale', 'stopRules', 'alternatives', 'evidenceIds'],
    prescription: ['sets', 'reps', 'duration', 'distance', 'intensity', 'loadValue', 'loadUnit', 'rest', 'sideBasis', 'quality'],
    progression: ['allowIncrease', 'hold', 'decrease', 'scope', 'ceiling', 'reviewCondition'],
    review: ['errors', 'warnings', 'provenance', 'decisions', 'approval'],
    provenance: ['inputs', 'exerciseLibraryVersion', 'evidenceVersion', 'promptVersion', 'model', 'validatorVersion', 'cost']
  };

  var PLAN_STATES = ['draft', 'needs_information', 'needs_review', 'approved', 'superseded', 'archived'];
  var JOB_STATES = ['queued', 'running', 'needs_information', 'awaiting_review', 'failed', 'cancelled', 'completed'];

  /* ---------- 双模式白名单（与 training.js DUAL 保持同源，静态副本用于无依赖校验） ---------- */
  var DUAL_IDS = ['mid_thigh_pull', 'power_clean', 'push_press_behind_neck', 'power_snatch'];

  /* ---------- 依赖数据入口：由宿主注入，保持本模块无副作用 ---------- */
  var deps = {
    exerciseById: function () { return null; },
    evidenceById: function () { return null; },
    equipmentIds: function () { return []; }
  };
  function configure(d) { Object.keys(deps).forEach(function (k) { if (d[k]) deps[k] = d[k]; }); }

  function has(obj, key) { return Object.prototype.hasOwnProperty.call(obj || {}, key); }
  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function path(prefix, key) { return prefix ? prefix + '.' + key : key; }
  function push(out, level, code, p, msg) {
    out.push({ level: level, code: code, path: p, message: msg });
  }

  /* ---------- 硬约束校验（一票否决） ---------- */
  function blocking(plan, snapshot, ctx) {
    var issues = [];
    ctx = ctx || {};
    if (!plan || typeof plan !== 'object') {
      push(issues, 'error', 'SCHEMA_MISSING', 'plan', '计划对象缺失');
      return issues;
    }
    // 顶层必需对象（block/prescription 是嵌套模板，不属于顶层）
    var TOP_LEVEL = ['assessment', 'periodization', 'days', 'progression', 'review', 'provenance'];
    TOP_LEVEL.forEach(function (section) {
      if (!has(plan, section)) push(issues, 'error', 'SCHEMA_MISSING', section, '缺少必需对象 ' + section);
    });
    ['assessment', 'periodization', 'progression', 'review', 'provenance'].forEach(function (section) {
      var obj = plan[section];
      if (!obj || typeof obj !== 'object') return;
      CONTRACT[section].forEach(function (f) {
        if (!has(obj, f)) push(issues, 'error', 'SCHEMA_FIELD', path(section, f), '缺少必需字段 ' + f);
      });
    });
    if (!Array.isArray(plan.days) || plan.days.length === 0) {
      push(issues, 'error', 'NO_DAYS', 'days', '没有任何训练日');
      return issues;
    }
    // days 数组元素字段
    plan.days.forEach(function (day, di) {
      CONTRACT.days.forEach(function (f) {
        if (!has(day, f)) push(issues, 'error', 'SCHEMA_FIELD', path('days[' + di + ']', f), '缺少必需字段 ' + f);
      });
    });

    var avail = (snapshot && snapshot.availability) || {};
    var allowedDates = avail.dates || null;
    var maxMinutes = avail.maxMinutes || 0;
    var banned = (snapshot && snapshot.restrictions && snapshot.restrictions.bannedExerciseIds) || [];
    var equip = deps.equipmentIds();

    var condByWeek = {};
    var sawCondOfWeek = {};
    var fieldDates = [];
    var dayIndex = {};

    plan.days.forEach(function (day, di) {
      var dp = 'days[' + di + ']';
      dayIndex[day.date] = di;
      if (!day.date || !/^\d{4}-\d{2}-\d{2}$/.test(day.date)) {
        push(issues, 'error', 'DATE_FORMAT', path(dp, 'date'), '日期格式必须为 YYYY-MM-DD');
      } else if (allowedDates && allowedDates.indexOf(day.date) < 0) {
        push(issues, 'error', 'DATE_UNAVAILABLE', path(dp, 'date'), '日期不在已确认可用日期内：' + day.date);
      }
      if (maxMinutes && isNum(day.estimatedMinutes) && day.estimatedMinutes > maxMinutes) {
        push(issues, 'error', 'SESSION_OVERRUN', path(dp, 'estimatedMinutes'),
          '本课含休息预计 ' + day.estimatedMinutes + ' 分钟，超过 ' + maxMinutes + ' 分钟课长');
      }
      var blocks = Array.isArray(day.blocks) ? day.blocks : [];
      blocks.forEach(function (b, bi) {
        var bp = path(dp, 'blocks[' + bi + ']');
        var ex = deps.exerciseById(b.exerciseId);
        if (!ex) {
          push(issues, 'error', 'EXERCISE_ID_UNKNOWN', path(bp, 'exerciseId'),
            '动作 ID 不存在：' + b.exerciseId);
        } else {
          if (banned.indexOf(b.exerciseId) >= 0) {
            push(issues, 'error', 'EXERCISE_BANNED', path(bp, 'exerciseId'),
              '安排了明确禁用的动作：' + b.exerciseId);
          }
          var needEquip = ex.equipment || ex.equips || [];
          if (!Array.isArray(needEquip)) needEquip = [needEquip];
          var missing = needEquip.filter(function (e) { return equip.length && equip.indexOf(e) < 0 && e !== 'none' && e !== 'bodyweight'; });
          if (missing.length) {
            push(issues, 'error', 'EQUIPMENT_MISSING', path(bp, 'exerciseId'),
              '实际无所需器械：' + missing.join('/'));
          }
          var rx = b.prescription || {};
          // 双模式白名单：仅四动作可切；分腿挺举不得群聚
          if (rx.mode === 'cluster' || (rx.struct && rx.struct.type === 'cluster')) {
            if (DUAL_IDS.indexOf(b.exerciseId) < 0) {
              push(issues, 'error', 'DUAL_MODE_NOT_ALLOWED', path(bp, 'prescription.mode'),
                '非白名单动作使用双模式：' + b.exerciseId);
            }
            if (b.exerciseId === 'split_jerk') {
              push(issues, 'error', 'SPLIT_JERK_CLUSTER', path(bp, 'prescription.mode'),
                '分腿挺举被设为群聚');
            }
            if (rx.reps === 15 && rx.intraRest === undefined) {
              push(issues, 'error', 'CLUSTER_15_CONTINUOUS', path(bp, 'prescription.intraRest'),
                '1×15 被解释成连续 15 次而无单次间歇');
            }
          }
          if (rx.loadUnit && ['kg_total', 'kg_per_hand', 'per_machine', 'bodyweight_plus', 'kg_external'].indexOf(rx.loadUnit) < 0) {
            push(issues, 'error', 'LOAD_UNIT_INVALID', path(bp, 'prescription.loadUnit'),
              '负荷单位错误：' + rx.loadUnit);
          }
          if (rx.loadValue !== undefined && rx.loadValue !== null && !isNum(rx.loadValue)) {
            push(issues, 'error', 'LOAD_VALUE_INVALID', path(bp, 'prescription.loadValue'),
              '负荷数值无效');
          }
          if ((rx.side === 'per_side' || rx.side === 'total') && !has(rx, 'sideBasis')) {
            push(issues, 'error', 'SIDE_BASIS_MISSING', path(bp, 'prescription.sideBasis'),
              '单侧次数未注明每侧/总计');
          }
        }
        // 证据 ID 必须来自工具真实返回
        var evs = b.evidenceIds || [];
        evs.forEach(function (eid, ei) {
          var ev = deps.evidenceById(eid);
          if (!ev) push(issues, 'error', 'SOURCE_ID_FABRICATED', path(bp, 'evidenceIds[' + ei + ']'),
            '引用了工具未返回/不存在的 sourceId：' + eid);
        });
        // PAPE/法式块不得既替代又叠加
        if (b.type === 'contrast' || b.type === 'pape' || b.type === 'french') {
          if (b.replacesBlockIds && b.replacesBlockIds.length) {
            var replaced = b.replacesBlockIds;
            for (var ri = 0; ri < replaced.length; ri++) {
              blocks.forEach(function (other, oi) {
                if (oi !== bi && replaced.indexOf(other.id) >= 0) {
                  push(issues, 'error', 'BLOCK_DOUBLE_COUNT', path(dp, 'blocks[' + oi + ']'),
                    '被 PAPE/法式块替代的主块仍重复叠加');
                }
              });
            }
          }
        }
      });

      // 独立专项体能：每周最多一次，跨周不相邻
      if (day.type === 'field' || day.condOnly === true) {
        var wk = isNum(day.week) ? day.week : (day.date ? Math.floor(di / 7) + 1 : 0);
        if (sawCondOfWeek[wk]) {
          push(issues, 'error', 'COND_TWICE_WEEK', path(dp, 'type'),
            '第 ' + wk + ' 周出现两次独立专项体能课');
        }
        sawCondOfWeek[wk] = true;
        condByWeek[wk] = day.date;
        fieldDates.push(day.date);
        // 课后不得有抗阻/负重/器械核心
        blocks.forEach(function (b, bi) {
          var ex = deps.exerciseById(b.exerciseId) || {};
          var tags = ex.tags || [];
          if (tags.indexOf('无器械核心') < 0 && b.type !== 'core-noequip') {
            push(issues, 'error', 'FIELD_POST_LOAD', path(dp, 'blocks[' + bi + ']'),
              '专项体能课后安排了非无器械核心动作：' + b.exerciseId);
          }
        });
      }
    });

    // 跨周相邻专项体能
    var wkKeys = Object.keys(condByWeek).map(Number).sort(function (a, b) { return a - b; });
    for (var i = 1; i < wkKeys.length; i++) {
      if (wkKeys[i] === wkKeys[i - 1] + 1) {
        var d1 = new Date(condByWeek[wkKeys[i - 1]] + 'T00:00:00');
        var d2 = new Date(condByWeek[wkKeys[i]] + 'T00:00:00');
        var gap = (d2 - d1) / 86400000;
        if (gap <= 7) {
          push(issues, 'error', 'COND_ADJACENT_WEEKS', 'days',
            '相邻专项体能课（第 ' + wkKeys[i - 1] + '/' + wkKeys[i] + ' 周，间隔 ' + gap + ' 天）');
        }
      }
    }

    // 未来课次不当已完成 / 历史锁定不得改写
    var hist = (plan.provenance && plan.provenance.inputs) || {};
    if (hist.futureTreatedAsCompleted === true) {
      push(issues, 'error', 'FUTURE_AS_COMPLETED', 'provenance.inputs.futureTreatedAsCompleted',
        '把未来课次当成已完成证据自动递增');
    }
    if (ctx.lockedDaysModified && ctx.lockedDaysModified.length) {
      ctx.lockedDaysModified.forEach(function (d) {
        push(issues, 'error', 'LOCKED_HISTORY_REWRITTEN', 'days[' + d + ']', '改写已完成或锁定历史');
      });
    }
    if (hist.versionStale === true) {
      push(issues, 'error', 'INPUT_VERSION_STALE', 'provenance.inputs.versionStale',
        '任务输入版本过期仍覆盖新资料或主线计划');
    }

    // 必保 Met：项目要求必须保留的力量房 Met 未被说明遗漏
    if (ctx.requiredMetCount && ctx.actualMetCount < ctx.requiredMetCount && !ctx.metOmissionReason) {
      push(issues, 'error', 'MET_OMITTED', 'days',
        '请求必须保留的 Met 被无说明遗漏（需要 ' + ctx.requiredMetCount + '，实际 ' + ctx.actualMetCount + '）');
    }

    return issues;
  }

  /* ---------- 需复核（不直接拦截） ---------- */
  function review(plan, snapshot, ctx) {
    var warnings = [];
    ctx = ctx || {};
    if (!plan || !Array.isArray(plan.days)) return warnings;
    // 顺序：速度→功率→力量
    plan.days.forEach(function (day, di) {
      var order = (day.blocks || []).map(function (b) { return b.purpose || b.type; });
      var iSpeed = order.findIndex(function (x) { return /speed|速度|accel|冲刺/.test(x); });
      var iPower = order.findIndex(function (x) { return /power|功率|oly|爆发/.test(x); });
      var iStrength = order.findIndex(function (x) { return /strength|力量|max/.test(x); });
      if (iSpeed >= 0 && iPower >= 0 && iSpeed > iPower) {
        push(warnings, 'warning', 'ORDER_DIFFERS', 'days[' + di + '].blocks',
          '速度出现在功率之后，需说明目的');
      }
      if (iPower >= 0 && iStrength >= 0 && iPower > iStrength) {
        push(warnings, 'warning', 'ORDER_DIFFERS', 'days[' + di + '].blocks',
          '功率出现在力量之后，需说明目的');
      }
      if (iSpeed >= 0 && iStrength >= 0 && iSpeed > iStrength && iPower < 0) {
        push(warnings, 'warning', 'ORDER_DIFFERS', 'days[' + di + '].blocks',
          '速度出现在力量之后且本课无功率块，需说明目的');
      }
      // 课长区间是否计入热身/组间/换边/转场
      if (isNum(day.estimatedMinutes) && day.estimatedMinutes > 0 && !day.durationRange) {
        push(warnings, 'warning', 'DURATION_RANGE', 'days[' + di + '].durationRange',
          '预计课长应报估算区间，并计入热身/组间/组内休息/换边/转场/器械布置');
      }
    });
    // 周间突变
    var doses = (ctx.weeklyDoses || []);
    for (var i = 1; i < doses.length; i++) {
      var a = doses[i - 1], b = doses[i];
      if (isNum(a) && isNum(b) && a > 0 && Math.abs(b - a) / a > 0.4) {
        push(warnings, 'warning', 'WEEK_DOSE_JUMP', 'days',
          '相邻周累计剂量变化超过 40%，需解释原因（第 ' + i + '→' + (i + 1) + ' 周）');
      }
    }
    // 群聚心率提示（仅提示，不决定加重）
    push(warnings, 'info', 'HR_IS_ADVISORY', 'review',
      '群聚间歇与心率仅作个体校准提示；心率不能证明磷酸原恢复，不能单独决定加重');
    if (ctx.approachingCompetition) {
      push(warnings, 'warning', 'COMPETITION_NEAR', 'days',
        '临近比赛的剂量、陌生动作离心负担与近期疲劳需教练复核');
    }
    return warnings;
  }

  function auditPlan(plan, snapshot, ctx) {
    var errors = blocking(plan, snapshot, ctx);
    var warnings = review(plan, snapshot, ctx);
    return {
      passed: errors.length === 0,
      errors: errors,
      warnings: warnings,
      checkedAt: new Date().toISOString(),
      validatorVersion: VERSION,
      note: '程序全部通过仅表示满足当前可检查条件，不等于计划科学最优。'
    };
  }

  /* 阶段一蓝图专用校验：只校验 assessment / periodization / review 结构与资料充分性，
     不要求 days/progression/provenance（那是阶段二产物）。 */
  function auditBlueprint(bp, snapshot, ctx) {
    var issues = [];
    ctx = ctx || {};
    if (!bp || typeof bp !== 'object') {
      push(issues, 'error', 'SCHEMA_MISSING', 'blueprint', '蓝图对象缺失');
      return { passed: false, errors: issues, warnings: [], checkedAt: new Date().toISOString(), validatorVersion: VERSION };
    }
    ['assessment', 'periodization', 'review'].forEach(function (sec) {
      if (!has(bp, sec)) { push(issues, 'error', 'SCHEMA_MISSING', sec, '缺少必需对象 ' + sec); return; }
      var need = CONTRACT[sec].filter(function (f) {
        // 蓝图阶段 review 整体由程序与阶段三填充，不强制其内部字段
        return sec !== 'review';
      });
      need.forEach(function (f) {
        if (!has(bp[sec], f)) push(issues, 'error', 'SCHEMA_FIELD', path(sec, f), '蓝图缺少必需字段 ' + f);
      });
    });
    // 资料充分性：关键可行性/限制缺失 → needs_information，不静默编造
    var gaps = (snapshot && snapshot.informationGaps) || [];
    var critical = gaps.filter(function (g) { return /可用训练日期|关键可行性|限制/.test(g); });
    critical.forEach(function (g, i) {
      push(issues, 'warning', 'NEEDS_INFORMATION', 'snapshot.informationGaps[' + i + ']', g);
    });
    // 优先项必须由事实支持：金额为空视为待补充但不拦截
    var priorities = (bp.assessment && bp.assessment.priorities) || [];
    if (!priorities.length) {
      push(issues, 'warning', 'NO_PRIORITY', 'assessment.priorities', '未给出训练优先项，需教练补充');
    }
    return {
      passed: issues.filter(function (i) { return i.level === 'error'; }).length === 0,
      needsInformation: critical.length > 0,
      errors: issues.filter(function (i) { return i.level === 'error'; }),
      warnings: issues.filter(function (i) { return i.level === 'warning'; }),
      checkedAt: new Date().toISOString(),
      validatorVersion: VERSION
    };
  }

  return {
    VERSION: VERSION,
    PLAN_STATES: PLAN_STATES,
    JOB_STATES: JOB_STATES,
    CONTRACT: CONTRACT,
    PROJECT_RULES: PROJECT_RULES,
    DUAL_IDS: DUAL_IDS,
    configure: configure,
    auditPlan: auditPlan,
    auditBlueprint: auditBlueprint,
    blocking: blocking,
    review: review
  };
});
