/* AI 规划 Agent 自检：校验器 / RAG / 状态机 / 幂等 / 稳定性 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const P = require(path.join(__dirname, '..', 'planner', 'planner-schema.js'));
const R = require(path.join(__dirname, '..', 'planner', 'planner-rag.js'));
const T = require(path.join(__dirname, '..', 'planner', 'planner-tools.js'));
const O = require(path.join(__dirname, '..', 'planner', 'planner-orchestrator.js'));
const PM = require(path.join(__dirname, '..', 'planner', 'planner-prompt.js'));

/* 依赖数据 */
const EX = [
  { id: 'clean', name: '高翻', equipment: ['barbell'], tags: [] },
  { id: 'split_jerk', name: '分腿挺举', equipment: ['barbell'], tags: [] },
  { id: 'mid_thigh_pull', name: '中腿拉', equipment: ['barbell'], tags: [] },
  { id: 'push_press', name: '颈后急推', equipment: ['barbell'], tags: [] },
  { id: 'hang_snatch', name: '高抓', equipment: ['barbell'], tags: [] },
  { id: 'squat', name: '深蹲', equipment: ['barbell', 'rack'], tags: [] },
  { id: 'rope_jump', name: '跳绳', equipment: ['none'], tags: ['无器械核心'] },
  { id: 'db_bench', name: '哑铃卧推', equipment: ['dumbbell'], tags: [] }
];
const REFS = [
  { t: 'E01 · ACSM Position Stand · DOI 10.1249/MSS.0000000000003897', k: '力量、功率与增肌处方不同。 适用边界：面向健康成人，不是精英篮球周期模板。' },
  { t: 'E07 · Cluster vs traditional meta-analysis · DOI 10.1186/s40798-026-01106-w', k: '群聚可维持动作速度。 适用边界：未验证本项目 1×15。' }
];
const EQUIP = ['barbell', 'rack', 'dumbbell', 'none'];

P.configure({
  exerciseById: id => EX.find(e => e.id === id) || null,
  evidenceById: id => R.byId(id),
  equipmentIds: () => EQUIP
});
R.configure({
  references: () => REFS,
  exercises: () => EX,
  cases: () => []
});
T.configure({
  schema: P, rag: R,
  exercises: () => EX,
  findExercise: id => EX.find(e => e.id === id) || null,
  unit: id => (id === 'db_bench' ? 'kg_per_hand' : 'kg_total'),
  snapshot: () => ({}), history: () => [], events: () => [], equipment: () => EQUIP
});
O.configure({
  schema: P, rag: R, tools: T,
  projectRules: P.PROJECT_RULES,
  systemPrompt: PM.SYSTEM_PROMPT,
  promptVersion: PM.VERSION
});

function basePlan() {
  return {
    assessment: { goals: ['提升加速'], priorities: ['下肢功率'], evidence: ['E01'], assumptions: [], informationGaps: [], coachConfirmations: [] },
    periodization: { cycleGoal: '冬训储备', phaseFocus: [], weeklyBudget: {}, retestAndDeload: {}, phaseTransitions: [] },
    days: [{
      date: '2026-12-01', type: 'gym', availableMinutes: 60, objective: '下肢力量',
      estimatedMinutes: 55, durationRange: '50–60 分钟',
      blocks: [{
        id: 'b1', type: 'strength', exerciseId: 'squat', purpose: 'strength', order: 1,
        prescription: { sets: 5, reps: 5, intensity: '80%', loadValue: 100, loadUnit: 'kg_total', rest: '5–6 分钟', quality: 'RPE8' },
        rationale: '主项力量', stopRules: [], alternatives: [], evidenceIds: ['E01']
      }],
      weeklyLoad: {}
    }],
    progression: { allowIncrease: 'RPE≤8 完成', hold: 'RPE9', decrease: 'RPE10', scope: '同动作同幅度', ceiling: '普列平上限', reviewCondition: '连续两次' },
    review: { errors: [], warnings: [], provenance: {}, decisions: [], approval: 'needs_review' },
    provenance: {
      inputs: {}, exerciseLibraryVersion: 'v3', evidenceVersion: 'refs', promptVersion: PM.VERSION,
      model: { id: 'test' }, validatorVersion: P.VERSION, cost: {}, generatedAt: new Date().toISOString()
    }
  };
}
const SNAP = {
  athleteId: 'a1', version: 'v1', requestWeeks: 12,
  availability: { dates: ['2026-12-01', '2026-12-03'], maxMinutes: 60 },
  restrictions: { bannedExerciseIds: [] }
};

test('校验器：合格计划通过', () => {
  const r = P.auditPlan(basePlan(), SNAP, {});
  assert.equal(r.passed, true, JSON.stringify(r.errors));
});

test('一票否决：不存在动作 ID', () => {
  const p = basePlan(); p.days[0].blocks[0].exerciseId = 'no_such_ex';
  const r = P.auditPlan(p, SNAP, {});
  assert.ok(r.errors.some(e => e.code === 'EXERCISE_ID_UNKNOWN'));
  assert.ok(r.errors.some(e => e.path.includes('exerciseId')));
});

test('一票否决：非白名单双模式', () => {
  const p = basePlan(); p.days[0].blocks[0].prescription.mode = 'cluster';
  const r = P.auditPlan(p, SNAP, {});
  assert.ok(r.errors.some(e => e.code === 'DUAL_MODE_NOT_ALLOWED'));
});

test('一票否决：分腿挺举群聚', () => {
  const p = basePlan();
  p.days[0].blocks[0].exerciseId = 'split_jerk';
  p.days[0].blocks[0].prescription.mode = 'cluster';
  const r = P.auditPlan(p, SNAP, {});
  assert.ok(r.errors.some(e => e.code === 'SPLIT_JERK_CLUSTER'));
});

test('一票否决：1×15 无单次间歇', () => {
  const p = basePlan();
  p.days[0].blocks[0].exerciseId = 'clean';
  p.days[0].blocks[0].prescription.mode = 'cluster';
  p.days[0].blocks[0].prescription.reps = 15;
  const r = P.auditPlan(p, SNAP, {});
  assert.ok(r.errors.some(e => e.code === 'CLUSTER_15_CONTINUOUS'));
});

test('一票否决：伪造 sourceId', () => {
  const p = basePlan(); p.days[0].blocks[0].evidenceIds = ['E999'];
  const r = P.auditPlan(p, SNAP, {});
  assert.ok(r.errors.some(e => e.code === 'SOURCE_ID_FABRICATED'));
});

test('一票否决：超课长 / 禁用动作 / 日期不可用', () => {
  const p = basePlan();
  p.days[0].estimatedMinutes = 98;
  p.days[0].blocks[0].exerciseId = 'squat';
  SNAP.restrictions.bannedExerciseIds = ['squat'];
  const r1 = P.auditPlan(p, SNAP, {});
  assert.ok(r1.errors.some(e => e.code === 'SESSION_OVERRUN'));
  assert.ok(r1.errors.some(e => e.code === 'EXERCISE_BANNED'));
  SNAP.restrictions.bannedExerciseIds = [];
  const p2 = basePlan(); p2.days[0].date = '2026-12-02';
  const r2 = P.auditPlan(p2, SNAP, {});
  assert.ok(r2.errors.some(e => e.code === 'DATE_UNAVAILABLE'));
});

test('一票否决：每周两次独立体能', () => {
  const p = basePlan();
  p.days[0].type = 'field';
  p.days[0].blocks = [];
  p.days.push(Object.assign({}, p.days[0], { date: '2026-12-03', blocks: [] }));
  SNAP.availability.dates.push('2026-12-03');
  const r = P.auditPlan(p, SNAP, {});
  assert.ok(r.errors.some(e => e.code === 'COND_TWICE_WEEK'));
});

test('一票否决：Met 无说明遗漏', () => {
  const p = basePlan();
  const r = P.auditPlan(p, SNAP, { requiredMetCount: 1, actualMetCount: 0 });
  assert.ok(r.errors.some(e => e.code === 'MET_OMITTED'));
});

test('需复核：顺序差异 / 课长区间 / 周剂量突变', () => {
  const p = basePlan();
  p.days[0].blocks[0].purpose = 'strength';
  p.days[0].blocks.push({ id: 'b2', type: 'speed', exerciseId: 'db_bench', purpose: 'speed', order: 2,
    prescription: { sets: 3, reps: 5, loadUnit: 'kg_per_hand', loadValue: 20 }, evidenceIds: [], rationale: '', stopRules: [], alternatives: [] });
  delete p.days[0].durationRange;
  const r = P.auditPlan(p, SNAP, { weeklyDoses: [100, 170] });
  assert.ok(r.warnings.some(w => w.code === 'ORDER_DIFFERS'));
  assert.ok(r.warnings.some(w => w.code === 'DURATION_RANGE'));
  assert.ok(r.warnings.some(w => w.code === 'WEEK_DOSE_JUMP'));
  assert.equal(r.passed, true);
});

test('RAG：来源卡字段完整、检索返回反对证据、拒绝伪造 ID', () => {
  const cards = R.allCards();
  assert.ok(cards.every(c => c.sourceId && c.claim !== undefined && c.limitations !== undefined && c.passageLocator !== undefined));
  assert.ok(R.byId('E01'));
  assert.equal(R.byId('FAKE'), null);
  const s = R.search('群聚 维持动作速度', { limit: 5 });
  assert.ok(s.matches.length > 0);
  assert.ok(Array.isArray(s.counterEvidence));
  const p = R.passage('E01');
  assert.equal(p.found, true);
  assert.equal(R.passage('FAKE').found, false);
  // 四类分离
  assert.ok(cards.some(c => c.category === 'research_evidence'));
  assert.ok(cards.some(c => c.category === 'public_practice'));
  assert.ok(cards.some(c => c.category === 'exercise_knowledge'));
});

test('系统提示词：原样包含指令第二部分关键段落', () => {
  assert.ok(PM.SYSTEM_PROMPT.includes('你是一名服务于专项运动队的体能训练规划助手'));
  assert.ok(PM.SYSTEM_PROMPT.includes('不得先定方案再找论文背书'));
  assert.ok(PM.SYSTEM_PROMPT.includes('最多两轮'));
  assert.ok(PM.SYSTEM_PROMPT.includes('只返回符合约定 schema 的 JSON'));
});

test('状态机：合法与非法转移', () => {
  assert.equal(O.nextState('queued', 'start').state, 'running');
  assert.equal(O.nextState('running', 'review').state, 'awaiting_review');
  assert.equal(O.nextState('awaiting_review', 'approve').state, 'completed');
  assert.equal(O.nextState('completed', 'archive').state, 'archived');
  assert.equal(O.nextState('failed', 'retry').state, 'queued');
  assert.equal(O.nextState('queued', 'approve').ok, false);
});

test('幂等键与版本检查', () => {
  const k1 = O.makeIdempotencyKey({ athleteId: 'a', version: 'v1', startDate: '2026-12-01', requestWeeks: 12, configHash: 'h' });
  const k2 = O.makeIdempotencyKey({ athleteId: 'a', version: 'v1', startDate: '2026-12-01', requestWeeks: 12, configHash: 'h' });
  assert.equal(k1, k2);
  assert.equal(O.versionCheck({ version: 'v2' }, { inputVersion: 'v1' }).ok, false);
  assert.equal(O.versionCheck({ version: 'v1' }, { inputVersion: 'v1' }).ok, true);
});

test('工具：calculateLoads 缺失基准返回校准任务而非虚构重量', () => {
  const ctx = T.createContext({ snapshot: SNAP, history: [], equipment: EQUIP });
  const r = JSON.parse(T.execute('calculateLoads', { exerciseId: 'squat', sets: 5, reps: 5, pct: 0.8 }, ctx).content);
  assert.equal(r.calibrationNeeded, true);
  assert.equal(r.calculated, null);
  assert.ok(r.message.includes('留空'));
});

test('工具：工具调用预算上限', () => {
  const ctx = T.createContext({ snapshot: SNAP, history: [], equipment: EQUIP, maxToolCalls: 1 });
  T.execute('getAthleteSnapshot', {}, ctx);
  const r = JSON.parse(T.execute('getTrainingHistory', { windowDays: 90 }, ctx).content);
  assert.equal(r.error, 'tool_call_budget_exceeded');
});

test('编排器：失败返回明确状态，不回退规则引擎', async () => {
  const job = { id: 'j1', state: 'queued', snapshot: SNAP, history: [], events: [], prompt: '生成计划' };
  const store = { create() {}, update() {}, saveArtifact() {}, getArtifact() { return null; } };
  const fakeLLM = async () => { throw new Error('模型不可用'); };
  const r = await O.run(job, { store, llmChat: fakeLLM, model: { id: 'test' } });
  assert.equal(r.ok, false);
  assert.equal(r.state, 'failed');
  assert.ok(r.recoverable === true);
});

test('编排器：版本过期拒绝覆盖', async () => {
  const job = { id: 'j2', state: 'queued', inputVersion: 'v0', snapshot: SNAP, history: [] };
  const r = await O.run(job, { store: { create(){}, update(){}, saveArtifact(){}, getArtifact(){return null;} }, llmChat: async()=>({}) });
  assert.equal(r.code, 'INPUT_VERSION_STALE');
});

/* ---------- 稳定性自检：同一快照连跑 5 次确定性校验 ---------- */
test('稳定性：同一快照 5 次校验结果一致、无硬错误', () => {
  const signatures = [];
  for (let i = 0; i < 5; i++) {
    const plan = basePlan();
    plan.provenance.generatedAt = 'fixed';
    const r = P.auditPlan(plan, SNAP, {});
    assert.equal(r.passed, true);
    // 动作全部来自允许库
    plan.days.forEach(d => d.blocks.forEach(b => assert.ok(EX.find(e => e.id === b.exerciseId), b.exerciseId)));
    // 单位不混：同一行只有一个 loadUnit
    plan.days.forEach(d => d.blocks.forEach(b => {
      assert.equal(typeof b.prescription.loadUnit, 'string');
      assert.ok(['kg_total', 'kg_per_hand', 'per_machine', 'bodyweight_plus', 'kg_external'].includes(b.prescription.loadUnit));
    }));
    signatures.push(JSON.stringify({ errors: r.errors, warnings: r.warnings.map(w => w.code) }));
  }
  assert.equal(new Set(signatures).size, 1, '5 次校验签名应一致');
});
