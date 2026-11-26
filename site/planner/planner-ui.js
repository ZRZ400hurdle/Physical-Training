/* =====================================================================
 * planner-ui.js — AI 规划页面交互
 * 只做取数、组装、展示与审核动作；训练规则全部在 planner/* 与 TrainingEngine。
 * ===================================================================== */
(function () {
  'use strict';

  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var STORE_KEY = 'basketball_snc_workbench_v2';
  var LOCAL_JOBS = 'planner_jobs_local_v1';
  var LOCAL_PLANS = 'planner_plans_local_v1';

  var ui = {
    student: null, running: false, abort: null,
    currentJob: null, currentPlan: null, currentAudit: null,
    activeTab: 'check'
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function log(text, cls) {
    var el = $('#log');
    var d = document.createElement('div');
    if (cls) d.className = cls;
    d.textContent = text;
    el.appendChild(d);
    el.scrollTop = el.scrollHeight;
  }
  function setStep(name, status) {
    var el = $('#steps [data-step="' + name + '"]');
    if (!el) return;
    el.classList.remove('active', 'done');
    if (status === 'active') el.classList.add('active');
    if (status === 'done') el.classList.add('done');
  }

  /* ---------- 读取工作台数据 ---------- */
  function loadWorkbench() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || '{}'); }
    catch (e) { return {}; }
  }
  function localGet(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key) || 'null') || fallback; }
    catch (e) { return fallback; }
  }
  function localSet(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); return true; }
    catch (e) { return false; }
  }

  function initStudents() {
    var wb = loadWorkbench();
    var list = wb.students || [];
    var sel = $('#selStudent');
    sel.innerHTML = '<option value="">— 选择运动员 —</option>' + list.map(function (s) {
      return '<option value="' + esc(s.id) + '">' + esc(s.name || '未命名') + '</option>';
    }).join('');
    if (list.length) {
      var last = wb.selectedId;
      if (last && list.some(function (s) { return s.id === last; })) sel.value = last;
      else sel.selectedIndex = 1;
      onStudentChange();
    }
    var today = new Date();
    var d = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
    $('#startDate').value = d;
  }

  function onStudentChange() {
    var wb = loadWorkbench();
    var id = $('#selStudent').value;
    ui.student = (wb.students || []).find(function (s) { return s.id === id; }) || null;
    renderSnapshot();
  }

  function hashObj(obj) {
    var s = JSON.stringify(obj || {});
    var h = 0;
    for (var i = 0; i < s.length; i++) { h = ((h << 5) - h + s.charCodeAt(i)) | 0; }
    return 'h' + Math.abs(h).toString(36);
  }

  /* ---------- 冻结输入快照：事实 / 派生特征 / 假设分开 ---------- */
  function buildSnapshot() {
    var s = ui.student;
    if (!s) return null;
    var wb = loadWorkbench();
    var weeks = parseInt($('#weeks').value, 10) || 12;
    var startDate = $('#startDate').value || new Date().toISOString().slice(0, 10);
    var hist = (wb.rpeHistory || []).filter(function (h) { return h.studentId === s.id; });
    var plans = (wb.plans || []).filter(function (p) { return p.studentId === s.id; });
    var profile = (typeof TrainingEngine.profile === 'function') ? TrainingEngine.profile(s) : {};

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
    ['squat', 'bench', 'deadlift', 'clean', 'pushPress', 'splitJerk', 'snatch'].forEach(function (k) {
      var v = s[k] || (s.tests && s.tests[k]);
      if (v) fact('1RM:' + k, v, 'kg', 'measured');
    });

    var bans = [];
    ['shoulder', 'knee', 'back'].forEach(function (k) {
      if (s[k]) bans.push({ area: k, note: s[k] });
    });
    if (s.restrictions) bans = bans.concat(s.restrictions);

    var snap = {
      athleteId: s.id,
      version: 'snap-' + Date.now() + '-' + hashObj(s),
      frozenAt: new Date().toISOString(),
      requestWeeks: weeks,
      startDate: startDate,
      availability: {
        dates: (s.availableDates || s.available || []),
        maxMinutes: s.sessionMinutes || s.lessonMinutes || 0
      },
      facts: facts,
      derivedFeatures: {
        level: profile.level || s.level || '',
        lowerBias: profile.lowerBias || '',
        priority: profile.priority || '',
        note: '由程序从实测与档案派生，不是模型结论；常模无出处时不生成百分位。'
      },
      assumptions: [
        '未提供统一协议的跳跃/短触地测试时，不给出力量—速度曲线类型结论。',
        '位置/水平仅作判断材料，不映射为预设课表。'
      ],
      skills: s.skills || {},
      restrictions: {
        bannedExerciseIds: s.bannedExerciseIds || [],
        notes: bans
      },
      equipment: { available: wb.equip || s.equipment || [] },
      informationGaps: [],
      configHash: hashObj({ s: s, weeks: weeks, startDate: startDate })
    };
    if (!snap.availability.dates || !snap.availability.dates.length) {
      snap.informationGaps.push('未确认可用训练日期：需教练补充，缺此项不允许生成可执行计划。');
    }
    if (!facts.some(function (f) { return f.field.indexOf('1RM:') === 0; })) {
      snap.informationGaps.push('缺少任何实测 1RM：重量字段留空并安排热身校准，不得按其它动作比例推算。');
    }
    return snap;
  }

  function renderSnapshot() {
    var el = $('#snapshotView');
    if (!ui.student) { el.innerHTML = '<span class="hint">选择运动员后显示冻结快照要点。</span>'; return; }
    var snap = buildSnapshot();
    if (!snap) { el.innerHTML = ''; return; }
    el.innerHTML =
      '<span>版本：<b>' + esc(snap.version.slice(0, 22)) + '…</b></span>' +
      '<span>实测事实：<b>' + snap.facts.filter(function (f) { return f.verificationStatus === 'measured'; }).length + '</b></span>' +
      '<span>信息缺口：<b>' + snap.informationGaps.length + '</b></span>' +
      '<span>禁用动作：<b>' + snap.restrictions.bannedExerciseIds.length + '</b></span>';
  }

  /* ---------- 配置模块依赖 ---------- */
  function configureModules() {
    var exercises = (typeof EXERCISES !== 'undefined') ? EXERCISES : [];
    var references = (typeof REFERENCES !== 'undefined') ? REFERENCES : [];
    var byId = {};
    exercises.forEach(function (e) { byId[e.id] = e; });

    PlannerRAG.configure({
      references: function () { return references; },
      exercises: function () { return exercises; },
      cases: function () { return []; }
    });
    PlannerSchema.configure({
      exerciseById: function (id) { return byId[id] || null; },
      evidenceById: function (id) { return PlannerRAG.byId(id); },
      // 以冻结快照中的可用器械为准；空数组表示“未声明器械清单”，此时跳过器械硬校验
      equipmentIds: function () {
        var snap = buildSnapshot();
        return (snap && snap.equipment && snap.equipment.available) || [];
      }
    });
    PlannerTools.configure({
      schema: PlannerSchema,
      rag: PlannerRAG,
      exercises: function () { return exercises; },
      findExercise: function (id) { return byId[id] || null; },
      unit: function (id) { return (typeof TrainingEngine.unit === 'function') ? TrainingEngine.unit(id) : 'kg_total'; },
      snapshot: function () { return buildSnapshot() || {}; },
      history: function () { return []; },
      events: function () { return []; },
      equipment: function () { return []; }
    });
    PlannerOrchestrator.configure({
      schema: PlannerSchema,
      rag: PlannerRAG,
      tools: PlannerTools,
      projectRules: PlannerSchema.PROJECT_RULES,
      systemPrompt: PlannerPrompt.SYSTEM_PROMPT,
      promptVersion: PlannerPrompt.VERSION
    });
  }

  /* ---------- 本地任务存储（未登录 / 回退时） ---------- */
  function localStore() {
    return {
      create: function (job) {
        var jobs = localGet(LOCAL_JOBS, []);
        var i = jobs.findIndex(function (j) { return j.id === job.id; });
        if (i >= 0) jobs[i] = job; else jobs.unshift(job);
        localSet(LOCAL_JOBS, jobs.slice(0, 100));
      },
      update: function (id, patch) {
        var jobs = localGet(LOCAL_JOBS, []);
        var j = jobs.find(function (x) { return x.id === id; });
        if (j) { Object.assign(j, patch); localSet(LOCAL_JOBS, jobs); }
      },
      saveArtifact: function (artifactId, obj) {
        var plans = localGet(LOCAL_PLANS, {});
        plans[artifactId] = obj;
        localSet(LOCAL_PLANS, plans);
      },
      getArtifact: function (artifactId) { return localGet(LOCAL_PLANS, {})[artifactId] || null; }
    };
  }

  /* ---------- 运行任务 ---------- */
  async function runJob(existingJob) {
    if (ui.running) return;
    var snap = buildSnapshot();
    if (!snap) { log('请先选择运动员', 'err'); return; }

    ui.running = true;
    $('#btnRun').disabled = true; $('#btnCancel').style.display = '';
    $('#btnRetry').style.display = 'none';
    $('#log').innerHTML = '';
    setStep('input', 'done');

    var job = existingJob || {
      id: 'job_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      state: 'queued',
      snapshot: snap,
      prompt: $('#taskPrompt').value.trim() || '依据快照与项目硬性要求生成完整周期计划',
      history: [], events: [], auditContext: {}
    };
    if (existingJob) {
      // 版本检查：快照变化时拒绝覆盖
      var vc = PlannerOrchestrator.versionCheck(snap, job);
      if (!vc.ok) { log(vc.reason, 'err'); ui.running = false; return; }
      job.snapshot = snap;
    }
    ui.currentJob = job;
    localStore().create(job);

    log('初始化云端模型…', 'dim');
    try {
      await PlannerCloud.ensure();
      var m = PlannerCloud.state.model;
      log('模型已就绪：' + (m && (m.name || m.id)), 'ok');
      if (m && m.supportsToolCall === false) {
        log('当前模型不支持工具调用；规划 Agent 无法安全取数，已停止。请由应用管理员选择支持 tool call 的模型。', 'err');
        finishRun(false);
        return;
      }
    } catch (e) {
      var msg = PlannerCloud.errText(e);
      log('初始化失败：' + msg, 'err');
      finishRun(false);
      return;
    }

    // 适配 orchestrator 的 llmChat 接口（含 toolCalls 归一）
    var llmChat = async function (opts) {
      return PlannerCloud.llmChat({
        model: opts.model, messages: opts.messages, tools: opts.tools,
        tool_choice: opts.tool_choice, stream: true, signal: ui.abort ? ui.abort.signal : undefined
      });
    };

    ui.abort = (typeof AbortController !== 'undefined') ? new AbortController() : null;

    var result = await PlannerOrchestrator.run(job, {
      config: { maxToolCalls: 40 },
      store: localStore(),
      llmChat: llmChat,
      model: PlannerCloud.state.model,
      onStage: function (stage, status, data) {
        if (stage === 'blueprint') {
          if (status === 'start') { setStep('blueprint', 'active'); log('阶段一：需求评估与周期蓝图…'); }
          if (status === 'done') { setStep('blueprint', 'done'); log('蓝图完成：' + ((data.assessment && data.assessment.priorities || []).length) + ' 个训练优先项', 'ok'); }
        }
        if (stage === 'full') {
          if (status === 'start') { setStep('full', 'active'); log('阶段二：按蓝图展开全部训练日…'); }
          if (status === 'done') { setStep('full', 'done'); log('已生成 ' + ((data.days || []).length) + ' 个训练日', 'ok'); }
        }
        if (stage === 'repair') {
          if (status === 'start') { setStep('audit', 'active'); log('阶段三第 ' + data.round + ' 轮核算：' + data.issues.length + ' 个问题', 'warn'); }
          if (status === 'done') log('第 ' + data.round + ' 轮修复' + (data.passed ? '通过' : '仍有未解决问题'), data.passed ? 'ok' : 'warn');
        }
      },
      onToolRound: function (round, trace) {
        var calls = trace.toolCalls || [];
        if (calls.length) log('  工具轮 ' + (round + 1) + '：' + calls.join(', '), 'dim');
      }
    });

    // 云端持久化（登录后）
    try {
      var persisted = await PlannerCloud.saveJob(ui.currentJob);
      log('任务持久化：' + (persisted.persisted === 'cloud' ? '云数据库' : '本机（' + (persisted.reason || '未登录') + '）'), 'dim');
    } catch (e) { log('云端保存失败（不影响本机草稿）：' + PlannerCloud.errText(e), 'warn'); }

    handleResult(result);
  }

  function handleResult(result) {
    finishRun(result.ok);
    if (!result.ok) {
      log('生成未通过：' + (result.message || result.code), result.code === 'NEEDS_INFORMATION' ? 'warn' : 'err');
      if (result.issues) {
        log('缺少信息：' + result.issues.map(function (i) { return i.message; }).join('；'), 'warn');
      }
      if (result.code === 'GENERATION_FAILED' || result.code === 'LLM_UNAVAILABLE') {
        $('#btnRetry').style.display = '';
        $('#runHint').textContent = result.hint || '可重试；原计划未被覆盖，也不会回退规则引擎。';
      }
      renderCheck(result.issues || [], result.plan, result.state || 'failed');
      return;
    }
    ui.currentPlan = result.plan;
    ui.currentAudit = result.audit;
    setStep('audit', 'done');
    setStep('review', 'active');
    log(result.message, result.audit.passed ? 'ok' : 'warn');
    $('#reviewBar').style.display = '';
    renderResultTabs();
    renderCheck([], result.plan, result.state);
    renderJobList();
  }

  function finishRun(ok) {
    ui.running = false;
    $('#btnRun').disabled = false;
    $('#btnCancel').style.display = 'none';
    ui.abort = null;
  }

  /* ---------- 结果渲染 ---------- */
  function renderResultTabs() { $('#resultTabs').style.display = ''; }
  function setStatePill(state) {
    var el = $('#statePill');
    el.style.display = '';
    el.className = 'pill ' + state;
    el.textContent = ({
      awaiting_review: '待教练审核', needs_review: '需复核 · 未发布', completed: '已批准',
      failed: '生成失败', needs_information: '待补充信息'
    })[state] || state;
  }

  function renderCheck(issues, plan, state) {
    var body = $('#resultBody');
    setStatePill(state || 'draft');
    var list = (ui.currentAudit && ui.currentAudit.errors) || issues || [];
    var warns = (ui.currentAudit && ui.currentAudit.warnings) || [];
    var html = '';
    html += '<div style="font-size:12.5px;color:var(--muted);margin-bottom:10px">' +
      '程序校验：' + (ui.currentAudit ? (ui.currentAudit.passed ? '<b style="color:var(--green)">通过</b>' : '<b style="color:var(--red)">未通过</b>') : '未完成') +
      ' · 修复轮次：' + ((plan && plan.review && plan.review.repairRounds) || 0) + '/2</div>';
    if (!list.length && !warns.length) {
      html += '<div style="padding:14px;background:#e7f8f4;border-radius:9px;color:#0b7a6c;font-size:13px">无硬错误，无待审提醒。程序通过仅表示满足可检查条件，不等于计划科学最优。</div>';
    }
    list.forEach(function (i) {
      html += '<div class="issue error"><b>' + esc(i.code) + '</b> <code>' + esc(i.path) + '</code><div>' + esc(i.message) + '</div></div>';
    });
    warns.forEach(function (i) {
      html += '<div class="issue ' + esc(i.level) + '"><b>' + esc(i.code) + '</b> <code>' + esc(i.path) + '</code><div>' + esc(i.message) + '</div></div>';
    });
    body.innerHTML = html;
  }

  function renderTab(tab) {
    ui.activeTab = tab;
    $$('#resultTabs .tab').forEach(function (t) { t.classList.toggle('active', t.dataset.tab === tab); });
    var body = $('#resultBody');
    if (!ui.currentPlan) { body.innerHTML = '<div class="empty">暂无计划。</div>'; return; }
    var data =
      tab === 'assessment' ? { assessment: ui.currentPlan.assessment, periodization: ui.currentPlan.periodization, blueprint: ui.currentJob && ui.currentJob.blueprint } :
      tab === 'days' ? { days: ui.currentPlan.days, progression: ui.currentPlan.progression } :
      tab === 'provenance' ? { provenance: ui.currentPlan.provenance, review: ui.currentPlan.review, toolCallLog: ui.currentJob && ui.currentJob.toolCallLog } : null;
    if (tab === 'check') { renderCheck([], ui.currentPlan, ui.currentJob && ui.currentJob.state); return; }
    body.innerHTML = '<div class="json">' + esc(JSON.stringify(data || {}, null, 2)) + '</div>';
  }

  /* ---------- 审核动作 ---------- */
  function approve() {
    if (!ui.currentPlan || !ui.currentJob) return;
    var plans = localGet(LOCAL_PLANS, {});
    var aid = 'plan_' + ui.currentJob.id;
    ui.currentPlan.review = Object.assign({}, ui.currentPlan.review || {}, {
      approval: 'approved', approvedAt: new Date().toISOString()
    });
    plans[aid] = ui.currentPlan;
    localSet(LOCAL_PLANS, plans);
    localStore().update(ui.currentJob.id, { state: 'completed' });
    ui.currentJob.state = 'completed';
    // 云审计记录
    if (PlannerCloud.state.signedIn) {
      PlannerCloud.ensure().then(function () {
        var cloud = PlannerCloud.state.cloud;
        return cloud.database.from('plan_reviews').insert({
          job_key: ui.currentJob.id, artifact_key: aid, decision: 'approved',
          reviewer: (PlannerCloud.state.user && PlannerCloud.state.user.name) || null, note: ''
        });
      }).catch(function () {});
    }
    setStatePill('completed');
    log('已批准并保存为草稿（未改写工作台已完成/锁定的计划）。', 'ok');
    renderJobList();
  }

  function reject() {
    if (!ui.currentJob) return;
    localStore().update(ui.currentJob.id, { state: 'needs_review' });
    ui.currentJob.state = 'needs_review';
    setStatePill('needs_review');
    log('已打回教练复核；计划未发布。', 'warn');
    renderJobList();
  }

  function exportJSON() {
    if (!ui.currentPlan) return;
    var blob = new Blob([JSON.stringify(ui.currentPlan, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'AI规划_' + (ui.student ? ui.student.name : '计划') + '_' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  function renderJobList() {
    var jobs = localGet(LOCAL_JOBS, []);
    var el = $('#jobList');
    if (!jobs.length) { el.innerHTML = '<div class="empty">暂无任务。</div>'; return; }
    el.innerHTML = jobs.slice(0, 12).map(function (j) {
      return '<div class="issue info" style="margin-bottom:8px"><b>' + esc(j.id) + '</b> <span class="pill ' + esc(j.state) + '">' + esc(j.state) + '</span>' +
        '<div>输入版本 ' + esc(String(j.snapshot && j.snapshot.version || '').slice(0, 24)) + ' · ' + esc((j.updatedAt || j.createdAt || '').slice(0, 19)) + '</div></div>';
    }).join('');
  }

  /* ---------- 事件绑定 ---------- */
  function bind() {
    $('#selStudent').addEventListener('change', onStudentChange);
    $('#btnRun').addEventListener('click', function () { runJob(null); });
    $('#btnCancel').addEventListener('click', function () {
      if (ui.abort) ui.abort.abort();
      localStore().update(ui.currentJob.id, { state: 'cancelled' });
      ui.currentJob.state = 'cancelled';
      log('已停止；任务保留为可恢复草稿。', 'warn');
      finishRun(false);
    });
    $('#btnRetry').addEventListener('click', function () {
      if (ui.currentJob) { ui.currentJob.state = 'queued'; runJob(ui.currentJob); }
    });
    $('#resultTabs').addEventListener('click', function (e) {
      var t = e.target.closest('.tab');
      if (t) renderTab(t.dataset.tab);
    });
    $('#btnApprove').addEventListener('click', approve);
    $('#btnReject').addEventListener('click', reject);
    $('#btnExport').addEventListener('click', exportJSON);
    $('#btnLogin').addEventListener('click', async function () {
      try { await PlannerCloud.signIn(); }
      catch (e) { log('登录失败：' + PlannerCloud.errText(e), 'err'); }
    });
    $('#btnLogout').addEventListener('click', async function () {
      await PlannerCloud.signOut();
      refreshCloudState();
    });
  }

  async function refreshCloudState() {
    var el = $('#cloudState');
    try {
      await PlannerCloud.ensure({ skipAuthCallback: false });
      var signed = PlannerCloud.state.signedIn;
      el.textContent = '云端：已连接' + (signed ? ' · 已登录（草稿可跨设备）' : ' · 未登录（草稿仅本机）');
      $('#btnLogin').style.display = signed ? 'none' : '';
      $('#btnLogout').style.display = signed ? '' : 'none';
    } catch (e) {
      el.textContent = '云端：不可用（' + PlannerCloud.errText(e) + '）';
    }
  }

  async function init() {
    configureModules();
    initStudents();
    bind();
    renderJobList();
    await refreshCloudState();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
