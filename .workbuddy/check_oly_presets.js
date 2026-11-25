"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { setup, json } = require("./training_fixture");
test("four dual-mode lifts support 15 singles and distinct traditional load calibrations", () => {
  for (const lift of [
    "mid_thigh_pull",
    "power_clean",
    "push_press_behind_neck",
    "power_snatch",
  ]) {
    const h = setup();
    h.run(
      `const s=selectedStudent();s.olyPref={['${lift}']:'cluster15'};const cl=TrainingEngine.makeRow(s,'${lift}','power','gpp',false,3,3);s.olyPref['${lift}']='trad3';const tr=TrainingEngine.makeRow(s,'${lift}','power','gpp',false,3,3);`,
    );
    assert.equal(h.run("cl.struct.segments"), 15);
    assert.equal(h.run("cl.struct.reps"), 1);
    assert.equal(h.run("tr.struct.type"), "traditional");
    if (lift !== "mid_thigh_pull")
      assert.notEqual(h.run("cl.weight"), h.run("tr.weight"));
    else assert.equal(h.run("cl.weight"), null);
  }
});
test("preset changes protect completed and locked work and respect the target athlete", () => {
  const h = setup();
  h.run(`const p=currentPlan(),di=p.days.findIndex(d=>d.rows.some(r=>r.olySwitch)),ri=p.days[di].rows.findIndex(r=>r.olySwitch),id=p.days[di].rows[ri].liftId;
 const completed=p.days.find((d,i)=>i>di&&d.rows.some(r=>r.liftId===id));completed.status='completed';const snapshot=JSON.stringify(completed);
 const locked=p.days.find((d,i)=>i>di&&d!==completed&&d.rows.some(r=>r.liftId===id));locked.status='locked';const snapLock=JSON.stringify(locked);
 setOlyPreset(di,ri,'cluster15');`);
  assert.equal(h.run("JSON.stringify(completed)===snapshot"), true);
  assert.equal(h.run("JSON.stringify(locked)===snapLock"), true);
  assert.equal(h.run("p.days[di].rows[ri].struct.segments"), 15);
  h.run("const before=JSON.stringify(p);setOlyPreset(di,ri,'garbage');");
  assert.equal(h.run("JSON.stringify(p)===before"), true);
});
