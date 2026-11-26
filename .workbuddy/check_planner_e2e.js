/* 规划 Agent 端到端模拟：mock 大模型 + 真实 function calling 循环 + 三阶段 + 定向修复 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const P = require(path.join(__dirname, '..', 'planner', 'planner-schema.js'));
const R = require(path.join(__dirname, '..', 'planner', 'planner-rag.js'));
const T = require(path.join(__dirname, '..', 'planner', 'planner-tools.js'));
const O = require(path.join(__dirname, '..', 'planner', 'planner-orchestrator.js'));
const PM = require(path.join(__dirname, '..', 'planner', 'planner-prompt.js'));

const EX = [
  { id: 'clean', name: '高翻', equipment: ['barbell'], region: 'lower' },
  { id: 'squat', name: '深蹲', equipment: ['barbell', 'rack'], region: 'lower' },
  { id: 'db_bench', name: '卧推', equipment: ['dumbbell'], region: 'upper_push' },
  { id: 'rope_jump', name: '跳绳', equipment: ['none'], tags: ['无器械核心'] }
];
const REFS = [
  { t: 'E01 · ACSM · DOI 10.1249/MSS.0000000000003897', k: '力量功率处方不同。 适用边界：成人一般结论。' },
  { t: 'E07 · Cluster meta · DOI 10.1186/s40798-026-01106-w', k: '群聚维持速度。 适用边界：未验证 1×15。' }
];
P.configure({ exerciseById: id => EX.find(e => e.id === id) || null, evidenceById: id => R.byId(id), equipmentIds: () => ['barbell', 'rack', 'dumbbell', 'none'] });
R.configure({ references: () => REFS, exercises: () => EX, cases: () => [] });
T.configure({ schema: P, rag: R, exercises: () => EX, findExercise: id => EX.find(e => e.id === id) || null, unit: id => (id === 'db_bench' ? 'kg_per_hand' : 'kg_total'), snapshot: () => ({}), history: () => [], events: () => [], equipment: () => [] });
O.configure({ schema: P, rag: R, tools: T, projectRules: P.PROJECT_RULES, systemPrompt: PM.SYSTEM_PROMPT, promptVersion: PM.VERSION });

const SNAP = {
  athleteId: 'ath-1', version: 'snap-v1', requestWeeks: 4, startDate: '2026-12-01',
  availability: { dates: ['2026-12-01', '2026-12-03', '2026-12-05'], maxMinutes: 60 },
  facts: [], derivedFeatures: {}, assumptions: [], restrictions: { bannedExerciseIds: [] },
  skills: {}, equipment: { available: ['barbell', 'rack', 'dumbbell'] }, informationGaps: []
};
const job = { id: 'job-e2e', state: 'queued', snapshot: SNAP, history: [], events: [], prompt: '4周篮球体能计划', auditContext: {} };
const store = (() => { const mem = {}; return { create(){}, update(){}, saveArtifact(id, o){ mem[id] = o; }, getArtifact(id){ return mem[id]; } }; })();

function validPlan(withError) {
  const block = {
    id: 'b1', type: 'strength', exerciseId: 'squat', purpose: 'strength', order: 1,
    prescription: { sets: 5, reps: 5, intensity: '80%', loadValue: 100, loadUnit: 'kg_total', rest: '5-6 分钟', quality: 'RPE8' },
    rationale: '主项', stopRules: [], alternatives: [], evidenceIds: ['E01']
  };
  if (withError) block.exerciseId = 'ghost_exercise';
  return {
    assessment: { goals: ['加速'], priorities: ['下肢功率'], evidence: ['E01'], assumptions: [], informationGaps: [], coachConfirmations: [] },
    periodization: { cycleGoal: '储备', phaseFocus: [], weeklyBudget: {}, retestAndDeload: {}, phaseTransitions: [] },
    days: [{ date: '2026-12-01', type: 'gym', availableMinutes: 60, objective: '力量', estimatedMinutes: 55, durationRange: '50-60', blocks: [block], weeklyLoad: {} }],
    progression: { allowIncrease: 'RPE8', hold: 'RPE9', decrease: 'RPE10', scope: '同动作', ceiling: '上限', reviewCondition: '连续两次' },
    review: { errors: [], warnings: [], provenance: {}, decisions: [], approval: 'needs_review' },
    provenance: { inputs: {}, exerciseLibraryVersion: 'v3', evidenceVersion: 'refs', promptVersion: PM.VERSION, model: { id: 'mock' }, validatorVersion: P.VERSION, cost: {}, generatedAt: 'fixed' }
  };
}

test('端到端：三阶段 + 工具循环 + 修复通过', async () => {
  let phase = 0;
  const stages = [];
  // mock LLM：阶段一返回蓝图；阶段二先发起工具调用再返回计划；阶段三返回修复计划
  const llmChat = async (opts) => {
    const sys = opts.messages[0].content;
    if (sys.includes('阶段一')) {
      phase = 1;
      return { content: JSON.stringify({ assessment: { goals: ['加速'], priorities: ['下肢力量'], evidence: ['E01'], assumptions: [], informationGaps: [], coachConfirmations: [] }, periodization: { cycleGoal: '储备', phaseFocus: [], weeklyBudget: {}, retestAndDeload: {}, phaseTransitions: [] }, review: { approval: 'draft' } }), toolCalls: [], usage: { total_tokens: 100 } };
    }
    if (sys.includes('阶段二')) {
      phase = 2;
      // 第一次：发起工具调用；第二次：返回计划
      const hasToolResult = opts.messages.some(m => m.role === 'tool');
      if (!hasToolResult) {
        return {
          content: '',
          toolCalls: [{ id: 'tc1', name: 'listEligibleExercises', args: { purpose: '力量' } }],
          assistantMessage: { role: 'assistant', content: null, tool_calls: [{ id: 'tc1', type: 'function', function: { name: 'listEligibleExercises', arguments: '{"purpose":"力量"}' } }] },
          usage: { total_tokens: 50 }
        };
      }
      return { content: JSON.stringify(validPlan(false)), toolCalls: [], usage: { total_tokens: 200 } };
    }
    if (sys.includes('阶段三')) {
      phase = 3;
      return { content: JSON.stringify(validPlan(false)), toolCalls: [], usage: { total_tokens: 80 } };
    }
    throw new Error('未知阶段');
  };
  const r = await O.run(job, { store, llmChat, model: { id: 'mock' },
    onStage: (s, status) => stages.push(s + ':' + status),
    onToolRound: (round, trace) => stages.push('tool:' + round) });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.state, 'awaiting_review');
  assert.equal(r.audit.passed, true);
  assert.ok(r.toolCallLog.some(c => c.name === 'listEligibleExercises'), '应记录工具调用');
  assert.ok(stages.some(s => s === 'blueprint:done'));
  assert.ok(stages.some(s => s === 'full:done'));
  assert.ok(r.usage.total_tokens > 0);
  assert.ok(r.plan.provenance.promptVersion === PM.VERSION);
});

test('端到端：阶段二含硬错误 → 定向修复一轮后通过', async () => {
  let fullCalls = 0, repairCalls = 0;
  const llmChat = async (opts) => {
    const sys = opts.messages[0].content;
    if (sys.includes('阶段一')) return { content: JSON.stringify({ assessment: { goals: [], priorities: [], evidence: [], assumptions: [], informationGaps: [], coachConfirmations: [] }, periodization: { cycleGoal: '', phaseFocus: [], weeklyBudget: {}, retestAndDeload: {}, phaseTransitions: [] }, review: { approval: 'draft' } }), toolCalls: [] };
    if (sys.includes('阶段二')) { fullCalls++; return { content: JSON.stringify(validPlan(true)), toolCalls: [] }; }
    if (sys.includes('阶段三')) { repairCalls++; return { content: JSON.stringify(validPlan(false)), toolCalls: [] }; }
    throw new Error('未知阶段');
  };
  const r = await O.run(Object.assign({}, job, { id: 'job-fix' }), { store, llmChat, model: { id: 'mock' } });
  assert.equal(r.ok, true);
  assert.equal(r.repairRounds, 1);
  assert.equal(r.audit.passed, true);
  assert.equal(fullCalls, 1);
  assert.equal(repairCalls, 1);
});

test('端到端：两轮修复仍不合格 → 待审草稿，不发布', async () => {
  const llmChat = async (opts) => {
    const sys = opts.messages[0].content;
    if (sys.includes('阶段一')) return { content: JSON.stringify({ assessment: { goals: [], priorities: [], evidence: [], assumptions: [], informationGaps: [], coachConfirmations: [] }, periodization: { cycleGoal: '', phaseFocus: [], weeklyBudget: {}, retestAndDeload: {}, phaseTransitions: [] }, review: { approval: 'draft' } }), toolCalls: [] };
    if (sys.includes('阶段二') || sys.includes('阶段三')) return { content: JSON.stringify(validPlan(true)), toolCalls: [] };
    throw new Error('未知阶段');
  };
  const r = await O.run(Object.assign({}, job, { id: 'job-unresolved' }), { store, llmChat, model: { id: 'mock' } });
  assert.equal(r.ok, true);
  assert.equal(r.repairRounds, 2);
  assert.equal(r.state, 'needs_review');
  assert.equal(r.audit.passed, false);
  assert.ok(r.message.includes('不会发布'));
});

/* ---------- llmChat 工具分片归并（用 vm 加载浏览器模块） ---------- */
test('云端桥接：流式 tool_calls 分片按 index 正确归并', () => {
  const fs = require('node:fs');
  const vm = require('node:vm');
  const code = fs.readFileSync(path.join(__dirname, '..', 'planner', 'planner-cloud.js'), 'utf-8');
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  const C = sandbox.window.PlannerCloud;
  assert.ok(C, 'PlannerCloud 应挂载到 window');
  const calls = new Map();
  C.accumulateToolCall(calls, [{ index: 0, id: 'call_1', function: { name: 'getAthlete', arguments: '{"ver' } }]);
  C.accumulateToolCall(calls, [{ index: 0, function: { arguments: 'sion":"v1"}' } }]);
  C.accumulateToolCall(calls, [{ index: 1, id: 'call_2', function: { name: 'searchEvidence', arguments: '{"q":"力量"}' } }]);
  const parsed = C.parseToolCalls(calls);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].name, 'getAthlete');
  assert.equal(JSON.stringify(parsed[0].args), '{"version":"v1"}');
  assert.equal(parsed[1].name, 'searchEvidence');
  assert.equal(JSON.stringify(parsed[1].args), '{"q":"力量"}');
});

test('云端桥接：非法 JSON 参数标记 parseError 而非抛错', () => {
  const fs = require('node:fs');
  const vm = require('node:vm');
  const code = fs.readFileSync(path.join(__dirname, '..', 'planner', 'planner-cloud.js'), 'utf-8');
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  const calls = new Map();
  sandbox.window.PlannerCloud.accumulateToolCall(calls, [{ index: 0, id: 'c', function: { name: 'x', arguments: '{bad' } }]);
  const p = sandbox.window.PlannerCloud.parseToolCalls(calls)[0];
  assert.equal(p.args._parseError, true);
  assert.equal(p.args.raw, '{bad');
});
