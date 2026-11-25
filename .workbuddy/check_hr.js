"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { setup } = require("./training_fixture");
test("heart-rate cue remains individualized but never claims a universal recovery zone", () => {
  const h = setup();
  h.run(
    "selectedStudent().clustermode='manual';selectedStudent().clusterhr=145;",
  );
  assert.equal(h.run("clusterHRInfo(selectedStudent()).target"), 145);
  assert.ok(
    h.run("clusterHRInfo(selectedStudent()).zone").includes("仅为辅助"),
  );
  assert.ok(!h.run("clusterHRInfo(selectedStudent()).zone").includes("错过"));
});
test("rendering and exporting are pure and cannot rewrite locked or completed records", () => {
  const h = setup();
  h.run(
    `const p=currentPlan();p.days[0].status='completed';const before=JSON.stringify(p);renderPlan();planSheets(p);`,
  );
  assert.equal(h.run("JSON.stringify(p)===before"), true);
});
test("HR changes never alter weights or measured tests", () => {
  const h = setup();
  h.run(
    `const before=JSON.stringify(currentPlan().days.map(d=>d.rows.map(r=>r.weight)));selectedStudent().hrpeak=200;selectedStudent().clustermode='peak';renderPlan();`,
  );
  assert.equal(
    h.run(
      "JSON.stringify(currentPlan().days.map(d=>d.rows.map(r=>r.weight)))===before",
    ),
    true,
  );
  assert.equal(h.run("selectedStudent().squat"), 140);
});
