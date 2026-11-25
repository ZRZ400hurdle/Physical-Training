"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { setup, json } = require("./training_fixture");
test("0-3 legacy conditioning settings clamp to at most one standalone field day per week", () => {
  for (const sessions of [3, 4, 5])
    for (const field of [0, 1, 2, 3]) {
      const h = setup(
        `state.sessionDays=${sessions};state.cond.perWeek=${field};`,
      );
      const days = json(h, "currentPlan().days");
      const weekly = new Map();
      days.forEach((d) => {
        weekly.set(d.week, (weekly.get(d.week) || 0) + (d.condOnly ? 1 : 0));
        if (d.condOnly) {
          assert.ok(
            d.rows.every((r) => r.kind === "conditioning" || r.kind === "core"),
          );
          assert.ok(
            d.rows
              .filter((r) => r.kind === "core")
              .every((r) => ["dead_bug", "side_plank"].includes(r.exerciseId)),
          );
        }
      });
      weekly.forEach((n) => assert.ok(n < 2));
      if (field === 0) assert.ok([...weekly.values()].every((n) => n === 0));
      const dates = days
        .filter((d) => d.condOnly)
        .map((d) => new Date(d.dateStr));
      for (let i = 1; i < dates.length; i++)
        assert.ok(dates[i] - dates[i - 1] > 86400000);
      const weeks = [...new Set(days.map((d) => d.week))];
      weeks.forEach((w) =>
        assert.equal(
          days
            .filter((d) => d.week === w)
            .flatMap((d) => d.rows)
            .filter((r) => r.kind === "metcon").length,
          1,
        ),
      );
    }
});
test("Met each stays in gym sessions and never attaches to a standalone conditioning class", () => {
  const h = setup("state.cond.metcon='each';state.cond.discrete=true;");
  assert.equal(
    h.run(
      "currentPlan().days.every(d=>d.rows.filter(r=>r.kind==='metcon').length===(d.condOnly?0:1))",
    ),
    true,
  );
  assert.ok(
    h.run(
      "currentPlan().days.flatMap(d=>d.rows).some(r=>r.kind==='metcon'&&r.dose.includes('60s'))",
    ),
  );
});
test("dense fixtures reduce/omit extra field work and preserve appropriate strength", () => {
  const h = setup(
    "selectedStudent().matchDates='2026-12-02,2026-12-05,2026-12-09,2026-12-12';",
  );
  assert.equal(
    h.run(
      "currentPlan().days.some(d=>['2026-12-02','2026-12-05','2026-12-09','2026-12-12'].includes(d.dateStr))",
    ),
    false,
  );
  assert.ok(
    h.run(
      "currentPlan().days.some(d=>d.deload&&d.rows.some(r=>r.kind==='strength'))",
    ),
  );
  assert.ok(h.run("currentPlan().warnings.length") > 0);
});
test("indoor bike sessions use seconds rather than fictitious running distances", () => {
  const h = setup("state.cond.venue='indoor';state.cond.focus='speed';");
  for (const d of json(h, "currentPlan().days.filter(d=>d.condOnly)")) {
    assert.ok(d.rows[0].exerciseId !== "interval_run");
    assert.ok(!d.rows[0].dose.includes("20m"));
  }
});
