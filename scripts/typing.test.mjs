import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const load = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const { TrainingEngine: engine, EQUIPMENTS: equipment, AthleteTyping: typing } = vm.runInNewContext(
  load('data.js') + '\n' + load('typing.js') + '\n' + load('training.js') + '\n({TrainingEngine, EQUIPMENTS, AthleteTyping})',
);
const base = { gender: 'male', age: 21, years: 5, skills: 'advanced', readiness: 'normal', specialty: '篮球', position: '前锋', testDate: '2026-11-20' };
// 9 项体测：身高、体重、深蹲、卧推、硬拉、高翻、CMJ、30m、负重引体
const team = [
  { ...base, id: 'a', name: 'A', height: 195, weight: 88, squat: 120, bench: 100, deadlift: 130, clean: 90, vj: 68, sprint30: 4.30, pullupLoad: 10, pullupLoadReps: 3 },
  { ...base, id: 'b', name: 'B', height: 185, weight: 95, squat: 200, bench: 140, deadlift: 260, clean: 100, vj: 48, sprint30: 4.45, pullupLoad: 20, pullupLoadReps: 3 },
  { ...base, id: 'c', name: 'C', height: 190, weight: 85, squat: 160, bench: 100, deadlift: 200, clean: 105, vj: 58, sprint30: 4.15, pullupLoad: 30, pullupLoadReps: 3 },
  { ...base, id: 'd', name: 'D', height: 180, weight: 80, squat: 150, bench: 90, deadlift: 180, clean: 95, vj: 55, sprint30: 4.20, pullupLoad: 25, pullupLoadReps: 3 },
];

test('five-dimension typing computes the manual\'s ratios and labels every dimension with complete data', () => {
  const t = typing.classify(team[1], team);
  assert.equal(t.complete, 5);
  assert.equal(t.metrics.SQrel, 2.11);
  assert.equal(t.metrics.CSR, .5);
  assert.equal(t.metrics.HK, 1.3);
  assert.equal(t.metrics.Ppeak, Math.round(51.9 * 48 + 48.9 * 95 - 2007));
  assert.equal(t.dims[0].code, '02'); // 重甲慢速力量型：SQrel≥2.0、CSR≤0.55、Z(SQ)−Z(爆发)≥0.75
  assert.equal(t.dims[0].exact, true);
  assert.equal(t.dims[4].code, '20'); // 140 / (95+20)(1.1)=1.11 ≥1.08 前侧推力过载
  assert.ok(t.adjust.deficits.includes('pull'));
  assert.equal(t.zSource, '队内4人');
  const elastic = typing.classify(team[0], team);
  assert.equal(elastic.dims[0].code, '01'); // 弹性力量赤字型
  assert.equal(elastic.dims[1].code, '07'); // 硬蹲比 1.08 ≤ 1.10
  assert.ok(elastic.adjust.deficits.indexOf('squat') >= 0 && elastic.adjust.deficits.includes('posterior'));
});

test('missing inputs are reported instead of guessed', () => {
  const t = typing.classify({ ...base, weight: 80, squat: 150 }, []);
  assert.ok(t.complete < 5);
  assert.ok(t.dims.every((d) => d.code === null));
  assert.ok(typing.inputStatus({ ...base, weight: 80 }).missing.includes('身高 cm'));
  assert.equal(typing.inputStatus(team[0]).filled, 9);
});

test('typing & biomechanics synthesize genuinely distinct individualized resistance plans per athlete', () => {
  const config = { startDate: '2026-11-30', phaseWeeks: { gpp: 4, power: 4, speed: 4, conversion: 2 }, sessionDays: 5,
    equip: Array.from(equipment, (e) => e.id), available: engine.CURATED, deload: { mode: 'none' } };
  const planElastic = engine.generate(team[0], config, { team }); // 01 弹性力量赤字 + 07 前链主导
  const planHeavy = engine.generate(team[1], config, { team });   // 02 重甲慢速力量 + 20 前侧推力过载
  const planBalanced = engine.generate(team[2], config, { team }); // 均衡对照
  const plain = engine.generate({ ...team[1], vj: null }, config, { team: [] });

  assert.equal(planHeavy.typing.dims[0].code, '02');
  assert.equal(planHeavy.blueprint.fvMode, 'velocity_deficit');
  assert.equal(planHeavy.blueprint.splitMode, 'pull_rebalance');
  assert.ok(planHeavy.days.some((d) => d.sessionType === 'pullHorizontal'));
  assert.ok(planHeavy.profile.deficits.includes('pull'));
  const heavyGppLower = planHeavy.days.find((d) => d.phaseKey === 'gpp' && d.sessionType === 'lower');
  assert.ok(heavyGppLower.rows.some((r) => r.liftId === 'box_squat' && r.dose === '6×3'));
  assert.ok(heavyGppLower.rows.some((r) => r.group.startsWith('分型配套 · 02') && r.liftId === 'barbell_squat_jump'));

  assert.equal(planElastic.typing.dims[0].code, '01');
  assert.equal(planElastic.blueprint.fvMode, 'force_deficit');
  const elasticGppLower = planElastic.days.find((d) => d.phaseKey === 'gpp' && d.sessionType === 'lower');
  assert.ok(elasticGppLower.rows.some((r) => r.liftId === 'pause_squat' && r.dose === '5×6'));
  assert.ok(elasticGppLower.rows.some((r) => r.liftId === 'deadlift' && r.dose === '4×5')); // 07 前链主导 → 后链并列主项

  // Verify the three athletes do NOT share identical resistance prescriptions
  const sig = (p) => p.days.filter((d) => d.week === 1).map((d) => d.sessionType + ':' + d.rows.filter((r) => r.liftId).map((r) => r.liftId + '@' + r.dose).join(',')).join('|');
  assert.notEqual(sig(planElastic), sig(planHeavy));
  assert.notEqual(sig(planElastic), sig(planBalanced));
  assert.notEqual(sig(planHeavy), sig(planBalanced));

  assert.ok(planHeavy.warnings.every((w) => !/五维分型数据不全/.test(w)));
  assert.ok(plain.warnings.some((w) => /五维分型数据不全/.test(w)));
});
