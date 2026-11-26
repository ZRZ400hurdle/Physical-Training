/* =====================================================================
 * planner-tools.js — 给模型的 7 个工具（function calling）
 * 工具调用由模型提出，执行与业务校验由程序完成；strict 参数不替代业务校验。
 *   getAthleteSnapshot / getTrainingHistory / searchEvidence / getEvidencePassage
 *   listEligibleExercises / calculateLoads / auditPlan
 * saveDraft 由系统调用，不开放给模型。
 * ===================================================================== */
(function (root, factory) {
  var api = factory(typeof module === 'object' && module.exports);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PlannerTools = api;
})(typeof window !== 'undefined' ? window : globalThis, function (isNode) {
  'use strict';

  var VERSION = 'planner-tools-1.0.0';

  var deps = {
    schema: null,
    rag: null,
    exercises: function () { return []; },
    findExercise: function () { return null; },
    unit: function () { return 'kg_total'; },
    prescribe: function () { return null; },
    snapshot: function () { return {}; },
    history: function () { return []; },
    events: function () { return []; },
    equipment: function () { return []; }
  };
  function configure(d) { Object.keys(deps).forEach(function (k) { if (d[k]) deps[k] = d[k]; }); }

  /* ---------- function calling 定义（strict 参数 + 明确边界） ---------- */
  var DEFINITIONS = [
    {
      type: 'function',
      name: 'getAthleteSnapshot',
      description: '获取当前任务绑定的版本化运动员档案快照。每条事实含 value/unit/observedAt/source/protocol/verificationStatus；含缺失项。模型不能自选工作空间或运动员。',
      parameters: {
        type: 'object',
        properties: { version: { type: 'string', description: '期望的输入版本；留空取当前冻结版本' } },
        additionalProperties: false
      }
    },
    {
      type: 'function',
      name: 'getTrainingHistory',
      description: '只读查询指定窗口内同动作/同协议的完成记录、比赛与专项负荷暴露。可分页，可追溯到原始记录。',
      parameters: {
        type: 'object',
        properties: {
          exerciseId: { type: 'string' },
          windowDays: { type: 'integer', minimum: 1, maximum: 365 },
          page: { type: 'integer', minimum: 1 },
          includeCompetition: { type: 'boolean' }
        },
        required: ['windowDays'],
        additionalProperties: false
      }
    },
    {
      type: 'function',
      name: 'searchEvidence',
      description: '按具体决策提问检索已审核入库的资料，返回证据卡及定位；包含反对证据与不适用证据。四类资料分开标记；项目要求与论文结果不得混为一谈。',
      parameters: {
        type: 'object',
        properties: {
          question: { type: 'string', description: '针对具体决策的提问，例如：受过训练、赛季内、每周两赛如何安排力量暴露' },
          category: { type: 'string', enum: ['research_evidence', 'public_practice', 'exercise_knowledge', 'coach_cases'] },
          limit: { type: 'integer', minimum: 1, maximum: 10 }
        },
        required: ['question'],
        additionalProperties: false
      }
    },
    {
      type: 'function',
      name: 'getEvidencePassage',
      description: '按 sourceId 打开支持段落原文定位。只能引用工具真实返回的 sourceId；DOI 只证明来源存在，不证明处方合理。',
      parameters: {
        type: 'object',
        properties: { sourceId: { type: 'string' } },
        required: ['sourceId'],
        additionalProperties: false
      }
    },
    {
      type: 'function',
      name: 'listEligibleExercises',
      description: '按训练目的、器械、能力条件返回候选动作卡与排除理由。不提前替模型决定最佳动作。',
      parameters: {
        type: 'object',
        properties: {
          purpose: { type: 'string' },
          region: { type: 'string', enum: ['upper_push', 'upper_pull', 'lower', 'core', 'speed', 'plyo', 'met', 'any'] },
          equipment: { type: 'array', items: { type: 'string' } },
          skillLevel: { type: 'string', enum: ['novice', 'intermediate', 'advanced', 'any'] }
        },
        additionalProperties: false
      }
    },
    {
      type: 'function',
      name: 'calculateLoads',
      description: '把模型提出的剂量、同动作历史基准与器械最小步进换算为公斤数/单位/有效次数/休息/预计时长。不得自主创造处方；缺失基准返回校准任务而非猜测数字。',
      parameters: {
        type: 'object',
        properties: {
          exerciseId: { type: 'string' },
          sets: { type: 'integer', minimum: 1, maximum: 20 },
          reps: { type: 'integer', minimum: 1, maximum: 100 },
          pct: { type: 'number', minimum: 0, maximum: 2 },
          mode: { type: 'string', enum: ['traditional', 'cluster'] },
          rir: { type: 'number', minimum: 0, maximum: 10 }
        },
        required: ['exerciseId', 'sets', 'reps'],
        additionalProperties: false
      }
    },
    {
      type: 'function',
      name: 'auditPlan',
      description: '对全计划执行硬约束校验与待审提醒，返回带 JSON 路径的具体问题。模型只改出错部分，最多两轮。',
      parameters: {
        type: 'object',
        properties: { phase: { type: 'string', enum: ['blueprint', 'full', 'repaired'] } },
        additionalProperties: false
      }
    }
  ];

  /* ---------- 执行上下文（每个任务独立） ---------- */
  function createContext(opts) {
    opts = opts || {};
    return {
      snapshot: opts.snapshot || deps.snapshot(),
      history: opts.history || deps.history(),
      events: opts.events || deps.events(),
      equipment: opts.equipment || deps.equipment(),
      getPlan: opts.getPlan || function () { return null; },
      getAuditCtx: opts.getAuditCtx || function () { return {}; },
      callLog: [],
      budget: { maxCalls: opts.maxToolCalls || 40, used: 0 }
    };
  }

  function result(obj) { return { content: JSON.stringify(obj) }; }

  function validate(args, def) {
    var schema = def.parameters;
    if (schema.required) {
      for (var i = 0; i < schema.required.length; i++) {
        var k = schema.required[i];
        if (!Object.prototype.hasOwnProperty.call(args || {}, k)) return '缺少参数 ' + k;
      }
    }
    // 枚举与基本范围校验（轻量，业务校验在各工具内）
    Object.keys(schema.properties || {}).forEach(function (k) {
      var spec = schema.properties[k], v = args[k];
      if (v === undefined) return;
      if (spec.enum && spec.enum.indexOf(v) < 0) return;
      if (spec.type === 'integer' && (!Number.isInteger(v) || v < (spec.minimum || -Infinity) || v > (spec.maximum || Infinity))) {
        throw new Error('参数 ' + k + ' 超出范围');
      }
    });
    return null;
  }

  function execute(name, args, ctx) {
    if (!ctx || !ctx.budget) throw new Error('工具上下文未初始化');
    if (ctx.budget.used >= ctx.budget.maxCalls) {
      return result({ error: 'tool_call_budget_exceeded', message: '工具调用次数已达上限，请基于已取得信息继续。' });
    }
    ctx.budget.used += 1;
    ctx.callLog.push({ name: name, args: args, at: new Date().toISOString() });

    var def = DEFINITIONS.find(function (d) { return d.name === name; });
    if (!def) return result({ error: 'unknown_tool', message: '不存在或无权调用的工具：' + name });
    var bad = validate(args, def);
    if (bad) return result({ error: 'invalid_arguments', message: bad });

    switch (name) {
      case 'getAthleteSnapshot':
        return result({
          athleteSnapshot: ctx.snapshot,
          note: '事实/派生特征/假设分开；verificationStatus=unverified 的项不得当作实测。缺项见 snapshot.informationGaps。'
        });

      case 'getTrainingHistory': {
        var days = args.windowDays || 90;
        var cutoff = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
        var rows = ctx.history.filter(function (h) {
          return (!args.exerciseId || h.exerciseId === args.exerciseId || h.liftId === args.exerciseId)
            && (!h.date || h.date >= cutoff);
        });
        var page = args.page || 1, size = 20;
        var events = args.includeCompetition ? ctx.events : [];
        return result({
          records: rows.slice((page - 1) * size, page * size),
          total: rows.length,
          page: page,
          pageSize: size,
          competitions: events.filter(function (e) { return e.type === 'competition'; }).slice(0, 20),
          note: '每条记录保留原始负荷单位；不同单位不可直接比较或换算。'
        });
      }

      case 'searchEvidence': {
        if (!deps.rag) return result({ error: 'rag_unavailable', matches: [], counterEvidence: [] });
        var out = deps.rag.search(args.question, { category: args.category, limit: args.limit || 6 });
        return result({ matches: out.matches.map(stripRaw), counterEvidence: out.counterEvidence.map(stripRaw), question: out.query });
      }

      case 'getEvidencePassage':
        if (!deps.rag) return result({ found: false, reason: '资料库不可用' });
        var p = deps.rag.passage(args.sourceId);
        if (p.found) p.card = stripRaw(p.card);
        return result(p);

      case 'listEligibleExercises': {
        var pool = deps.exercises();
        var snapshot = ctx.snapshot || {};
        var banned = (snapshot.restrictions && snapshot.restrictions.bannedExerciseIds) || [];
        var skill = snapshot.skills || {};
        var candidates = [], excluded = [];
        pool.forEach(function (ex) {
          var reason = null;
          if (banned.indexOf(ex.id) >= 0) reason = '明确禁用';
          if (ex.skill && skill[ex.id] && skill[ex.id] === 'novice' && ex.skill === 'advanced') reason = '能力条件未确认';
          if (args.region && args.region !== 'any' && ex.region && ex.region !== args.region && ex.region !== 'all') {
            reason = reason || ('动作模式不匹配 ' + args.region);
          }
          var need = ex.equipment || ex.equips || [];
          if (!Array.isArray(need)) need = [need];
          var avail = args.equipment || ctx.equipment || [];
          var miss = need.filter(function (e) { return avail.length && avail.indexOf(e) < 0 && e !== 'none' && e !== 'bodyweight'; });
          if (miss.length) reason = reason || ('缺少器械 ' + miss.join('/'));
          var cardData = {
            exerciseId: ex.id, name: ex.name, purpose: ex.purpose || ex.cat || '',
            region: ex.region || ex.cat || '', unit: deps.unit(ex.id),
            allowedModes: ex.allowedModes || ex.alt || [], limitation: ex.limitation || '',
            source: 'EX:' + ex.id
          };
          if (reason) excluded.push({ exerciseId: ex.id, reason: reason });
          else candidates.push(cardData);
        });
        return result({
          candidates: candidates.slice(0, 40),
          excluded: excluded.slice(0, 40),
          note: '候选不等于推荐；模型需结合优先级、疲劳与历史自行选择并说明理由。'
        });
      }

      case 'calculateLoads': {
        var ex = deps.findExercise(args.exerciseId);
        var unit = deps.unit(args.exerciseId);
        var base = null;
        var relevant = ctx.history.filter(function (h) {
          return (h.exerciseId === args.exerciseId || h.liftId === args.exerciseId) && isFinite(h.loadValue);
        }).sort(function (a, b) { return (b.date || '').localeCompare(a.date || ''); });
        if (relevant.length) base = { value: relevant[0].loadValue, unit: relevant[0].loadUnit || unit, date: relevant[0].date, source: 'history' };
        var calc = null;
        if (base && args.pct !== undefined) {
          var val = base.value * args.pct;
          var step = unit === 'kg_per_hand' ? 1 : 2.5;
          calc = { loadValue: Math.round(val / step) * step, loadUnit: base.unit, step: step, from: base, pct: args.pct };
        }
        var rest = args.mode === 'cluster' ? '15–30 秒单次间歇（个体校准）' :
          (args.sets >= 5 && args.reps <= 5 ? '5–6 分钟（主项教练默认值）' : '2–3 分钟（辅助教练默认值）');
        return result({
          exerciseId: args.exerciseId,
          sets: args.sets,
          reps: args.reps,
          mode: args.mode || 'traditional',
          loadUnit: unit,
          base: base,
          calculated: calc,
          rest: rest,
          calibrationNeeded: !base,
          message: !base ? '缺少该动作可靠历史基准：重量字段留空，给出热身校准、次数与 RIR 目标，不得按其他动作比例推算。' : null
        });
      }

      case 'auditPlan': {
        var plan = ctx.getPlan();
        if (!plan) return result({ error: 'no_plan', message: '当前尚无完整计划可审计；请先在阶段二产出 plan。' });
        var report = deps.schema.auditPlan(plan, ctx.snapshot, ctx.getAuditCtx());
        return result(report);
      }

      default:
        return result({ error: 'unimplemented', message: '工具尚未实现：' + name });
    }
  }

  function stripRaw(c) {
    if (!c || typeof c !== 'object') return c;
    var o = {};
    Object.keys(c).forEach(function (k) { if (k !== 'raw') o[k] = c[k]; });
    return o;
  }

  return {
    VERSION: VERSION,
    DEFINITIONS: DEFINITIONS,
    configure: configure,
    createContext: createContext,
    execute: execute,
    saveDraftToolName: 'saveDraft' // 系统级，模型不可调用
  };
});
