"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { setup, json } = require("./training_fixture");
function feedback(h, id = "back_squat", extra = "") {
  h.run(`const p=currentPlan(),s=selectedStudent(),di=p.days.findIndex(d=>d.rows.some(r=>r.liftId==='${id}')),ri=p.days[di].rows.findIndex(r=>r.liftId==='${id}'),r=p.days[di].rows[ri];
 const input={weight:100,sets:r.struct.sets,reps:r.repMax,rpe:r.targetRpe,quality:true};${extra}const outcome=TrainingEngine.feedback(s,p,di,ri,input);`);
}
test("completed feedback changes only later identical prescriptions and preserves tests/history", () => {
  const h = setup();
  h.run("const testBefore=selectedStudent().squat;");
  feedback(h);
  assert.ok(h.run("outcome.updated") > 0);
  assert.equal(h.run("r.weight"), 102.5); // planned value remains its original prescription (140 * 72.5%)
  assert.equal(h.run("r.actual.weight"), 100);
  assert.equal(h.run("s.squat===testBefore"), true);
  assert.equal(
    h.run("p.days.flatMap(d=>d.rows).find(x=>x.liftId==='bench_press').weight"),
    72.5,
  );
  assert.throws(
    () => h.run("TrainingEngine.feedback(s,p,di,ri,input)"),
    /未完成|锁定|反馈/,
  );
});
test("future locked/completed work remains byte-for-byte intact", () => {
  const h = setup();
  h.run(
    `const p=currentPlan(),row=p.days[0].rows.find(r=>r.liftId==='back_squat');const locked=p.days.find((d,i)=>i>0&&d.rows.some(r=>r.liftId==='back_squat'));locked.status='locked';const before=JSON.stringify(locked);`,
  );
  h.run(
    `const d=p.days[0],ri=d.rows.indexOf(row);TrainingEngine.feedback(selectedStudent(),p,0,ri,{weight:100,sets:row.struct.sets,reps:row.repMax,rpe:7,quality:true});`,
  );
  assert.equal(h.run("JSON.stringify(locked)===before"), true);
});
test("accessory double progression survives regeneration and raises load only at range ceiling", () => {
  const h = setup();
  feedback(
    h,
    "bulgarian_split_squat",
    "input.weight=20;input.reps=r.repMin;input.rpe=7;",
  );
  assert.equal(h.run("outcome.nextWeight"), 20);
  assert.equal(h.run("outcome.nextReps"), 7);
  h.run("generatePlan();");
  assert.equal(
    h.run(
      "currentPlan().days[0].rows.find(r=>r.liftId==='bulgarian_split_squat').weight",
    ),
    20,
  );
  assert.equal(
    h.run(
      "currentPlan().days[0].rows.find(r=>r.liftId==='bulgarian_split_squat').struct.reps",
    ),
    7,
  );
  const h2 = setup();
  feedback(
    h2,
    "bulgarian_split_squat",
    "input.weight=20;input.reps=r.repMax;input.rpe=7;",
  );
  assert.equal(h2.run("outcome.nextWeight"), 21);
  assert.equal(h2.run("outcome.nextReps"), 6);
});
test("fatigue or poor completion lowers load, unknown explosive quality cannot increase it", () => {
  const h = setup();
  feedback(h, "back_squat", "input.rpe=9;");
  assert.equal(h.run("outcome.nextWeight"), 95);
  const h2 = setup();
  feedback(
    h2,
    "mid_thigh_pull",
    "input.quality=null;input.weight=60;input.rpe=5;",
  );
  assert.equal(h2.run("outcome.nextWeight"), 60);
});
test("pain locks future same-exercise prescriptions pending review", () => {
  const h = setup();
  feedback(h, "back_squat", "input.pain=true;");
  assert.equal(h.run("outcome.nextWeight"), 0);
  assert.equal(
    h.run(
      "p.days.filter(d=>d.dateStr>p.days[di].dateStr).flatMap(d=>d.rows).filter(x=>x.liftId==='back_squat'&&x.struct.sets===r.struct.sets&&x.struct.reps===r.struct.reps).every(x=>x.status==='locked')",
    ),
    true,
  );
});
test("RPE form persists auxiliary actuals and rolls back on storage failure", () => {
  const h = setup();
  h.run(
    `const p=currentPlan(),di=0,ri=p.days[0].rows.findIndex(r=>r.kind==='aux');openFeedback(di,ri);$('#rpePlanned').value=25;$('#rpeQuality').value='good';calcRPE();`,
  );
  assert.equal(h.run("state.rpeHistory.length"), 1);
  assert.equal(h.run("selectedStudent().trainingHistory.length"), 1);
  const h2 = setup();
  h2.run(
    `openFeedback(0,currentPlan().days[0].rows.findIndex(r=>r.kind==='aux'));$('#rpePlanned').value=25;const before=JSON.stringify(state);localStorage.setItem=function(){throw Error('quota');};calcRPE();`,
  );
  assert.equal(h2.run("JSON.stringify(state)===before"), true);
});

test('generation failure preserves saved plans and reports no successful save',()=>{
 const h=setup();h.run(`const before=JSON.stringify(state);localStorage.setItem=function(){throw Error('quota');};generatePlan();`);assert.equal(h.run('JSON.stringify(state)===before'),true);
});
test('pain hold survives regeneration and a coach release requires fresh load calibration',()=>{
 const h=setup();feedback(h,'back_squat','input.pain=true;');h.run('generatePlan();');assert.equal(h.run("currentPlan().days.some(d=>d.rows.some(r=>r.liftId==='back_squat'))"),false);
 h.run("selectedStudent().exerciseHolds=[];selectedStudent().exerciseResets={back_squat:'2099-01-01T00:00:00Z'};generatePlan();");assert.equal(h.run("currentPlan().days.flatMap(d=>d.rows).filter(r=>r.liftId==='back_squat').every(r=>r.weight===null)"),true);
});
