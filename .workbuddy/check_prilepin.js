"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { setup, json } = require("./training_fixture");
test("calendar exposure never raises weights without completed feedback", () => {
  const h = setup();
  const rows = json(
    h,
    "currentPlan().days.filter(d=>d.phaseKey==='gpp'&&!d.deload).flatMap(d=>d.rows).filter(r=>r.liftId==='back_squat'&&r.kind==='strength')",
  );
  assert.ok(rows.length > 1);
  assert.equal(new Set(rows.map((r) => r.weight)).size, 1);
  assert.equal(h.run("selectedStudent().squat"), 140);
  assert.deepEqual(json(h, "selectedStudent().regState"), {});
});
test("missing exercise-specific tests never borrow another lift or partial-ROM maximum", () => {
  const h = setup();
  for (const id of [
    "quarter_squat",
    "split_quarter_squat",
    "rdl",
    "ohp",
    "mid_thigh_pull",
  ]) {
    assert.equal(
      h.run(
        `TrainingEngine.makeRow(selectedStudent(),'${id}','strength','gpp',false,3,6).weight`,
      ),
      null,
    );
  }
  assert.equal(
    h.run(
      "TrainingEngine.makeRow(selectedStudent(),'bench_press','strength','gpp',false,3,6).weight",
    ),
    72.5,
  );
});
test("accessories prescribe meaningful RIR with explicit dumbbell and added-weight units", () => {
  const h = setup();
  assert.equal(
    h.run(
      "TrainingEngine.makeRow(selectedStudent(),'bulgarian_split_squat','aux','gpp',false,3,6).targetRpe",
    ),
    8,
  );
  assert.equal(h.run("TrainingEngine.unit('db_bench')"), "kg/手");
  assert.equal(h.run("TrainingEngine.unit('weighted_pushup')"), "kg外加");
  assert.equal(
    h.run(
      "currentPlan().days.some(d=>d.rows.some(r=>r.liftId==='back_squat')&&d.rows.some(r=>r.liftId==='bulgarian_split_squat'))",
    ),
    true,
  );
});
test("phase emphasis changes dose while retaining diverse primary movement families", () => {
  const h = setup();
  const phases = json(
    h,
    "['gpp','power','speed','conversion'].map(k=>currentPlan().days.filter(d=>d.phaseKey===k).flatMap(d=>d.rows).filter(r=>r.kind==='strength').map(r=>[r.liftId,r.dose]))",
  );
  assert.notDeepEqual(phases[0], phases[1]);
  assert.ok(new Set(phases.flat().map((r) => r[0])).size >= 4);
});
