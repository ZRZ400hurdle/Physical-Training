/* =====================================================================
 * planner-orchestrator.js — 三阶段规划编排
 * 阶段一 需求评估 + 周期蓝图 → 阶段二 全周期计划 → 阶段三 核算与定向修复(≤2轮)
 * 职责：模型负责判断与解释；程序负责取数、计算、校验、日历与历史保护、版本/幂等。
 * 模型调用由注入的 llmChat 完成；密钥与网络细节由宿主掌控，本模块不触碰。
 * 新链路失败返回明确错误状态与可恢复草稿，绝不静默回退规则引擎并冒充 AI 结果。
 * ===================================================================== */
(function (root, factory) {
  var api = factory(typeof module === 'object' && module.exports);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PlannerOrchestrator = api;
})(typeof window !== 'undefined' ? window : globalThis, function (isNode) {
  'use strict';

  var VERSION = 'planner-orchestrator-1.0.0';
  var MAX_REPAIR_ROUNDS = 2;

  var deps = {
    schema: null,
    rag: null,
    tools: null,
    projectRules: [],
    systemPrompt: '',
    promptVersion: 'planner-prompt-1.0.0',
    now: function () { return new Date().toISOString(); }
  };
  function configure(d) { Object.keys(deps).forEach(function (k) { if (d[k] !== undefined) deps[k] = d[k]; }); }

  /* ---------- 幂等与版本 ---------- */
  function makeIdempotencyKey(snapshot) {
    var s = snapshot || {};
    return [
      s.athleteId || '', s.version || '', s.startDate || '', s.requestWeeks || '',
      s.configHash || ''
    ].join('|');
  }
  function versionCheck(snapshot, job) {
    if (!job || !job.inputVersion) return { ok: true };
    if (job.inputVersion !== (snapshot && snapshot.version)) {
      return {
        ok: false,
        reason: '任务输入版本过期：创建时 ' + job.inputVersion + '，当前 ' + (snapshot && snapshot.version),
        code: 'INPUT_VERSION_STALE'
      };
    }
    return { ok: true };
  }

  /* ---------- 状态机 ---------- */
  function nextState(current, action) {
    var map = {
      queued: { start: 'running', cancel: 'cancelled' },
      running: { need_info: 'needs_information', review: 'awaiting_review', fail: 'failed', cancel: 'cancelled', done: 'completed' },
      needs_information: { submit: 'queued', cancel: 'cancelled' },
      awaiting_review: { approve: 'completed', reject: 'needs_review', supersede: 'superseded' },
      needs_review: { approve: 'completed', resubmit: 'queued' },
      failed: { retry: 'queued' },
      completed: { archive: 'archived', supersede: 'superseded' }
    };
    var m = map[current] || {};
    if (!m[action]) return { ok: false, state: current, reason: '非法状态转移 ' + current + ' --' + action };
    return { ok: true, state: m[action] };
  }

  /* ---------- 任务/草稿存储接口：宿主提供（云数据库或本地持久层） ---------- */
  function store(apiStore) {
    return {
      create: apiStore.create,       // (job) => void
      update: apiStore.update,       // (id, patch) => void
      saveArtifact: apiStore.saveArtifact, // (artifactId, obj) => void
      getArtifact: apiStore.getArtifact
    };
  }

  /* ---------- 工具循环：模型提出调用，程序执行，结果回灌 ---------- */
  async function runToolLoop(llmChat, messages, toolCtx, opts) {
    opts = opts || {};
    var model = opts.model;
    var maxRounds = opts.maxRounds || 12;
    var collected = '';
    var trace = [];
    var usage = null;
    for (var round = 0; round < maxRounds; round++) {
      var reply = await llmChat({
        model: model,
        messages: messages,
        tools: deps.tools.DEFINITIONS,
        tool_choice: 'auto',
        stream: true
      });
      var content = reply.content || '';
      var toolCalls = reply.toolCalls || [];
      if (content) collected += content;
      usage = accumulateUsage(usage, reply);
      trace.push({ round: round, contentChars: content.length, toolCalls: toolCalls.map(function (t) { return t.name; }) });

      if (!toolCalls.length) break;

      // 把模型的完整回复（含 tool_calls）放回上下文，再逐条追加工具结果
      messages.push(reply.assistantMessage || {
        role: 'assistant',
        content: content || null,
        tool_calls: toolCalls.map(function (t) {
          return { id: t.id, type: 'function', function: { name: t.name, arguments: JSON.stringify(t.args || {}) } };
        })
      });
      for (var i = 0; i < toolCalls.length; i++) {
        var tc = toolCalls[i];
        var r;
        try { r = deps.tools.execute(tc.name, tc.args || {}, toolCtx); }
        catch (e) { r = { content: JSON.stringify({ error: 'tool_execution_failed', message: String(e && e.message || e) }) }; }
        messages.push({ role: 'tool', tool_call_id: tc.id, content: r.content });
      }
      if (opts.onRound) opts.onRound(round, trace[round]);
    }
    return { content: collected, trace: trace, messages: messages, usage: usage };
  }

  /* ---------- 从模型文本中提取 JSON ---------- */
  function extractJSON(text) {
    if (!text) return null;
    var trimmed = String(text).trim();
    var s = trimmed.indexOf('{'), e = trimmed.lastIndexOf('}');
    var a = trimmed.indexOf('['), b = trimmed.lastIndexOf(']');
    var start, end;
    if (a >= 0 && (s < 0 || a < s)) { start = a; end = b; } else { start = s; end = e; }
    if (start < 0 || end <= start) return null;
    try { return JSON.parse(trimmed.slice(start, end + 1)); }
    catch (err) { return null; }
  }

  function systemMessage(snapshot, phase) {
    var phaseHint = {
      blueprint: '当前为阶段一：只输出 assessment + periodization + review 草稿，不得输出完整训练日。',
      full: '当前为阶段二：依据同一蓝图展开全部请求周数与全部训练日，输出符合契约的完整 plan。',
      repaired: '当前为阶段三：只修正 auditPlan 指出的错误路径，保留已通过与已锁定内容。'
    }[phase] || '';
    var parts = [deps.systemPrompt];
    parts.push('\n【项目硬性要求（项目要求，非文献结论，不得违反）】');
    (deps.projectRules || []).forEach(function (r) { parts.push('- [' + r.id + '|' + r.source + '] ' + r.text); });
    parts.push('\n【输出要求】只返回符合契约的 JSON，不输出正文解释、HTML 或脚本。');
    parts.push(phaseHint);
    parts.push('\n【版本】输入版本 ' + ((snapshot && snapshot.version) || 'unknown') + '；提示词版本 ' + deps.promptVersion + '。');
    return parts.join('\n');
  }

  function buildPlanEnvelope(raw, snapshot, modelInfo, usage) {
    var plan = raw && raw.plan ? raw.plan : raw;
    if (!plan || typeof plan !== 'object') return null;
    return Object.assign({}, plan, {
      provenance: Object.assign({}, plan.provenance || {}, {
        inputs: Object.assign({}, (plan.provenance && plan.provenance.inputs) || {}, {
          athleteId: snapshot && snapshot.athleteId,
          inputVersion: snapshot && snapshot.version,
          snapshotHash: snapshot && snapshot.hash
        }),
        exerciseLibraryVersion: plan.provenance && plan.provenance.exerciseLibraryVersion || 'v3-curated-70',
        evidenceVersion: plan.provenance && plan.provenance.evidenceVersion || 'refs-19-2026-11-25',
        promptVersion: deps.promptVersion,
        model: modelInfo || null,
        validatorVersion: deps.schema.VERSION,
        cost: usage || null,
        generatedAt: deps.now()
      })
    });
  }

  /* ---------- 主流程 ---------- */
  async function run(job, options) {
    options = options || {};
    var cfg = options.config || {};
    var snapshot = job.snapshot;
    var st = store(options.store || {});

    var failure = function (code, message, extra) {
      var out = { ok: false, code: code, message: message, jobId: job.id, state: 'failed' };
      if (extra) Object.assign(out, extra);
      if (st.update) st.update(job.id, { state: 'failed', error: { code: code, message: message }, updatedAt: deps.now() });
      return out;
    };

    // 版本与幂等检查
    var vc = versionCheck(snapshot, job);
    if (!vc.ok) return failure(vc.code, vc.reason, { recoverable: true });
    var idem = makeIdempotencyKey(snapshot);
    if (job.idempotencyKey && job.idempotencyKey !== idem) {
      return failure('IDEMPOTENCY_CONFLICT', '同一任务幂等键发生变化，拒绝生成意外副本', { recoverable: true });
    }
    if (st.update) st.update(job.id, { state: 'running', idempotencyKey: idem, startedAt: deps.now() });

    var toolCtx = deps.tools.createContext({
      snapshot: snapshot,
      history: job.history || [],
      events: job.events || [],
      equipment: (snapshot.equipment && snapshot.equipment.available) || [],
      maxToolCalls: cfg.maxToolCalls || 40,
      getPlan: function () { return currentPlan; },
      getAuditCtx: function () {
        return Object.assign({}, job.auditContext || {}, {
          requiredMetCount: job.auditContext && job.auditContext.requiredMetCount,
          actualMetCount: currentPlan ? (currentPlan.days || []).filter(function (d) {
            return (d.blocks || []).some(function (b) { return b.type === 'met'; });
          }).length : 0,
          metOmissionReason: job.auditContext && job.auditContext.metOmissionReason,
          weeklyDoses: (currentPlan && currentPlan.provenance && currentPlan.provenance.weeklyDoses) || []
        });
      }
    });

    var currentPlan = null;
    var allUsage = null;
    var llmChat = options.llmChat;
    if (typeof llmChat !== 'function') return failure('LLM_UNAVAILABLE', '未提供模型调用通道', { recoverable: true });

    var modelInfo = options.model || null;
    var baseMessages = [
      { role: 'system', content: systemMessage(snapshot, 'blueprint') },
      { role: 'user', content: JSON.stringify({
        task: job.prompt || '依据快照与项目硬性要求生成完整周期计划',
        snapshot: snapshot,
        weeks: snapshot.requestWeeks,
        phases: snapshot.phases || null
      }) }
    ];

    try {
      // ----- 阶段一：需求评估 + 周期蓝图 -----
      if (options.onStage) options.onStage('blueprint', 'start');
      var bpMsgs = baseMessages.slice();
      var bp = await runToolLoop(llmChat, bpMsgs, toolCtx, { model: modelInfo, maxRounds: cfg.blueprintRounds || 8, onRound: options.onToolRound });
      allUsage = accumulateUsage(allUsage, bp);
      var blueprint = extractJSON(bp.content);
      if (!blueprint) return failure('BLUEPRINT_PARSE_FAILED', '阶段一未返回可解析的 JSON 蓝图', { recoverable: true, raw: bp.content.slice(0, 2000) });
      var bpCheck = deps.schema.auditBlueprint
        ? deps.schema.auditBlueprint(blueprint, snapshot, {})
        : deps.schema.auditPlan(blueprint, snapshot, {});
      if (!bpCheck.passed) {
        // 蓝图不完整只提示补齐信息，不静默换规则引擎
        if (st.update) st.update(job.id, { state: 'needs_information', blueprint: blueprint, issues: bpCheck.errors });
        return { ok: false, code: 'NEEDS_INFORMATION', message: '资料充分性不足或蓝图结构不完整', state: 'needs_information', jobId: job.id, blueprint: blueprint, issues: bpCheck.errors };
      }
      if (options.onStage) options.onStage('blueprint', 'done', blueprint);

      // ----- 阶段二：完整计划 -----
      if (options.onStage) options.onStage('full', 'start');
      var fullMsgs = [
        { role: 'system', content: systemMessage(snapshot, 'full') },
        { role: 'user', content: JSON.stringify({
          instruction: '依据同一蓝图展开全部请求周数与全部训练日；近 1–2 周具体，未来周为条件性起点；不得伪造尚未发生的进步。优先直接输出完整 JSON，不要先调用工具；只有缺少动作 ID、器械或证据时才调用工具。',
          blueprint: blueprint,
          snapshot: snapshot,
          planStateHints: job.planStateHints || []
        }) }
      ];
      var full = await runToolLoop(llmChat, fullMsgs, toolCtx, { model: modelInfo, maxRounds: cfg.fullRounds || 14, onRound: options.onToolRound });
      allUsage = accumulateUsage(allUsage, full);
      var rawPlan = extractJSON(full.content);
      currentPlan = buildPlanEnvelope(rawPlan, snapshot, modelInfo, allUsage);
      if (!currentPlan) return failure('PLAN_PARSE_FAILED', '阶段二未返回可解析的完整计划 JSON', { recoverable: true, raw: full.content.slice(0, 2000) });
      if (options.onStage) options.onStage('full', 'done', currentPlan);

      // ----- 阶段三：核算与定向修复（≤2轮） -----
      var audit = deps.schema.auditPlan(currentPlan, snapshot, toolCtx.getAuditCtx());
      var rounds = 0;
      while (!audit.passed && rounds < MAX_REPAIR_ROUNDS) {
        rounds += 1;
        if (options.onStage) options.onStage('repair', 'start', { round: rounds, issues: audit.errors });
        var repairMsgs = [
          { role: 'system', content: systemMessage(snapshot, 'repaired') },
          { role: 'user', content: JSON.stringify({
            instruction: '只修改下列带 JSON 路径的问题；已通过内容与已锁定内容保持不变；不要重写整份计划。优先直接输出修正后的完整 JSON，不要先调用工具。',
            issues: audit.errors,
            warnings: audit.warnings,
            plan: currentPlan
          }) }
        ];
        var rep = await runToolLoop(llmChat, repairMsgs, toolCtx, { model: modelInfo, maxRounds: cfg.repairRounds || 8, onRound: options.onToolRound });
        allUsage = accumulateUsage(allUsage, rep);
        var fixed = extractJSON(rep.content);
        if (fixed) {
          var fixedPlan = buildPlanEnvelope(fixed, snapshot, modelInfo, allUsage);
          currentPlan = fixedPlan || currentPlan;
        }
        audit = deps.schema.auditPlan(currentPlan, snapshot, toolCtx.getAuditCtx());
        if (options.onStage) options.onStage('repair', 'done', { round: rounds, passed: audit.passed });
      }

      currentPlan.review = Object.assign({}, currentPlan.review || {}, {
        errors: audit.errors,
        warnings: audit.warnings,
        approval: audit.passed ? 'needs_review' : 'needs_review',
        repairRounds: rounds,
        unresolved: !audit.passed,
        provenance: currentPlan.provenance,
        decisions: (currentPlan.review && currentPlan.review.decisions) || []
      });

      var artifactId = 'plan_' + job.id;
      if (st.saveArtifact) st.saveArtifact(artifactId, currentPlan);
      var state = audit.passed ? 'awaiting_review' : 'needs_review';
      if (st.update) st.update(job.id, {
        state: state,
        planArtifactId: artifactId,
        audit: audit,
        blueprint: blueprint,
        toolCallLog: toolCtx.callLog,
        usage: allUsage,
        updatedAt: deps.now()
      });

      return {
        ok: true,
        state: state,
        jobId: job.id,
        plan: currentPlan,
        blueprint: blueprint,
        audit: audit,
        repairRounds: rounds,
        usage: allUsage,
        toolCallLog: toolCtx.callLog,
        message: audit.passed
          ? '已生成并通过程序校验，等待教练审核发布。'
          : '程序校验仍有未解决问题，已保存为待审草稿，不会发布。'
      };
    } catch (err) {
      var msg = (err && err.error && err.error.message) || err && err.message || '未知模型错误';
      return failure('GENERATION_FAILED', '生成失败：' + msg, {
        recoverable: true,
        partial: currentPlan || null,
        hint: '任务可重试；原计划未被覆盖，也不会回退到规则引擎冒充 AI 结果。'
      });
    }
  }

  function accumulateUsage(a, b) {
    if (!b || !b.usage) return a || null;
    if (!a) return b.usage;
    return {
      prompt_tokens: (a.prompt_tokens || 0) + (b.usage.prompt_tokens || 0),
      completion_tokens: (a.completion_tokens || 0) + (b.usage.completion_tokens || 0),
      total_tokens: (a.total_tokens || 0) + (b.usage.total_tokens || 0)
    };
  }

  return {
    VERSION: VERSION,
    MAX_REPAIR_ROUNDS: MAX_REPAIR_ROUNDS,
    configure: configure,
    run: run,
    nextState: nextState,
    makeIdempotencyKey: makeIdempotencyKey,
    versionCheck: versionCheck,
    extractJSON: extractJSON,
    systemMessage: systemMessage
  };
});
