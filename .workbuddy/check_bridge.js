/* 单一入口桥接层自检：AI 新 schema → 工作台原生 plan 结构 */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const Bridge = require(path.join(__dirname, '..', 'planner', 'planner-bridge.js'));

function skeleton() {
  return {
    days: [
      { dateStr: '2026-12-01', week: 1, weekday: '周二', phaseKey: 'gpp', phaseName: '一般储备期', title: '力量 A', deload: false, status: 'planned', rows: [] },
      { dateStr: '2026-12-03', week: 1, weekday: '周四', phaseKey: 'gpp', phaseName: '一般储备期', title: '力量 B', deload: false, status: 'planned', rows: [] }
    ]
  };
}
function aiPlan() {
  return {
    assessment: { priorities: [{ label: '提升下肢最大力量' }] },
    periodization: { cycleGoal: '储备期打基础' },
    provenance: { model: { id: 'm1', name: '规划模型' } },
    review: { warnings: [{ path: 'days[0]', message: '课长接近上限' }] },
    days: [
      {
        date: '2026-12-01', type: 'gym', objective: '力量 A', estimatedMinutes: 70, weeklyLoad: 100,
        blocks: [
          {
            id: 'b1', type: 'power', exerciseId: 'power_clean', purpose: '爆发', order: 1,
            prescription: { sets: 1, reps: 15, intensity: '80%', loadValue: 80, loadUnit: 'kg_total', rest: '单次间20s', sideBasis: '', quality: 'RPE8', mode: 'cluster', intraRest: 20 },
            rationale: '储备期群聚练速率', stopRules: '输出下降20%即停', alternatives: { down: ['kb_swing'], up: [] }, evidenceIds: []
          },
          {
            id: 'b2', type: 'strength', exerciseId: 'back_squat', purpose: '主项', order: 2,
            prescription: { sets: 5, reps: 10, intensity: '62.5%', loadValue: 100, loadUnit: 'kg_total', rest: '5–6 min', sideBasis: '', quality: 'RIR2' },
            rationale: '基础力量容量', stopRules: '', alternatives: [], evidenceIds: []
          }
        ]
      },
      {
        date: '2026-12-03', type: 'field', objective: '专项体能', estimatedMinutes: 60, weeklyLoad: 80,
        blocks: [
          {
            id: 'b3', type: 'met', exerciseId: 'sprint_30m', purpose: '加速', order: 1,
            prescription: { sets: 6, reps: null, duration: '', distance: '30 m', intensity: '质量跑', loadValue: null, loadUnit: '', rest: '2–3 min', sideBasis: '', quality: '主观质量' },
            rationale: '短加速', stopRules: '速度下降10%停止', alternatives: [], evidenceIds: []
          }
        ]
      }
    ]
  };
}

test('桥接：AI 计划转成工作台原生 structure', () => {
  const out = Bridge.adaptPlan(aiPlan(), {
    skeleton: skeleton(), student: { id: 's1' }, config: { sessionDays: 2 },
    exercises: [
      { id: 'power_clean', name: '高翻', cat: '主项', main: true },
      { id: 'back_squat', name: '杠铃背蹲', cat: '主项', main: true },
      { id: 'sprint_30m', name: '30米冲刺', cat: '速度' },
      { id: 'kb_swing', name: '壶铃摆动', cat: '奥举爆发' }
    ],
    trainingEngine: {
      DUAL: ['power_clean'],
      unit: function () { return 'kg总重'; },
      profile: function () { return { level: '中级' }; }
    },
    audit: { errors: [] }
  });
  assert.equal(out.engineVersion, 3);
  assert.equal(out.profile.focus, '提升下肢最大力量');
  assert.equal(out.days.length, 2);
  assert.equal(out.days[0].dateStr, '2026-12-01');
  assert.equal(out.days[0].phaseName, '一般储备期');
  assert.equal(out.days[0].rows.length, 2);
  const clean = out.days[0].rows[0];
  assert.equal(clean.name, '高翻');
  assert.equal(clean.group, '功率');
  assert.equal(clean.unit, 'kg总重');
  assert.equal(clean.weight, 80);
  assert.equal(clean.pct, 80);
  assert.equal(clean.struct.type, 'cluster');
  assert.equal(clean.struct.segments, 15);
  assert.equal(clean.struct.intraRest, 20);
  assert.equal(clean.olySwitch, true);
  assert.equal(clean.alt.down[0], '壶铃摆动');
  assert.ok(clean.source.indexOf('AI 规划') === 0);
  assert.equal(clean.actual, undefined);
  const squat = out.days[0].rows[1];
  assert.equal(squat.pct, 62.5);
  assert.equal(squat.targetRpe, 8);
  assert.equal(squat.struct.type, 'traditional');
  assert.equal(squat.olySwitch, false);
  assert.equal(out.days[1].rows[0].kind, 'conditioning');
  assert.equal(out.days[1].rows[0].dose, '30 m × 6 组');
  assert.equal(out.warnings.length, 1);
});

test('桥接：不把无百分比的强度伪造为 pct，审计错误进入待复核', () => {
  const ai = aiPlan();
  ai.days[0].blocks[1].prescription.intensity = '按 RIR 校准';
  const out = Bridge.adaptPlan(ai, {
    skeleton: skeleton(), config: { sessionDays: 2 },
    exercises: [], trainingEngine: { DUAL: [], unit: function () { return 'kg总重'; } },
    audit: { errors: [{ code: 'SESSION_OVERRUN', path: 'days[0]', message: '超课长' }] }
  });
  assert.equal(out.days[0].rows[1].pct, null);
  assert.ok(out.warnings.some(function (w) { return w.indexOf('SESSION_OVERRUN') >= 0; }));
});

test('桥接：快照只取引擎日历的日期，缺失 1RM 记为信息缺口', () => {
  const snap = Bridge.buildSnapshot(
    { id: 's2', sport: '篮球' },
    { phaseWeeks: { gpp: 2 }, sessionDays: 2, equip: ['barbell'] },
    skeleton(), {}
  );
  assert.deepEqual(snap.availability.dates, ['2026-12-01', '2026-12-03']);
  assert.equal(snap.requestWeeks, 2);
  assert.equal(snap.phases.length, 2);
  assert.ok(snap.informationGaps.some(function (g) { return g.indexOf('1RM') >= 0; }));
});

/* ---------- 按钮链路：AI 成功/失败都不产生规则计划 ---------- */
const fs = require('node:fs');
const vm = require('node:vm');
const { harness } = require('./test_harness');

function loadPlannerModules(h) {
  ['planner/planner-schema.js', 'planner/planner-rag.js', 'planner/planner-tools.js',
    'planner/planner-prompt.js', 'planner/planner-orchestrator.js',
    'planner/planner-cloud.js', 'planner/planner-bridge.js'].forEach(function (name) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', name), 'utf8'), h.context, { filename: name });
  });
}
function setupAiHarness() {
  const h = harness();
  h.run(`state=defaultState();state.startDate='2026-11-30';
    state.phaseWeeks={gpp:2,power:0,speed:0,conversion:0};state.sessionDays=2;
    state.students=[{id:'s1',name:'测试运动员',sport:'篮球',age:22,weight:85,back_squat:140,power_clean:90,testDate:'2026-11-20',schedule:[]}];
    state.selectedId='s1';`);
  h.context.window.__SYNC_PLAN_TEST__ = false;
  loadPlannerModules(h);
  // vm 沙箱里的 window 是普通对象；浏览器里 window 就是全局对象。
  ['PlannerCloud', 'PlannerOrchestrator', 'PlannerBridge', 'PlannerSchema', 'PlannerTools', 'PlannerRAG', 'PlannerPrompt'].forEach(function (k) {
    h.context[k] = h.context.window[k];
  });
  return h;
}

test('按钮链路：生成计划直接落 AI 计划，不生成规则计划', async () => {
  const h = setupAiHarness();
  h.context.PlannerCloud.ensure = async function () {
    h.context.PlannerCloud.state.model = { id: 'mock-model', name: 'Mock' };
  };
  h.context.PlannerCloud.llmChat = async function () { return { content: '', toolCalls: [] }; };
  h.context.PlannerOrchestrator.run = async function () {
    return {
      ok: true, state: 'awaiting_review', plan: aiPlan(),
      audit: { passed: true, errors: [], warnings: [] },
      blueprint: { assessment: {}, periodization: {} }, repairRounds: 0
    };
  };
  await h.run('generatePlan()');
  const stored = JSON.parse(h.run('JSON.stringify(currentPlan())'));
  assert.equal(stored.studentName, '测试运动员');
  assert.equal(stored.engineVersion, 3);
  assert.equal(stored.days[0].rows[0].name, '高翻');
  assert.ok(stored.days[0].rows[0].source.indexOf('规划模型') >= 0);
  assert.equal(h.run('state.plans.length'), 1);
});

test('按钮链路：AI 失败保留原计划，不静默回退规则引擎', async () => {
  const h = setupAiHarness();
  const before = h.run('JSON.stringify(state.plans)');
  h.context.PlannerCloud.ensure = async function () {
    h.context.PlannerCloud.state.model = { id: 'mock-model', name: 'Mock' };
  };
  h.context.PlannerCloud.llmChat = async function () { return { content: '', toolCalls: [] }; };
  h.context.PlannerOrchestrator.run = async function () {
    return { ok: false, code: 'GENERATION_FAILED', message: '模拟失败' };
  };
  await h.run('generatePlan()');
  assert.equal(h.run('JSON.stringify(state.plans)'), before);
});

test('按钮链路：限流后进入冷却，短时间内不会反复请求模型', async () => {
  const h = setupAiHarness();
  let calls = 0;
  h.context.PlannerCloud.ensure = async function () {
    h.context.PlannerCloud.state.model = { id: 'mock-model', name: 'Mock' };
  };
  h.context.PlannerCloud.llmChat = async function () { return { content: '', toolCalls: [] }; };
  h.context.PlannerOrchestrator.run = async function () {
    calls++;
    return { ok: false, code: 'GENERATION_FAILED', message: '模型请求过于频繁，已自动等待重试' };
  };
  await h.run('generatePlan()');
  assert.equal(h.run('genCooldownUntil > Date.now()'), true);
  await h.run('generatePlan()');
  assert.equal(calls, 1);
});

test('按钮链路：自带模型不受内置模型限流冷却影响', async () => {
  const h = setupAiHarness();
  h.context.PlannerCloud.customConfig = function () {
    return { baseUrl: 'https://x.com/v1', apiKey: 'k', modelId: 'm' };
  };
  let calls = 0;
  h.context.PlannerCloud.ensure = async function () {
    h.context.PlannerCloud.state.model = { id: 'm', name: 'BYOK', source: 'custom' };
  };
  h.context.PlannerCloud.llmChat = async function () { return { content: '', toolCalls: [] }; };
  h.context.PlannerOrchestrator.run = async function () {
    calls++;
    return { ok: true, state: 'awaiting_review', plan: aiPlan(),
      audit: { passed: true, errors: [], warnings: [] }, repairRounds: 0 };
  };
  h.run('genCooldownUntil = Date.now() + 60000');
  await h.run('generatePlan()');
  assert.equal(calls, 1, '自带模型应跳过内置模型的 30 秒冷却');
  assert.equal(h.run('state.plans.length'), 1);
});
