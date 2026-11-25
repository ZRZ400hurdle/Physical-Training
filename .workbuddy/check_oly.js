"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { setup, json } = require("./training_fixture");
test("every phase retains power, jumps and strength in the usual priority order", () => {
  const h = setup();
  for (const d of json(h, "currentPlan().days.filter(d=>!d.condOnly)")) {
    const kinds = d.rows.map((r) => r.kind);
    assert.ok(kinds.includes("power"));
    assert.ok(kinds.includes("plyo"));
    assert.ok(kinds.includes("strength"));
    assert.ok(kinds.indexOf("power") < kinds.indexOf("strength"));
    if (kinds.includes("speed"))
      assert.ok(kinds.indexOf("speed") < kinds.indexOf("power"));
  }
});
test("only the four authorized exercises expose cluster modes; split jerk remains traditional", () => {
  const h = setup("selectedStudent().olyFocus='jerk';");
  assert.deepEqual(json(h, "TrainingEngine.DUAL"), [
    "mid_thigh_pull",
    "power_clean",
    "push_press_behind_neck",
    "power_snatch",
  ]);
  assert.ok(
    h.run(
      "currentPlan().days.some(d=>d.rows.some(r=>r.liftId==='split_jerk'))",
    ),
  );
  assert.equal(
    h.run(
      "currentPlan().days.every(d=>d.rows.every(r=>!r.olySwitch||TrainingEngine.DUAL.includes(r.liftId)))",
    ),
    true,
  );
  assert.equal(
    h.run(
      "currentPlan().days.flatMap(d=>d.rows).filter(r=>r.liftId==='split_jerk').every(r=>r.struct.type==='traditional'&&!r.olySwitch)",
    ),
    true,
  );
});
test("PAPE and French contrast replace the first block and account for all jump components", () => {
  for (const kind of ["pape", "french"]) {
    const h = setup(`selectedStudent().contrastMode='${kind}';`);
    const ds = json(
      h,
      "currentPlan().days.filter(d=>d.rows.some(r=>r.kind==='contrast'))",
    );
    assert.ok(ds.length > 1);
    for (const d of ds) {
      assert.equal(
        d.rows.filter((r) => ["power", "strength", "plyo"].includes(r.kind))
          .length,
        0,
      );
      const r = d.rows.find((r) => r.kind === "contrast");
      assert.equal(r.block.rounds, 2);
      assert.equal(r.block.activities.length, kind === "french" ? 4 : 2);
      assert.deepEqual(r.block.replaces, ["power", "strength", "plyo"]);
    }
  }
});
test("novices and unconfirmed skills receive regressions rather than forced Olympic lifts", () => {
  const h = setup(
    "selectedStudent().skills='basic';selectedStudent().years=0;",
  );
  assert.equal(
    h.run(
      "currentPlan().days.flatMap(d=>d.rows).some(r=>['power_clean','power_snatch','split_jerk','push_press_behind_neck','depth_jump','drop_jump'].includes(r.exerciseId))",
    ),
    false,
  );
  assert.ok(
    h.run("currentPlan().days.some(d=>d.rows.some(r=>r.kind==='power'))"),
  );
});
