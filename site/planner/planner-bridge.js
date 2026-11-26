/* =====================================================================
 * planner-bridge.js — 单一入口桥接层
 * 把「生成逐日计划」按钮接到 AI 规划链路：
 *   冻结快照 → 三阶段模型生成 → auditPlan → 适配成工作台原生 plan 结构。
 * 程序负责日历/校验/适配；模型负责评估、选动作、排序、剂量与调整条件。
 * 失败明确报错，绝不回退成规则引擎冒充 AI 结果。
 * ===================================================================== */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PlannerBridge = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var VERSION = 'planner-bridge-1.0.0';
  var LOCAL_JOBS = 'planner_jobs_local_v1';
  var currentSnapshot = null;

  function text(v) { return v === undefined || v === null ? '' : String(v); }
  function num(v) {
    if (v === undefined || v === null || v === '') return null;
    var n = Number(v);
    return isFinite(n) ? n : null;
  }
  function arr(v) {
    if (Array.isArray(v)) return v;
    if (v && typeof v === 'object') return Object.keys(v).map(function (k) { return v[k]; });
    return v === undefined || v === null || v === '' ? [] : [v];
  }
  function hashObj(obj) {
    var s = JSON.stringify(obj || {});
    var h = 0;
    for (var i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
    return 'h' + Math.abs(h).toString(36);
  }
  function firstText(v) {
    if (Array.isArray(v)) {
      for (var i = 0; i < v.length; i++) {
        var t = firstText(v[i]);
        if (t) return t;
      }
      return '';
    }
    if (v && typeof v === 'object') {
      return firstText(v.label) || firstText(v.title) || firstText(v.text) ||
        firstText(v.priority) || firstText(v.name) || '';
    }
    return text(v);
  }

  /* ---------- 冻结输入快照 ---------- */
  function buildSnapshot(s, config, skeleton, wb) {
    wb = wb || {};
    var days = (skeleton && skeleton.days) || [];
    var facts = [];
    function fact(field, value, unit, verification) {
      if (value === undefined || value === null || value === '') return;
      facts.push({
        field: field, value: value, unit: unit || '', observedAt: s.testDate || '',
        source: 'coach_input', protocol: '', verificationStatus: verification || 'unverified'
      });
    }
    fact('weight', s.weight, 'kg');
    fact('height', s.height, 'cm');
    fact('age', s.age, 'year');
    fact('sport', s.sport, '');
    fact('role', s.role, '');
    fact('experience', s.experience || s.years, 'year');
    ['squat', 'bench', 'deadlift', 'clean', 'pushPress', 'splitJerk', 'snatch',
      'back_squat', 'bench_press', 'power_clean', 'push_press_behind_neck', 'split_jerk'
    ].forEach(function (k) {
      var v = s[k] || (s.tests && s.tests[k]);
      if (v) fact('1RM:' + k, v, 'kg', 'measured');
    });

    var bans = [];
    ['shoulder', 'knee', 'back'].forEach(function (k) {
      if (s[k]) bans.push({ area: k, note: s[k] });
    });
    if (s.restrictions) bans = bans.concat(arr(s.restrictions));

    var weeks = 0;
    Object.keys((config && config.phaseWeeks) || {}).forEach(function (k) {
      weeks += Math.max(0, num(config.phaseWeeks[k]) || 0);
    });

    var snap = {
      athleteId: s.id,
      version: 'snap-' + hashObj({ student: s, config: config, dates: days.map(function (d) { return d.dateStr; }) }),
      frozenAt: new Date().toISOString(),
      requestWeeks: weeks,
      startDate: config && config.startDate,
      competitionDate: config && config.competitionDate,
      availability: {
        dates: days.map(function (d) { return d.dateStr; }),
        maxMinutes: num(s.sessionMinutes || s.lessonMinutes) || 0
      },
      phases: days.map(function (d) {
        return {
          date: d.dateStr, phaseKey: d.phaseKey, phaseName: d.phaseName,
          week: d.week, weekInPhase: d.weekInPhase, deload: !!d.deload,
          condOnly: !!d.condOnly, type: d.condOnly ? 'field' : 'gym'
        };
      }),
      facts: facts,
      derivedFeatures: (typeof TrainingEngine !== 'undefined' && TrainingEngine.profile)
        ? TrainingEngine.profile(s) : {},
      assumptions: [
        '未给出统一协议的跳跃/短触地测试时，不给出力量—速度曲线类型结论。',
        '位置与训练水平只作判断材料，不映射为预设课表。'
      ],
      skills: s.skills || {},
      restrictions: {
        bannedExerciseIds: s.bannedExerciseIds || [],
        notes: bans
      },
      equipment: { available: (config && config.equip) || wb.equip || [] },
      informationGaps: [],
      configHash: hashObj({ s: s, config: config })
    };
    if (!snap.availability.dates.length) {
      snap.informationGaps.push('没有可用训练日期：比赛日、起始日或每周课次设置冲突，无法生成计划。');
    }
    if (!facts.some(function (f) { return f.field.indexOf('1RM:') === 0; })) {
      snap.informationGaps.push('缺少实测 1RM：重量字段应留空并安排热身校准，不得跨动作推算。');
    }
    return snap;
  }

  /* ---------- 模块配置（每次生成前按当前快照刷新） ---------- */
  function configureModules(snapshot, wb, s) {
    var exercises = (typeof EXERCISES !== 'undefined') ? EXERCISES : [];
    var references = (typeof REFERENCES !== 'undefined') ? REFERENCES : [];
    var byId = {};
    exercises.forEach(function (e) { byId[e.id] = e; });
    var history = (wb.rpeHistory || []).filter(function (h) { return h.studentId === s.id; });

    if (typeof PlannerRAG !== 'undefined') {
      PlannerRAG.configure({
        references: function () { return references; },
        exercises: function () { return exercises; },
        cases: function () { return []; }
      });
    }
    if (typeof PlannerSchema !== 'undefined') {
      PlannerSchema.configure({
        exerciseById: function (id) { return byId[id] || null; },
        evidenceById: function (id) { return (typeof PlannerRAG !== 'undefined') ? PlannerRAG.byId(id) : null; },
        equipmentIds: function () {
          return (snapshot.equipment && snapshot.equipment.available) || [];
        }
      });
    }
    if (typeof PlannerTools !== 'undefined') {
      PlannerTools.configure({
        schema: (typeof PlannerSchema !== 'undefined') ? PlannerSchema : null,
        rag: (typeof PlannerRAG !== 'undefined') ? PlannerRAG : null,
        exercises: function () { return exercises; },
        findExercise: function (id) { return byId[id] || null; },
        unit: function (id) {
          return (typeof TrainingEngine !== 'undefined' && TrainingEngine.unit)
            ? TrainingEngine.unit(id) : 'kg_total';
        },
        snapshot: function () { return currentSnapshot || snapshot; },
        history: function () { return history; },
        events: function () { return []; },
        equipment: function () { return []; }
      });
    }
    if (typeof PlannerOrchestrator !== 'undefined') {
      PlannerOrchestrator.configure({
        schema: (typeof PlannerSchema !== 'undefined') ? PlannerSchema : null,
        rag: (typeof PlannerRAG !== 'undefined') ? PlannerRAG : null,
        tools: (typeof PlannerTools !== 'undefined') ? PlannerTools : null,
        projectRules: (typeof PlannerSchema !== 'undefined') ? PlannerSchema.PROJECT_RULES : [],
        systemPrompt: (typeof PlannerPrompt !== 'undefined') ? PlannerPrompt.SYSTEM_PROMPT : '',
        promptVersion: (typeof PlannerPrompt !== 'undefined') ? PlannerPrompt.VERSION : ''
      });
    }
  }

  function localStore() {
    function read() {
      try { return JSON.parse(localStorage.getItem(LOCAL_JOBS) || '[]') || []; }
      catch (e) { return []; }
    }
    function write(jobs) {
      try { localStorage.setItem(LOCAL_JOBS, JSON.stringify(jobs.slice(0, 30))); }
      catch (e) { /* 本地空间不足不影响本次生成 */ }
    }
    return {
      create: function (job) {
        var jobs = read();
        var i = jobs.findIndex(function (j) { return j.id === job.id; });
        if (i >= 0) jobs[i] = job; else jobs.unshift(job);
        write(jobs);
      },
      update: function (id, patch) {
        var jobs = read();
        var j = jobs.find(function (x) { return x.id === id; });
        if (j) { Object.assign(j, patch); write(jobs); }
      },
      saveArtifact: function (id, obj) {
        var jobs = read();
        var j = jobs.find(function (x) { return x.id === id.replace(/^plan_/, ''); });
        if (j) { j.artifact = obj; write(jobs); }
      }
    };
  }

  function buildPrompt(config, s) {
    var pw = config.phaseWeeks || {};
    return [
      '请依据冻结快照、可用动作清单与项目硬性要求，生成完整周期的逐日训练计划。',
      '周期周数：一般储备 ' + (pw.gpp || 0) + ' 周，最大功率 ' + (pw.power || 0) +
        ' 周，速度力量 ' + (pw.speed || 0) + ' 周，专项转化 ' + (pw.conversion || 0) + ' 周。',
      '开始日期：' + (config.startDate || '未设置') + '；比赛日期：' + (config.competitionDate || '未设置') + '。',
      '每周课次：' + (config.sessionDays || 0) + '；专项训练时数：' + (config.specHours || 0) + '。',
      '专项安排补充：' + (config.specScheduleText || '未提供') + '。',
      '可用器械：' + arr(config.equip).join('、') + '。',
      '减载设置：' + JSON.stringify(config.deload || {}) + '；体能设置：' + JSON.stringify(config.cond || {}) + '。',
      '只允许使用 listEligibleExercises 返回且该学生可用的动作 ID；日期必须取 phases 中的 date。',
      '优先直接输出 JSON，不要先调用工具；只在缺少动作 ID、器械或证据时才调用工具。',
      '输出中不要写长篇说明；理由只写影响本次处方的必要信息。'
    ].join('\n');
  }

  /* ---------- AI 新 schema → 工作台原生 plan 结构 ---------- */
  var UNIT_MAP = {
    kg_total: 'kg总重', kg_per_hand: 'kg/手', per_machine: 'kg总重',
    bodyweight_plus: '自重/外加kg', kg_external: 'kg外加'
  };

  function parsePct(intensity) {
    var m = text(intensity).match(/(\d+(?:\.\d+)?)\s*%/);
    return m ? Number(m[1]) : null;
  }
  function parseRpe(quality) {
    var m = text(quality).match(/RPE\s*(\d+(?:\.\d+)?)/i);
    if (m) return Number(m[1]);
    var r = text(quality).match(/RIR\s*(\d+(?:\.\d+)?)/i);
    if (r) return Math.max(6, Math.min(10, 10 - Number(r[1])));
    return 8;
  }
  function buildDose(rx, block) {
    var sets = num(rx.sets), reps = num(rx.reps);
    var cluster = rx.mode === 'cluster' || (rx.struct && rx.struct.type === 'cluster');
    if (cluster) {
      var n = reps || num(rx.segments) || 15;
      return '1×' + n + ' 单次（单次间 ' + (num(rx.intraRest) || 20) + ' s，质量下降提前结束）';
    }
    if (sets && reps) {
      var dose = sets + '×' + reps;
      if (rx.side === 'per_side') dose += ' / 侧';
      else if (rx.sideBasis) dose += '（' + text(rx.sideBasis) + '）';
      else if (rx.plus) dose += '+' + num(rx.plus);
      return dose;
    }
    if (rx.duration) return text(rx.duration) + (rx.sets ? ' × ' + rx.sets + ' 组' : '');
    if (rx.distance) return text(rx.distance) + (rx.sets ? ' × ' + rx.sets + ' 组' : '');
    return text(block.dose) || '按动作卡执行';
  }
  function buildStruct(rx, block, dual, kind) {
    if (kind !== 'strength' && kind !== 'power' && kind !== 'aux') return undefined;
    var cluster = rx.mode === 'cluster' || (rx.struct && rx.struct.type === 'cluster');
    var sets = num(rx.sets) || (cluster ? 1 : 3);
    var reps = num(rx.reps) || (cluster ? 15 : 3);
    if (cluster) {
      return {
        type: 'cluster', sets: 1, reps: 1, plus: 0, segments: reps,
        intraRest: num(rx.intraRest) || 20, preset: 'cluster15',
        pattern: null, oly: !!dual
      };
    }
    return {
      type: 'traditional', sets: sets, reps: reps, plus: num(rx.plus) || 0,
      segments: 1, intraRest: 0, preset: reps >= 5 ? 'trad5' : 'trad3',
      pattern: null, oly: !!dual
    };
  }
  function mapKind(block, ex) {
    var t = text(block.type).toLowerCase();
    if (['met', 'metcon', 'conditioning', 'sprint', 'field'].indexOf(t) >= 0) return 'conditioning';
    if (['core', 'mobility', 'recovery'].indexOf(t) >= 0) return 'core';
    if (['contrast', 'pape', 'french'].indexOf(t) >= 0) return 'strength';
    if (t === 'aux' || t === 'accessory') return 'aux';
    if (t === 'power' || (ex && String(ex.cat || '').indexOf('奥举') >= 0)) return 'power';
    return 'strength';
  }
  function mapGroup(kind, ex, block) {
    if (kind === 'conditioning') return '专项体能';
    if (kind === 'core') return '核心 / 稳定';
    if (kind === 'aux') return '辅助力量';
    if (kind === 'power') return '功率';
    return (ex && ex.main) ? '力量主项' : '力量';
  }
  function defaultRest(kind) {
    if (kind === 'strength' || kind === 'power') return '5–6 min';
    if (kind === 'aux') return '2–3 min';
    return '按动作要求';
  }
  function altNames(v, byId) {
    return arr(v).map(function (x) {
      var id = text(x && x.exerciseId ? x.exerciseId : x);
      var e = byId[id];
      return e ? e.name : id;
    }).filter(Boolean);
  }

  function adaptPlan(ai, opts) {
    opts = opts || {};
    var skeletonDays = (opts.skeleton && opts.skeleton.days) || [];
    var byDate = {};
    skeletonDays.forEach(function (d) { byDate[d.dateStr] = d; });
    var TE = opts.trainingEngine || (typeof TrainingEngine !== 'undefined' ? TrainingEngine : null);
    var dual = (TE && TE.DUAL) || ['mid_thigh_pull', 'power_clean', 'push_press_behind_neck', 'power_snatch'];
    var exercises = opts.exercises || (typeof EXERCISES !== 'undefined' ? EXERCISES : []);
    var byId = {};
    exercises.forEach(function (e) { byId[e.id] = e; });

    var warnings = [];
    arr(ai.review && ai.review.warnings).forEach(function (w) {
      var s = (w && w.message) ? (w.path ? w.path + '：' + w.message : w.message) : text(w);
      if (s) warnings.push(s);
    });
    arr(opts.audit && opts.audit.errors).forEach(function (e) {
      warnings.push('待复核 [' + text(e && e.code) + '] ' + text(e && e.path) + '：' + text(e && e.message));
    });

    var profileBase = (TE && TE.profile && opts.student) ? TE.profile(opts.student) : {};
    var focus = firstText(ai.assessment && ai.assessment.priorities) ||
      text(ai.periodization && ai.periodization.cycleGoal) || 'AI 规划';
    var profile = Object.assign({}, profileBase, { focus: focus });

    var days = arr(ai.days).map(function (day, di) {
      var base = byDate[day.date] || {};
      var rows = arr(day.blocks).map(function (block, bi) {
        var ex = byId[block.exerciseId] || {};
        var rx = block.prescription || {};
        var kind = mapKind(block, ex);
        var isDual = dual.indexOf(block.exerciseId) >= 0 && kind === 'power';
        var unit = UNIT_MAP[rx.loadUnit] ||
          ((TE && typeof TE.unit === 'function') ? TE.unit(block.exerciseId) : null) || 'kg总重';
        var weight = num(rx.loadValue);
        var pct = parsePct(rx.intensity);
        var quality = text(rx.quality);
        var targetRpe = parseRpe(quality);
        var sideBasis = text(rx.sideBasis || (rx.side === 'per_side' ? '每侧' : ''));
        var intensityParts = [text(rx.intensity)];
        if (weight !== null) intensityParts.push(weight + ' ' + unit);
        if (quality) intensityParts.push(quality);
        if (sideBasis) intensityParts.push(sideBasis);
        var notes = [text(block.rationale), text(block.stopRules), text(block.applicabilityNote)]
          .filter(Boolean).join('；');
        var alts = block.alternatives || {};
        var row = {
          id: text(day.date) + '-' + bi,
          exerciseId: text(block.exerciseId),
          name: ex.name || text(block.exerciseId),
          kind: kind,
          group: mapGroup(kind, ex, block),
          dose: buildDose(rx, block),
          intensity: intensityParts.filter(Boolean).join(' · '),
          weight: weight,
          pct: pct,
          targetRpe: targetRpe,
          unit: unit,
          rest: text(rx.rest) || defaultRest(kind),
          note: notes,
          source: 'AI 规划' + (ai.provenance && ai.provenance.model
            ? ' · ' + text(ai.provenance.model.name || ai.provenance.model.id) : ''),
          status: 'planned',
          liftId: (kind === 'strength' || kind === 'power' || kind === 'aux') ? text(block.exerciseId) : undefined,
          olySwitch: isDual,
          deload: !!base.deload,
          alt: { down: altNames(alts.down, byId), up: altNames(alts.up, byId) }
        };
        var st = buildStruct(rx, block, isDual, kind);
        if (st) row.struct = st;
        return row;
      });
      var rationale = text(day.objective) || arr(day.blocks).map(function (b) {
        return text(b.rationale);
      }).filter(Boolean).join('；');
      return Object.assign({}, base, {
        dateStr: text(day.date),
        week: num(base.week) || num(day.week) || Math.floor(di / Math.max(1, (opts.config && opts.config.sessionDays) || 4)) + 1,
        weekday: base.weekday || WEEKDAY(text(day.date)),
        phaseKey: base.phaseKey || '',
        phaseName: base.phaseName || text(ai.periodization && ai.periodization.cycleGoal),
        title: base.title || text(day.objective) || text(day.type) || '训练课',
        rationale: rationale,
        status: base.status || 'planned',
        deload: !!base.deload,
        rows: rows
      });
    });

    return {
      engineVersion: 3,
      profile: profile,
      warnings: warnings,
      days: days,
      ai: {
        assessment: ai.assessment || null,
        periodization: ai.periodization || null,
        progression: ai.progression || null,
        review: ai.review || null,
        provenance: ai.provenance || null
      }
    };
  }
  function WEEKDAY(dateStr) {
    var names = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    var d = new Date(text(dateStr) + 'T12:00:00Z');
    return isNaN(d.getTime()) ? '' : names[d.getUTCDay()];
  }

  /* ---------- 唯一入口：由 app.js 的「生成逐日计划」按钮调用 ---------- */
  async function generate(opts) {
    opts = opts || {};
    var s = opts.student, config = opts.config, skeleton = opts.skeleton;
    if (!s) return { ok: false, code: 'NO_ATHLETE', message: '请先选择运动员' };
    if (!skeleton || !skeleton.days || !skeleton.days.length) {
      return { ok: false, code: 'NO_DATES', message: '可用日期与比赛冲突，未生成训练日' };
    }
    var progress = opts.onProgress || function () {};
    var wb = opts.workbench || {};
    var missing = ['PlannerSchema', 'PlannerRAG', 'PlannerTools', 'PlannerPrompt',
      'PlannerOrchestrator', 'PlannerCloud'].filter(function (name) {
      return typeof globalThis[name] === 'undefined';
    });
    if (missing.length) {
      return { ok: false, code: 'MODULE_MISSING', message: 'AI 规划模块未加载：' + missing.join('、') };
    }

    var snapshot = buildSnapshot(s, config, skeleton, wb);
    currentSnapshot = snapshot;
    configureModules(snapshot, wb, s);
    progress('snapshot', '已冻结运动员快照与 ' + skeleton.days.length + ' 个训练日日历');

    if (typeof PlannerCloud === 'undefined' || typeof PlannerOrchestrator === 'undefined') {
      return { ok: false, code: 'MODULE_MISSING', message: 'AI 规划模块未加载，请检查页面资源' };
    }
    try {
      await PlannerCloud.ensure();
      var model = PlannerCloud.state.model;
      if (model && model.supportsToolCall === false) {
        return { ok: false, code: 'MODEL_NO_TOOLS', message: '当前模型不支持工具调用，无法安全取数生成计划' };
      }
      progress('model', '模型已就绪：' + (model && (model.name || model.id)));
    } catch (e) {
      return { ok: false, code: 'MODEL_UNAVAILABLE', message: '模型连接失败：' + PlannerCloud.errText(e) };
    }

    var job = {
      id: 'job_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      state: 'queued',
      snapshot: snapshot,
      prompt: buildPrompt(config, s),
      planStateHints: snapshot.phases.map(function (p) {
        return { date: p.date, phaseKey: p.phaseKey, week: p.week, deload: p.deload, condOnly: p.condOnly };
      }),
      history: [], events: [], auditContext: {}
    };
    var store = localStore();
    store.create(job);

    var llmChat = function (o) {
      return PlannerCloud.llmChat({
        model: o.model, messages: o.messages, tools: o.tools,
        tool_choice: o.tool_choice, stream: true,
        signal: opts.signal || undefined
      });
    };
    var result = await PlannerOrchestrator.run(job, {
      // 限流保护：把一次生成的最多模型请求从约 38 次压到 9 次以内。
      config: { maxToolCalls: 8, blueprintRounds: 2, fullRounds: 3, repairRounds: 2 },
      store: store,
      llmChat: llmChat,
      model: model,
      onStage: function (stage, status, data) {
        if (stage === 'blueprint') progress(stage, status === 'start' ? '阶段一：评估需求与周期蓝图…' : '蓝图完成，开始展开全部训练日…');
        if (stage === 'full') progress(stage, status === 'start' ? '阶段二：生成完整周期计划…' : '已生成 ' + ((data && data.days || []).length) + ' 个训练日');
        if (stage === 'repair') progress(stage, '阶段三第 ' + data.round + ' 轮核算：' + data.issues.length + ' 个问题');
      }
    });
    if (!result.ok) {
      if (/限流|频繁|额度|429|rate.?limit/i.test(result.message || '')) {
        result.code = 'RATE_LIMITED';
      }
      return result;
    }

    var adapted;
    try {
      adapted = adaptPlan(result.plan, {
        skeleton: skeleton, student: s, config: config,
        exercises: (typeof EXERCISES !== 'undefined') ? EXERCISES : [],
        trainingEngine: (typeof TrainingEngine !== 'undefined') ? TrainingEngine : null,
        audit: result.audit
      });
    } catch (e) {
      return { ok: false, code: 'ADAPT_FAILED', message: 'AI 计划转换失败：' + (e && e.message || e) };
    }
    return {
      ok: true,
      plan: adapted,
      audit: result.audit,
      blueprint: result.blueprint,
      repairRounds: result.repairRounds,
      usage: result.usage,
      jobId: job.id
    };
  }

  return {
    VERSION: VERSION,
    buildSnapshot: buildSnapshot,
    adaptPlan: adaptPlan,
    buildPrompt: buildPrompt,
    generate: generate
  };
});
