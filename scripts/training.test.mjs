import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const load = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const { TrainingEngine: engine, EXERCISES: exercises, EQUIPMENTS: equipment, AthleteTyping: typing } = vm.runInNewContext(
  load('data.js') + '\n' + load('typing.js') + '\n' + load('training.js') + '\n({TrainingEngine, EXERCISES, EQUIPMENTS, AthleteTyping})',
);
const defaultAthlete = {
  id: 'fixture', specialty: '篮球', position: '后卫', years: 5, skills: 'advanced', readiness: 'normal',
  squat: 200, clean: 100, bench: 100, boxSquat: 160, midThighPull: 120, pushpress: 80, testDate: '2026-11-20',
};
const full = { gpp: 4, power: 4, speed: 5, conversion: 2 };
const make = (overrides = {}, config = {}) => {
  const s = { ...defaultAthlete, ...overrides };
  const p = engine.generate(s, {
    startDate: '2026-11-30', phaseWeeks: full, sessionDays: 5,
    equip: Array.from(equipment, (e) => e.id), available: engine.CURATED,
    deload: { mode: 'none' }, ...config,
  });
  return [s, Object.assign(p, { id: 'fixture-plan' })];
};
const days = (p, phase, type = 'lower') => p.days.filter((d) => d.phaseKey === phase && d.sessionType === type);
const row = (day, id) => day.rows.find((r) => r.exerciseId === id);
const locate = (p, day, id) => [p.days.indexOf(day), day.rows.indexOf(row(day, id))];
const copy = (obj) => JSON.parse(JSON.stringify(obj));
const completed = (r, extras = {}) => ({
  weight: r.weight, sets: r.struct.type === 'cluster' ? 15 : r.struct.sets, reps: r.struct.reps, rpe: 7, quality: true, ...extras,
});
const reserve = ['jump_rope', 'pogo_jump', 'bounds', 'drop_jump'];

test('all curated ids are real; 12-week workbook calendar splits five distinct sessions', () => {
  assert.ok(engine.CURATED.every((id) => exercises.some((e) => e.id === id)));
  const [, p] = make({}, { reference: true, phaseWeeks: { gpp: 12 }, deload: { mode: 'phase', drop: 50 } });
  assert.equal(p.days.length, 60);
  assert.equal(p.calendar.length, 12);
  assert.deepEqual(copy(p.days.slice(0, 5).map((d) => [d.weekday, d.sessionType])), [
    ['周一','elastic'], ['周二','pushPower'], ['周四','pull'], ['周五','pushStrength'], ['周六','lower'],
  ]);
  assert.match(p.calendar[0].days[4].label, /篮球专项/);
  assert.equal(p.calendar[0].days[6].label, '完全休息');
  assert.match(days(p, 'gpp', 'pushStrength')[0].title, /上肢绝对力量推/);
  assert.match(days(p, 'gpp', 'pushPower')[1].title, /上肢爆发推/);
  const lower = days(p, 'gpp');
  assert.equal(lower[5].drop, .20);
  assert.equal(lower[11].drop, .50);
  assert.equal(row(lower[6], 'back_squat').dose, '5×3');
  assert.equal(row(lower[6], 'back_squat').plannedPct, 80);
  assert.equal(row(lower[8], 'back_squat').plannedPct, 85);
  assert.equal(row(lower[9], 'back_squat').dose, '3×3');
  assert.ok(p.days.every((d) => d.phaseKey === 'gpp'));
});

test('reserve anchor dose, ordering, four basic jumps only, rotated by week', () => {
  const [, p] = make();
  const d = days(p, 'gpp')[0];
  assert.equal(d.rows[0].kind, 'decel');
  assert.deepEqual(copy(d.rows.slice(3, 8).map((r) => [r.liftId, r.dose])), [
    ['power_clean', '3×3'], ['back_squat','5×10'], ['front_squat','5×5'],
    ['bulgarian_split_squat','4×8/侧'], ['rdl','4×8'],
  ]);
  for (const id of ['front_squat', 'bulgarian_split_squat', 'rdl']) assert.match(row(d, id).intensity, /首组留1–2次/);
  for (const type of ['lower', 'elastic']) {
    const signatures = days(p, 'gpp', type).map((d) => {
      const jumps = d.rows.filter((r) => r.kind === 'plyometric');
      assert.equal(jumps.length, 2);
      assert.ok(jumps.every((r) => reserve.includes(r.exerciseId) && r.dose.startsWith('4×')));
      return jumps.map((r) => r.exerciseId).join(',');
    });
    assert.ok(new Set(signatures).size >= 3);
  }
});

test('max power/loading and speed-strength recipes use exercise-specific tests', () => {
  const [, p] = make({ squatVariant: 'box' });
  const [a,b,c,d] = days(p, 'power');
  assert.deepEqual([a,b,c,d].map((x) => row(x,'box_squat').plannedPct), [77.5,80,85,87.5]);
  assert.equal(row(a, 'box_squat').weight, 125);
  assert.equal(row(c, 'box_squat').dose, '3×3');
  assert.equal(row(a, 'rack_quarter_squat').dose, '5×5');
  assert.equal(row(a, 'weighted_step_up').dose, '4×4/侧');
  assert.equal(row(b, 'bulgarian_split_squat').dose, '4×4/侧');
  assert.equal(row(a, 'power_clean').plannedPct, 75);
  const speed = days(p, 'speed');
  const v = new Set();
  for (const day of speed) {
    assert.equal(day.rows.filter((r) => r.kind === 'plyometric').length, 3);
    const deriv = day.rows[4];
    assert.equal(deriv.dose, '3×5');
    assert.notEqual(deriv.liftId, 'power_clean');
    v.add(deriv.liftId);
    assert.equal(day.rows[5].liftId, 'power_clean');
    assert.equal(row(day, 'quarter_squat').dose, '4×8');
    assert.equal(row(day, 'box_squat').dose, '5×5');
    assert.equal(row(day, 'bulgarian_split_squat').dose, '4×8/侧');
    assert.equal(row(day, 'rdl').dose, '4×8');
  }
  assert.ok(v.size >= 4);
  const [, noTest] = make({ squatVariant: 'box', boxSquat: null });
  assert.equal(row(days(noTest,'power')[0],'box_squat').weight, 132.5);
  assert.equal(row(days(noTest,'power')[0],'box_squat').loadEstimate.anchorId, 'back_squat');
});

test('squat +2.5 percentage points is conditional and rounds off same lift 1RM', () => {
  const [s, p] = make();
  const [a,b,c] = days(p, 'gpp');
  const q = row(a, 'back_squat');
  assert.equal(q.weight, 125);
  assert.equal(row(b, 'back_squat').plannedPct, 65);
  assert.equal(row(b, 'back_squat').weight, 130);
  assert.equal(row(c, 'back_squat').plannedWeight, 135);
  const h = engine.feedback(s,p,...locate(p,a,'back_squat'),completed(q));
  assert.equal(h.nextPct, 65);
  assert.equal(h.nextWeight, 130);
  assert.equal(row(b, 'back_squat').weight, 130);
  assert.equal(row(c, 'back_squat').weight, 130);
  assert.equal(row(c, 'back_squat').plannedPct, 67.5);
  const low = engine.feedback(s,p,...locate(p,b,'back_squat'),completed(row(b,'back_squat'),{ reps: 8 }));
  assert.ok(low.nextWeight < 130);
  assert.equal(s.squat, 200);
  assert.equal(q.weight, 125);
});

test('group eligibility and preview sequencing are scoped to same lift and plan', () => {
  const [s,p] = make({ olyPref: { power_clean: 'cluster15' } });
  const [a,b,c,d] = days(p,'gpp');
  d.status = 'locked';
  assert.equal(row(a,'power_clean').struct.type, 'traditional');
  const original = copy(row(d,'power_clean'));
  assert.ok(engine.chooseMode(s,p,...locate(p,a,'power_clean'),'cluster15') > 1);
  assert.equal(row(a,'power_clean').dose, '1×15（15个单次）');
  assert.equal(row(a,'power_clean').plannedPct, 80);
  assert.equal(row(b,'power_clean').plannedPct, 82.5);
  assert.equal(row(b,'power_clean').modeSource, 'preview');
  assert.equal(row(days(p,'power')[0],'power_clean').plannedPct, 80);
  assert.equal(row(days(p,'speed')[0],'power_clean').plannedPct, 75);
  assert.equal(row(days(p,'conversion')[0],'power_clean').plannedPct, 75);
  assert.deepEqual(copy(row(d,'power_clean')), original);
  assert.equal(row(days(p,'gpp','pushPower')[1],'push_press_behind_neck').struct.type, 'traditional');
  const snatch = days(p,'speed')[0];
  assert.equal(engine.chooseMode(s,p,...locate(p,snatch,'power_snatch'),'cluster15'), 0);
  assert.throws(() => engine.feedback(s,p,...locate(p,b,'power_clean'),completed(row(b,'power_clean'),{ weight:80 })), /确认组次/);
  const first = engine.feedback(s,p,...locate(p,a,'power_clean'),completed(row(a,'power_clean')));
  assert.equal(first.nextWeight, 82.5);
  assert.equal(row(b,'power_clean').weight, 82.5);
  assert.ok(engine.startSession(s,p,p.days.indexOf(b)));
  assert.equal(row(b,'power_clean').struct.type, 'traditional');
  assert.equal(row(c,'power_clean').struct.type, 'cluster');
  assert.ok(engine.chooseMode(s,p,...locate(p,c,'power_clean'),'trad5'));
  assert.equal(row(c,'power_clean').dose, '3×5');
  assert.equal(row(days(p,'power')[0],'power_clean').struct.type, 'traditional');
  assert.equal(s.olyPref.power_clean, 'cluster15'); // historical preferences are not rewritten
  assert.equal(row(engine.generate(s, { ...p.config, startDate: '2027-01-04', phaseWeeks: full, sessionDays: 5, equip: equipment.map(e=>e.id), available: engine.CURATED }).days.find(d=>d.sessionType==='lower'),'power_clean').struct.type, 'traditional');
});

test('power requires measured loss ≤5% to progress, not just operator quality flag', () => {
  for (const [powerResult, expected] of [[{},75],[{bestPower: 1000,outputPower: 950},77.5],[{bestPower:1000,outputPower:949},72.5]]) {
    const [s,p] = make();
    const d = days(p,'speed')[0];
    engine.chooseMode(s,p,...locate(p,d,'power_clean'),'cluster15');
    const clean = row(d,'power_clean');
    const h = engine.feedback(s,p,...locate(p,d,'power_clean'),completed(clean,powerResult));
    assert.equal(h.nextWeight, expected);
  }
  const [s,p] = make({ olyFocus:'pull', hangClean:100 });
  const d = days(p,'speed')[0];
  const where = locate(p,d,'mid_thigh_pull');
  engine.chooseMode(s,p,...where,'cluster15');
  const r = row(d,'mid_thigh_pull');
  assert.equal(r.weight,142.5); // 群聚15个单次：150%×85/90 ≈ 141.7% 悬垂高翻1RM
  assert.throws(() => engine.feedback(s,p,...where,completed(r,{ bestPower:900,outputPower:920 })),/最佳|最高功率/);
  assert.throws(() => engine.feedback(s,p,...where,completed(r,{ sets:16 })),/单次/);
  assert.equal(r.status,'planned');
});

test('weakness is individualized, no cross-region lifting, unknown max and restrictions stay respected', () => {
  const [,p] = make({ weakness:'posterior', pullup:2 });
  const [a] = days(p,'gpp');
  assert.equal(row(a,'nordic_curl').group, '弱项补强 · 后链/腘绳');
  assert.ok(row(days(p,'gpp','pull')[0],'assisted_pullup'));
  for (const day of p.days) {
    for (const r of day.rows.filter((r) => r.liftId)) {
      const ex = exercises.find((e) => e.id === r.liftId);
      assert.ok(!(['lower','elastic'].includes(day.sessionType) && ex.tags.includes('上肢')));
      assert.ok(!(['pushPower','pushStrength','pull'].includes(day.sessionType) && ex.tags.includes('下肢')));
    }
  }
  const [,restricted] = make({ skills:'basic', restrictions:'膝痛，避免跳', schedule:[{ day:'周六', content:'不可训练' }], matchDates:'2026-12-04' });
  assert.ok(restricted.days.every((d)=>d.weekday!=='周六'&&d.weekday!=='周日'&&d.dateStr!=='2026-12-04'));
  assert.ok(restricted.days.flatMap((d)=>d.rows).every((r)=>r.kind!=='plyometric'&&!r.olySwitch));
});

test('partial start, deload, and pain do not create unearned increases or revise history', () => {
  const [s,p] = make({}, { startDate:'2026-12-01', deload:{mode:'phase',drop:40} });
  assert.ok(p.days.every((d)=>d.dateStr>='2026-12-01'));
  const [a,b,c,d] = days(p,'gpp');
  assert.equal(row(a,'back_squat').plannedPct,62.5);
  assert.equal(row(d,'back_squat').plannedPct,row(c,'back_squat').plannedPct);
  const n = engine.feedback(s,p,...locate(p,a,'back_squat'),completed(row(a,'back_squat'),{pain:true}));
  assert.equal(n.nextWeight,0);
  assert.deepEqual(copy(s.exerciseHolds),['back_squat']);
  assert.equal(row(b,'back_squat').status,'locked');
  assert.equal(row(a,'back_squat').status,'completed');
});

test('strict +35 kg x2 template: high clean before +20 5x5, heavy segments, volume and independent feedback', () => {
  const [s,p] = make({ weight:80, pullupLoad:35, pullupLoadReps:2, pullup:16 });
  const [withClean, heavy, volume, secondHeavy] = days(p,'gpp','pull');
  assert.equal(withClean.rows[0].exerciseId,'power_clean');
  assert.deepEqual(copy(withClean.rows.filter(r=>r.liftId==='weighted_pullup').map(r=>[r.weight,r.dose])), [[20,'5×5']]);
  for (const d of [heavy,secondHeavy]) {
    assert.ok(!row(d,'power_clean'));
    const pull = d.rows.filter(r=>r.liftId==='weighted_pullup');
    assert.deepEqual(copy(pull.map(r=>[r.weight,r.dose])),[[30,'3×3'],[25,'4×4'],[20,'4×4']]);
    assert.equal(new Set(pull.map(r=>r.id)).size,3);
    assert.ok(pull.every(r=>r.unit==='kg外加' && r.note.includes('不是实测1RM百分比')));
    assert.ok(pull.some(r=>r.note.includes('普列平')));
    assert.ok(d.rows.filter(r=>r.kind==='aux').length>=2 && d.rows.filter(r=>r.kind==='aux').length<=3);
  }
  assert.deepEqual(copy(volume.rows.filter(r=>r.liftId==='weighted_pullup').map(r=>[r.weight,r.dose])),[[10,'5×10']]);
  assert.ok(engine.chooseMode(s,p,...locate(p,withClean,'power_clean'),'cluster15'));
  const parts = heavy.rows.filter(r=>r.liftId==='weighted_pullup');
  const first = engine.feedback(s,p,p.days.indexOf(heavy),heavy.rows.indexOf(parts[0]),completed(parts[0]));
  const second = engine.feedback(s,p,p.days.indexOf(heavy),heavy.rows.indexOf(parts[1]),completed(parts[1],{rpe:10}));
  assert.notEqual(first.id,second.id);
  assert.deepEqual(copy(secondHeavy.rows.filter(r=>r.liftId==='weighted_pullup').map(r=>r.weight)),[30,22.5,20]);
  assert.equal(parts[2].status,'planned');
  assert.equal(s.pullupLoad,35);
});

test('weighted pull calibration does not project a strong athlete’s numbers onto other profiles', () => {
  const [,withLess] = make({ weight:80, pullup:8, pullupLoad:10, pullupLoadReps:3, pullClean:'never' });
  assert.ok(days(withLess,'gpp','pull').every(d=>!row(d,'power_clean')));
  assert.ok(days(withLess,'gpp','pull').every(d=>row(d,'weighted_pullup').weight<=5));
  const [,body] = make({ pullup:20 });
  assert.equal(row(days(body,'gpp','pull')[2],'pullup').weight,0);
  assert.equal(row(days(body,'gpp','pull')[2],'pullup').dose,'10×10');
  const [,unknown] = make();
  assert.ok(row(days(unknown,'gpp','pull')[0],'assisted_pullup'));
  assert.equal(row(days(unknown,'gpp','pull')[0],'weighted_pullup'),undefined);
});

test('push separation, same-lift calibration, and conditioning/core/Met placement', () => {
  const [,p] = make({ ohp:60, liftCalibrations:{ bulgarian_split_squat:{weight:20,reps:8,rir:2}, rdl:{weight:80,reps:8,rir:2} } },
    { cond:{perWeek:1,venue:'both',focus:'auto',metcon:'each'} });
  const [power1,power2] = days(p,'gpp','pushPower');
  assert.equal(power1.rows[0].liftId,'push_press_behind_neck');
  assert.ok(row(power1,'rocket_push'));
  assert.ok(row(power2,'explosive_landmine_press'));
  assert.ok(days(p,'gpp','pushStrength').every(d=>!d.rows.some(r=>r.kind==='power')));
  assert.equal(row(power1,'bench_press').plannedWeight,77.5);
  assert.equal(row(days(p,'gpp','pushStrength')[0],'ohp').plannedWeight,47.5);
  assert.equal(row(days(p,'gpp')[0],'bulgarian_split_squat').plannedWeight,20);
  assert.equal(row(days(p,'gpp')[0],'rdl').plannedWeight,80);
  assert.ok(p.days.some(d=>d.rows.at(-1).kind==='metcon'));
  assert.ok(p.days.some(d=>d.rows.some(r=>r.group==='训练后核心')));
  assert.ok(p.days.every(d=>!d.rows.some(r=>r.kind==='conditioning')));
  assert.equal(p.conditioning.length,p.calendar.length);
  assert.ok(p.conditioning.every(c=>!p.days.some(d=>d.dateStr===c.dateStr&&['lower','elastic'].includes(d.sessionType))));
});

test('lower power baseline, high-quality 5x5 precedence and poor completion exception', () => {
  const [s,p] = make({}, { phaseWeeks:{gpp:0,power:4,speed:0,conversion:0} });
  const lower=days(p,'power'), elastic=days(p,'power','elastic');
  assert.ok([...lower,...elastic].every(d=>d.rows.some(r=>r.kind==='power')));
  assert.equal(lower[0].rows[0].kind,'decel');
  assert.equal(lower[0].rows[1].exerciseId,'pogo_jump');
  assert.ok(['single_leg_hop','bounds'].includes(elastic[0].rows[1].exerciseId));
  assert.ok(row(elastic[0],'barbell_squat_jump'));
  const later=row(elastic[1],'back_squat');
  assert.equal(later.dose,'3×3');
  assert.equal(later.minimum5x5.actual,false);
  assert.ok(later.weight>=row(lower[0],'back_squat').weight);
  engine.feedback(s,p,...locate(p,lower[0],'back_squat'),completed(row(lower[0],'back_squat'),{weight:180}));
  assert.equal(later.minimum5x5.weight,180);
  assert.equal(later.minimum5x5.actual,true);
  assert.equal(later.weight,180);
  engine.feedback(s,p,...locate(p,lower[1],'back_squat'),completed(row(lower[1],'back_squat'),{weight:175,reps:3}));
  assert.match(row(elastic[2],'back_squat').note,/不强套5×5重量下限/);
});

test('power plans show projected kg without giving clearance and v4 feedback stays compatible', () => {
  const [s,p] = make();
  const [a,b]=days(p,'power');
  const r=row(b,'power_clean');
  assert.equal(r.plannedWeight,77.5);
  assert.equal(r.weight,75);
  assert.match(r.intensity,/未获许可/);
  p.engineVersion=4;
  engine.feedback(s,p,...locate(p,a,'power_clean'),completed(row(a,'power_clean'),{bestPower:1000,outputPower:960}));
  assert.equal(r.weight,77.5);
  assert.equal(a.started,true);
});

test('sparse 1RM data gives realistic-unit forecasts and progressive related main lifts', () => {
  const [s,p]=make({clean:null,ohp:null, boxSquat:null, deadlift:null, midThighPull:null, pushpress:null});
  const [first, second] = days(p,'gpp');
  const split=row(first,'bulgarian_split_squat'), hinge=row(first,'rdl'), clean=row(first,'power_clean');
  assert.equal(split.loadEstimate.anchorId,'back_squat');
  assert.equal(split.loadEstimate.value,123);
  assert.equal(split.unit,'kg总重');
  assert.equal(split.weight,80);
  assert.equal(hinge.weight,82.5);
  assert.equal(hinge.loadEstimate.method,'related');
  assert.equal(clean.loadEstimate.value,84);
  assert.equal(clean.loadEstimate.method,'related');
  assert.ok(row(second,'power_clean').plannedWeight>clean.plannedWeight);
  assert.ok(clean.weight<=clean.plannedWeight);
  assert.equal(row(days(p,'gpp','pushStrength')[0],'ohp').loadEstimate.value,53);
  assert.equal(row(days(p,'gpp','pushStrength')[0],'ohp').weight,40);
  assert.equal(s.ohp,null);assert.equal(s.clean,null);
});

test('same action data beats related estimate and impaired/no-data feedback does not corrupt the forecast', () => {
  const [s,p]=make({liftCalibrations:{ bulgarian_split_squat:{weight:17.5,reps:8,rir:2} }});
  const [a,b]=days(p,'gpp');
  const first=row(a,'bulgarian_split_squat'), next=row(b,'bulgarian_split_squat');
  assert.equal(first.plannedSource,'档案同动作工作组');
  assert.equal(first.weight,17.5);
  const h=engine.feedback(s,p,...locate(p,a,'bulgarian_split_squat'),completed(first,{rpe:9,firstRir:1}));
  assert.ok(h.nextWeight<17.5);
  assert.equal(next.weight,h.nextWeight);
  assert.equal(next.plannedWeight,17.5);
  assert.equal(row(a,'back_squat').weight,125);
  const powerAccessory=row(days(p,'power')[0],'weighted_step_up');
  const speedAccessory=row(days(p,'speed')[0],'bulgarian_split_squat');
  assert.equal(speedAccessory.weight,h.nextWeight);
  assert.ok(powerAccessory.weight>0);
  assert.equal(s.liftCalibrations.bulgarian_split_squat.weight,17.5);
});

test('empty profile still gets loads or no external load, including Met and conditioning', () => {
  const [,p]=make({years:0,skills:'basic',squat:null,deadlift:null,bench:null,ohp:null,clean:null,pushpress:null,boxSquat:null,midThighPull:null},
    { cond:{perWeek:1,venue:'indoor',metcon:'each'} });
  for(const d of p.days) for(const r of d.rows) {
    if(r.stations){assert.equal(r.stations.length,2);assert.ok(r.stations.every(s=>Number.isFinite(s.weight)&&s.label));}
    else if(r.status!=='locked'){assert.ok(Number.isFinite(r.weight),r.name);assert.ok(Number.isFinite(r.plannedWeight),r.name);assert.ok(r.unit);}
  }
  assert.ok(p.conditioning.length>0 && p.conditioning.every(c=>c.weight===0&&c.intensity.includes('0 kg外加')));
  const assist=row(days(p,'gpp','pull')[0],'assisted_pullup');
  assert.equal(assist.unit,'kg减载');
  assert.equal(assist.weight,25);
  assert.equal(assist.loadEstimate,null);
  assert.equal(assist.targetRpe,7);
});

test('estimated power stays behind its projected load without confirming output', () => {
  const [s,p]=make({clean:null});
  const [a,b]=days(p,'power');
  const now=row(a,'power_clean'), later=row(b,'power_clean');
  assert.ok(later.plannedWeight>later.weight);
  assert.equal(later.weight,now.weight);
  const original=later.plannedWeight;
  const next=engine.feedback(s,p,...locate(p,a,'power_clean'),completed(now));
  assert.equal(next.nextWeight,now.weight);
  assert.equal(later.weight,now.weight);
  assert.equal(later.plannedWeight,original);
  assert.equal(later.loadEstimate.method,'related');
});

test('traditional mid-thigh pull 3×3 uses 150% of measured hang power clean; other schemes via Prilepin baseline', () => {
  const config = { phaseWeeks: { gpp: 4, power: 0, speed: 0, conversion: 0 }, available: engine.CURATED.filter(id => id !== "kb_swing") };
  const [s,p] = make({ hangClean: 100 }, config);
  const d = days(p,'gpp','elastic').find(x => row(x,'mid_thigh_pull'));
  const pull = row(d,'mid_thigh_pull');
  assert.equal(pull.dose, '3×3');
  assert.equal(pull.weight, 150);
  assert.equal(pull.plannedPct, 150);
  assert.equal(pull.loadEstimate.anchorId, 'hang_power_clean');
  assert.match(pull.intensity, /150% 悬垂高翻1RM/);
  assert.match(pull.intensity, /基线极限≈166\.7 kg/);
  const at = locate(p,d,'mid_thigh_pull');
  assert.ok(engine.chooseMode(s,p,...at,'cluster15'));
  assert.equal(pull.weight, 142.5); // 166.7 × 85%
  assert.ok(engine.chooseMode(s,p,...at,'trad5'));
  assert.equal(pull.dose, '3×5');
  assert.equal(pull.weight, 130); // 166.7 × 77.5%
  assert.ok(engine.chooseMode(s,p,...at,'custom',{ sets:5, reps:3 }));
  assert.equal(pull.dose, '5×3');
  assert.equal(pull.weight, 142.5); // 166.7 × 85%
  assert.ok(engine.chooseMode(s,p,...at,'trad3'));
  assert.equal(pull.weight, 150);
  const h = engine.feedback(s,p,...at,completed(pull,{rpe:9}));
  assert.ok(h.nextWeight < 150);
  // 缺悬垂高翻实测：按地面高翻×82%推算悬垂高翻（100→82→3×3 123→122.5）
  const [,floorOnly]=make({},config);
  assert.equal(row(days(floorOnly,'gpp','elastic').find(x=>row(x,'mid_thigh_pull')),'mid_thigh_pull').weight,122.5);
  // 没有任何高翻测试：中腿拉实测1RM 120 直接作基线极限，3×3取普列平90%
  const [,noClean]=make({clean:null},config);
  const fallback=days(noClean,'gpp','elastic').find(x=>row(x,'mid_thigh_pull'));
  assert.equal(row(fallback,'mid_thigh_pull').weight,107.5);
});

test('mid-thigh pull 3×5 derives from the 3×3 hang-clean baseline and keeps the gate', () => {
  const [s,p]=make({olyFocus:'pull', hangClean:100});
  const d=days(p,'speed')[0], r=row(d,'mid_thigh_pull'), at=locate(p,d,'mid_thigh_pull');
  assert.equal(r.dose,'3×5');
  assert.equal(r.weight,130);
  assert.ok(engine.chooseMode(s,p,...at,'trad3'));
  assert.equal(r.weight,150);
  assert.equal(r.policy.gate,true);
  const result=engine.feedback(s,p,...at,completed(r));
  assert.equal(result.nextWeight,150);
});

test('Prilepin zones back-calculate the mid-thigh baseline and coach edits use it', () => {
  assert.equal(engine.prilepin(3,3).pct, 90);
  assert.equal(engine.prilepin(3,5).pct, 77.5);
  assert.equal(engine.prilepin(15,1).pct, 85);
  assert.equal(engine.prilepin(5,3).pct, 85);
  assert.equal(engine.prilepin(4,3).pct, 88);
  assert.equal(engine.prilepin(4,4).pct, 84);
  assert.equal(engine.prilepin(5,5).pct, 68.5);
  assert.equal(engine.prilepin(4,8).pct, 65);
  const [s,p]=make({ skills:'basic', hangClean:100 }, { phaseWeeks:{gpp:4,power:0,speed:0,conversion:0}, available: engine.CURATED.filter(id=>id!=='kb_swing') });
  const d=days(p,'gpp','elastic').find(x=>row(x,'mid_thigh_pull')), r=row(d,'mid_thigh_pull');
  assert.equal(r.olySwitch,false);
  assert.equal(r.weight,150);
  assert.ok(engine.editTraditional(s,d,r,4,3));
  assert.equal(r.weight,147.5); // 166.7 × 88%
  assert.match(r.note,/普列平/);
});

test('power snatch defaults to 60% of the power clean 1RM when not tested', () => {
  const [,p]=make({ olyFocus:'snatch', snatch:null });
  const r=row(days(p,'speed')[0],'power_snatch');
  assert.equal(r.loadEstimate.method,'derived');
  assert.equal(r.loadEstimate.value,60);
  const [,tested]=make({ olyFocus:'snatch', snatch:70 });
  assert.equal(row(days(tested,'speed')[0],'power_snatch').loadEstimate.method,'measured');
});

test('floor and hang power clean are separate lifts and the clean variant preference is honored', () => {
  assert.equal(exercises.find(e=>e.id==='power_clean').name,'地面高翻');
  assert.equal(exercises.find(e=>e.id==='hang_power_clean').name,'悬垂高翻');
  assert.equal(engine.TESTS.hang_power_clean,'hangClean');
  assert.ok(engine.DUAL.includes('hang_power_clean'));
  const [,p]=make({ cleanVariant:'hang', hangClean:90 });
  const r=row(days(p,'gpp')[0],'hang_power_clean');
  assert.ok(r);
  assert.equal(r.loadEstimate.method,'measured');
  assert.equal(r.weight,72.5); // 80% × 90
  const [,alt]=make({ cleanVariant:'alternate', hangClean:90 });
  const ids=days(alt,'gpp').map(d=>d.rows.find(x=>['power_clean','hang_power_clean'].includes(x.liftId))?.liftId);
  assert.ok(ids.includes('power_clean') && ids.includes('hang_power_clean'));
});

test('cluster sets can be preset at plan generation for push press, cleans and mid-thigh pull', () => {
  const [s,p]=make({ hangClean:100 }, { clusterGen:{ lifts:['push_press_behind_neck','clean','mid_thigh_pull'], rest:15 } });
  const clusterRows=p.days.flatMap(d=>d.rows.filter(r=>r.struct?.type==='cluster').map(r=>[d,r]));
  assert.ok(clusterRows.length>10);
  assert.ok(clusterRows.every(([,r])=>r.modeSource==='plan' && r.struct.intraRest===15 && /默认15 s/.test(r.rest)));
  for (const id of ['push_press_behind_neck','power_clean','mid_thigh_pull']) assert.ok(clusterRows.some(([,r])=>r.liftId===id), id);
  assert.ok(p.days.filter(d=>d.deload).every(d=>!d.rows.some(r=>r.struct?.type==='cluster')));
  const [day,r]=clusterRows.find(([d,x])=>x.liftId==='push_press_behind_neck');
  assert.ok(engine.startSession(s,p,p.days.indexOf(day)));
  assert.equal(r.struct.type,'cluster'); // 预设群聚不像预览那样被还原
  const h=engine.feedback(s,p,p.days.indexOf(day),day.rows.indexOf(r),completed(r));
  assert.equal(h.mode,'cluster15');
  // 本课切换为传统，不影响后续预设群聚
  const later=clusterRows.find(([d,x])=>x.liftId==='push_press_behind_neck' && d.dateStr>day.dateStr && !d.started);
  const next=clusterRows.filter(([d,x])=>x.liftId==='push_press_behind_neck' && d.dateStr>later[0].dateStr)[0];
  assert.ok(engine.chooseMode(s,p,p.days.indexOf(later[0]),later[0].rows.indexOf(later[1]),'trad3'));
  assert.equal(next[1].struct.type,'cluster');
  assert.equal(p.clusterPlan.rest,15);
});

test('cluster feedback combines heart-rate recovery and RPE for the next load and rest', () => {
  const run = (hr, rpe) => {
    const [s,p]=make({}, { clusterGen:{ lifts:['push_press_behind_neck'], rest:15 } });
    const days2=p.days.filter(d=>d.rows.some(r=>r.liftId==='push_press_behind_neck'&&r.struct.type==='cluster'));
    const d=days2[0], r=d.rows.find(x=>x.liftId==='push_press_behind_neck');
    const h=engine.feedback(s,p,p.days.indexOf(d),d.rows.indexOf(r),completed(r,{ rpe, clusterHR:hr }));
    const nextRow=days2[1].rows.find(x=>x.liftId==='push_press_behind_neck');
    return [h,r,nextRow];
  };
  const [plain,r0]=run(undefined,7);
  assert.equal(plain.nextPct, r0.workingPct+2.5);
  const [good,r1]=run({ target:150, maxHr:148, avgRest:15, baseRest:15, extended:0, reps:15 },6);
  assert.equal(good.hrStatus,'good');
  assert.equal(good.nextPct, r1.workingPct+5);
  const [held,r2,n2]=run({ target:150, maxHr:170, avgRest:28, baseRest:15, extended:7, reps:15 },7.5);
  assert.equal(held.hrStatus,'strained');
  assert.equal(held.nextPct, r2.workingPct);
  assert.equal(held.nextIntraRest, 33);
  assert.equal(n2.struct.intraRest, 33);
  const [down,r3]=run({ target:150, maxHr:172, avgRest:30, baseRest:15, extended:8, reps:15 },8.5);
  assert.equal(down.nextPct, r3.workingPct-2.5);
  assert.match(down.action,/心率恢复不足/);
  assert.equal(engine.clusterHrStatus(null,15),null);
});

test('deceleration and injury-prevention work is added without changing the main session structure', () => {
  const [,p]=make();
  for (const d of p.days.filter(x=>['lower','elastic'].includes(x.sessionType) && x.drop<.5)) {
    assert.equal(d.rows[0].kind,'decel', d.dateStr);
    assert.equal(d.rows[0].weight,0);
  }
  assert.ok(p.days.filter(d=>d.drop<.5).every(d=>d.rows.some(r=>r.kind==='prehab')));
  const gppDecel=new Set(days(p,'gpp').concat(days(p,'gpp','elastic')).map(d=>d.rows[0].exerciseId));
  assert.ok([...gppDecel].every(id=>['snap_down','drop_landing'].includes(id)));
  const late=new Set(days(p,'conversion').concat(days(p,'speed')).filter(d=>d.drop<.3).map(d=>d.rows[0].exerciseId));
  assert.ok([...late].some(id=>['decel_drill','cut_45_stick','sprint_to_stop','lateral_decel_cut'].includes(id)));
  const pushPrehab=days(p,'gpp','pushPower')[0].rows.find(r=>r.kind==='prehab');
  assert.ok(['band_external_rotation','prone_ytw'].includes(pushPrehab.exerciseId));
  const [,knee]=make({ restrictions:'膝痛' });
  assert.ok(knee.days.every(d=>!d.rows.some(r=>r.kind==='decel')));
  assert.ok(engine.ADDED_LIBRARY.every(id=>engine.CURATED.includes(id) && exercises.some(e=>e.id===id)));
});

test('no dunk-specialist drills; lateral/contact work for basketball, volleyball, football and expanded 3D core are scheduled', () => {
  for (const retired of ['cm_jump', 'penultimate_brake', 'approach_jump_stick']) {
    assert.ok(!engine.CURATED.includes(retired), retired + ' should be retired from CURATED');
  }
  const activeCore = exercises.filter(e => e.cat === '核心' && engine.CURATED.includes(e.id));
  assert.ok(activeCore.length >= 15, 'expected >=15 curated core exercises, got ' + activeCore.length);

  for (const [spec, pos] of [['篮球', '后卫'], ['排球', '副攻'], ['足球', '边锋']]) {
    const [, p] = make({ specialty: spec, position: pos, weakness: 'lateral' });
    const allIds = new Set(p.days.flatMap(d => d.rows.map(r => r.exerciseId)));
    for (const retired of ['cm_jump', 'penultimate_brake', 'approach_jump_stick']) assert.ok(!allIds.has(retired));
    assert.ok(['cossack_squat', 'barbell_lateral_lunge', 'lateral_step_up', 'band_lateral_shuffle'].some(id => allIds.has(id)));
    assert.ok(allIds.has('landmine_lateral_press') || allIds.has('mb_lateral_bound_throw'));
    const coreIds = new Set(p.days.flatMap(d => d.rows.filter(r => r.kind === 'core').map(r => r.exerciseId)));
    assert.ok(coreIds.size >= 8, spec + ' should rotate >=8 core exercises, got ' + coreIds.size);
  }
});

test('squat 155 benchmark: barbell step-up 4x4=100kg, barbell BSS 4x4=80kg, dumbbell regressions, and strict split-squat mutual exclusion', () => {
  const [, p] = make({ squat: 155, boxSquat: null, clean: 100 });
  const [pow1, pow2] = days(p, 'power');
  const stepUp = row(pow1, 'weighted_step_up');
  const bss = row(pow2, 'bulgarian_split_squat');
  assert.equal(stepUp.unit, 'kg总重');
  assert.equal(stepUp.dose, '4×4/侧');
  assert.equal(stepUp.weight, 100);
  assert.ok(stepUp.alt.down.some(n => /哑铃负重登阶/.test(n)));
  assert.equal(bss.unit, 'kg总重');
  assert.equal(bss.dose, '4×4/侧');
  assert.equal(bss.weight, 80);
  assert.ok(bss.alt.down.some(n => /哑铃保加利亚/.test(n)));

  // Split squat and Bulgarian split squat must NEVER appear in the same day under any profile/weakness
  for (const w of ['', 'squat', 'unilateral', 'decel', 'lateral']) {
    const [, plan] = make({ squat: 155, weakness: w });
    for (const d of plan.days) {
      const splitCount = d.rows.filter(r => engine.SPLIT_SQUAT_FAMILY.has(r.exerciseId)).length;
      assert.ok(splitCount <= 1, `day ${d.dateStr} (${w}) had ${splitCount} split-squat family exercises`);
    }
  }

  // Without barbell equipment, unilateral lifts cleanly regress to dumbbell per-hand variants
  const [, dbOnly] = make({ squat: 155 }, { equip: equipment.map(e => e.id).filter(id => id !== 'barbell') });
  const dbPow1 = days(dbOnly, 'power')[0];
  const dbStep = row(dbPow1, 'db_step_up');
  assert.ok(dbStep);
  assert.equal(dbStep.unit, 'kg/手');
  assert.equal(dbStep.weight, 21);
});

test('barbell high pull matches high clean or +2.5kg, and all lifts adjust load via Prilepin when sets×reps change', () => {
  const [s, p] = make({ squat: 155, clean: 100, bench: 100, weight: 80, pullupLoad: 35, pullupLoadReps: 2, pullup: 16 });
  // Speed derivative 3x5 high_pull == 75 kg (exact match to speed power_clean 75 kg)
  const speedDay = days(p, 'speed').find(d => row(d, 'high_pull'));
  assert.ok(speedDay);
  const hp5 = row(speedDay, 'high_pull');
  const pc = row(speedDay, 'power_clean');
  assert.equal(hp5.dose, '3×5');
  assert.equal(hp5.weight, pc.weight); // 75 kg == 75 kg
  // Edit high_pull 3x5 -> 3x3 => High Clean + 2.5 kg (77.5 kg)
  assert.ok(engine.editTraditional(s, speedDay, hp5, 3, 3));
  assert.equal(hp5.weight, pc.weight + 2.5);
  // Edit high_pull 3x3 -> 4x6 => scales down via Prilepin
  assert.ok(engine.editTraditional(s, speedDay, hp5, 4, 6));
  assert.ok(hp5.weight < pc.weight);

  // Edit weighted_step_up 4x4 (100 kg) -> 3x3 (107.5 kg) -> 4x8 (77.5 kg)
  const pow1 = days(p, 'power')[0];
  const stepUp = row(pow1, 'weighted_step_up');
  assert.equal(stepUp.weight, 100);
  assert.ok(engine.editTraditional(s, pow1, stepUp, 3, 3));
  assert.equal(stepUp.weight, 107.5);
  assert.ok(engine.editTraditional(s, pow1, stepUp, 4, 8));
  assert.equal(stepUp.weight, 77.5);

  // Edit bulgarian_split_squat 4x8 (62.5 kg) -> 4x4 (80 kg) -> 3x3 (85 kg)
  const gpp1 = days(p, 'gpp')[0];
  const bss = row(gpp1, 'bulgarian_split_squat');
  assert.equal(bss.weight, 62.5);
  assert.ok(engine.editTraditional(s, gpp1, bss, 4, 4));
  assert.equal(bss.weight, 80);
  assert.ok(engine.editTraditional(s, gpp1, bss, 3, 3));
  assert.equal(bss.weight, 85);

  // Edit back_squat 5x10 -> 4x4 -> 3x3 via Prilepin
  const sq = row(gpp1, 'back_squat');
  assert.ok(engine.editTraditional(s, gpp1, sq, 4, 4));
  assert.equal(sq.weight, 130); // 155 * 84% = 130.2 -> 130
  assert.ok(engine.editTraditional(s, gpp1, sq, 3, 3));
  assert.equal(sq.weight, 140); // 155 * 90% = 139.5 -> 140

  // Edit weighted_pullup 3x3 (+30 kg) -> 4x6 reduces external belt kg via Prilepin
  const heavyPullDay = days(p, 'gpp', 'pull')[1];
  const topPull = heavyPullDay.rows.find(r => r.liftId === 'weighted_pullup');
  assert.equal(topPull.weight, 30);
  assert.ok(engine.editTraditional(s, heavyPullDay, topPull, 4, 6));
  assert.ok(topPull.weight < 30);
});

test('multi-sport & 5D archetype athletes receive genuinely individualized weekly splits, lifts, and set×rep curves', () => {
  const roster = [
    { id: 'g', name: '男篮后卫', gender: 'male', age: 25, years: 6, skills: 'advanced', specialty: '篮球', position: '后卫',
      height: 183, weight: 85, squat: 170, clean: 140, hangClean: 118, bench: 105, deadlift: 190, pushpress: 85, vj: 60, sprint30: 4.30, pullup: 25, pullupLoad: 30, pullupLoadReps: 2 },
    { id: 'vb_m', name: '男排副攻', gender: 'male', age: 19, years: 5, skills: 'advanced', specialty: '排球', position: '副攻',
      height: 183, weight: 75, squat: 155, clean: 135, hangClean: 115, bench: 80, deadlift: 185, pushpress: 70, vj: 75, sprint30: 4.10, pullup: 25, pullupLoad: 25, pullupLoadReps: 3 },
    { id: 'c_hvy', name: '重甲中锋', gender: 'male', age: 23, years: 6, skills: 'advanced', specialty: '篮球', position: '中锋',
      height: 190, weight: 108, squat: 225, clean: 110, hangClean: 92, bench: 148, deadlift: 235, pushpress: 95, vj: 52, sprint30: 4.42, pullup: 8, pullupLoad: 15, pullupLoadReps: 2 },
    { id: 'fb_w', name: '足球边锋', gender: 'male', age: 21, years: 5, skills: 'advanced', specialty: '足球', position: '边锋',
      height: 179, weight: 71, squat: 112, clean: 82, hangClean: 70, bench: 62, deadlift: 158, pushpress: 58, vj: 56, sprint30: 3.92, pullup: 15, pullupLoad: 18, pullupLoadReps: 3 },
    { id: 'yth', name: '瘦高青年锋线', gender: 'male', age: 19, years: 2, skills: 'advanced', specialty: '篮球', position: '前锋',
      height: 202, weight: 82, squat: 118, clean: 64, hangClean: 55, bench: 62, deadlift: 176, pushpress: 52, vj: 49, sprint30: 4.55, pullup: 6, pullupLoad: 5, pullupLoadReps: 2 },
    { id: 'f_vb', name: '高跳量女排主攻', gender: 'female', age: 22, years: 6, skills: 'advanced', specialty: '排球', position: '主攻',
      height: 186, weight: 70, squat: 108, clean: 70, hangClean: 60, bench: 72, deadlift: 132, pushpress: 55, vj: 50, sprint30: 4.35, pullup: 10, pullupLoad: 5, pullupLoadReps: 2, jumpContacts: 180 },
  ];
  const cfg = {
    startDate: '2026-11-30', phaseWeeks: { gpp: 3, power: 4, speed: 3, conversion: 2 }, sessionDays: 5,
    equip: Array.from(equipment, (e) => e.id), available: engine.CURATED, cond: { perWeek: 1, venue: 'both', focus: 'auto', metcon: 'none' }, deload: { mode: 'none' },
  };
  const plans = roster.map((s) => [s, engine.generate(s, cfg, { team: roster })]);

  // Every single athlete must produce a unique Week-1 resistance signature (lifts + set×rep schemes)
  const w1Signatures = plans.map(([, p]) =>
    p.days.filter((d) => d.week === 1).map((d) => d.sessionType + ':' + d.rows.filter((r) => r.liftId).map((r) => `${r.liftId}[${r.dose}]`).join(',')).join('|')
  );
  assert.equal(new Set(w1Signatures).size, roster.length, 'every athlete must receive a distinct resistance prescription');

  // Football winger gets 3-lower-day split (with lowerUnilateral), pause_squat 5×6, and landmine/pause_bench upper day
  const [, fbPlan] = plans[3];
  assert.equal(fbPlan.blueprint.splitMode, 'lower_priority');
  assert.ok(fbPlan.days.some((d) => d.sessionType === 'lowerUnilateral'));
  const fbGppLower = days(fbPlan, 'gpp')[0];
  assert.equal(row(fbGppLower, 'pause_squat').dose, '5×6');
  assert.ok(row(days(fbPlan, 'gpp', 'pushPower')[0], 'explosive_landmine_press'));

  // Heavy push-overloaded center gets 1-push-2-pull split (pullHorizontal), box_squat 6×3 + squat_jump contrast + deadlift co-main
  const [cStudent, cPlan] = plans[2];
  assert.equal(cPlan.blueprint.splitMode, 'pull_rebalance');
  const pullHoriz = cPlan.days.find((d) => d.sessionType === 'pullHorizontal');
  assert.ok(pullHoriz && row(pullHoriz, 'barbell_row') && row(pullHoriz, 'cable_row'));
  const cGppLower = days(cPlan, 'gpp')[0];
  assert.equal(row(cGppLower, 'box_squat').dose, '6×3');
  assert.ok(row(cGppLower, 'barbell_squat_jump'));
  assert.ok(row(cGppLower, 'deadlift'));

  // Tall youth foundation athlete gets box_squat 4×8 + zercher_squat 3×8, no rack_quarter_squat, and double core
  const [, ythPlan] = plans[4];
  assert.equal(ythPlan.blueprint.fvMode, 'structural_foundation');
  assert.equal(row(days(ythPlan, 'gpp')[0], 'box_squat').dose, '4×8');
  assert.equal(row(days(ythPlan, 'gpp')[0], 'zercher_squat').dose, '3×8');
  assert.ok(ythPlan.days.every((d) => !row(d, 'rack_quarter_squat')));

  // Female volleyball outside hitter gets peak_undulating, -30% high-jump-load deload on elastic, and overhead-friendly straight_arm_pulldown
  const [, fVbPlan] = plans[5];
  assert.equal(fVbPlan.blueprint.fvMode, 'peak_undulating');
  assert.equal(days(fVbPlan, 'gpp', 'elastic')[0].drop, 0.3);
  assert.ok(row(days(fVbPlan, 'gpp', 'pull')[0], 'straight_arm_pulldown'));

  // Newly unlocked lifts (e.g. pause_squat, barbell_row) scale cleanly via Prilepin when sets×reps are edited
  const pauseRow = row(fbGppLower, 'pause_squat');
  const w5x6 = pauseRow.weight;
  assert.ok(engine.editTraditional(roster[3], fbGppLower, pauseRow, 3, 3));
  assert.ok(pauseRow.weight > w5x6);

  // Strict no-cross-region and split-squat mutual exclusion still hold across all 6 individualized 12-week plans
  for (const [, p] of plans) {
    for (const d of p.days) {
      const splitCount = d.rows.filter((r) => engine.SPLIT_SQUAT_FAMILY.has(r.exerciseId)).length;
      assert.ok(splitCount <= 1, `${p.blueprint.sportLabel} ${d.dateStr} split-squat count=${splitCount}`);
      for (const r of d.rows.filter((r) => r.liftId)) {
        const e = exercises.find((x) => x.id === r.liftId);
        assert.ok(!(['lower', 'lowerUnilateral', 'elastic'].includes(d.sessionType) && e.tags.includes('上肢')), `${d.sessionType} had upper lift ${r.liftId}`);
        if (!(d.sessionType === 'pull' && ['power_clean', 'hang_power_clean'].includes(r.liftId))) {
          assert.ok(!(['pushPower', 'pushStrength', 'pull', 'pullHorizontal'].includes(d.sessionType) && e.tags.includes('下肢')), `${d.sessionType} had lower lift ${r.liftId}`);
        }
      }
    }
  }
});
