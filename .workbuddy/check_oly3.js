"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { setup, json } = require("./training_fixture");
test("basketball soccer and volleyball produce materially different prescriptions", () => {
  const values = ["篮球", "足球", "排球"].map((s) =>
    json(setup(`selectedStudent().specialty='${s}';`), "currentPlan().days"),
  );
  assert.notDeepEqual(values[0], values[1]);
  assert.notDeepEqual(values[1], values[2]);
  assert.notDeepEqual(values[0], values[2]);
});
test("positions change actual exercise selection and dose rather than merely a label", () => {
  for (const [sport, roles] of [
    ["篮球", ["后卫", "中锋"]],
    ["足球", ["门将", "边锋"]],
    ["排球", ["自由人", "副攻"]],
  ]) {
    const results = roles.map((r) =>
      json(
        setup(
          `selectedStudent().specialty='${sport}';selectedStudent().position='${r}';`,
        ),
        "currentPlan().days.filter(d=>!d.condOnly).map(d=>d.rows.map(r=>[r.exerciseId,r.dose]))",
      ),
    );
    assert.notDeepEqual(...results);
  }
});
test("restrictions exclude painful overhead, deep knee loading and axial lifts", () => {
  for (const [restriction, ids] of [
    [
      "肩痛，避免过顶",
      ["push_press_behind_neck", "split_jerk", "power_snatch", "bench_press"],
    ],
    [
      "膝痛，避免跳",
      ["back_squat", "bulgarian_split_squat", "drop_jump", "depth_jump"],
    ],
    ["腰痛，避免轴向", ["deadlift", "rdl", "back_squat", "power_clean"]],
  ]) {
    const h = setup(`selectedStudent().restrictions='${restriction}';`);
    const scheduled = json(
      h,
      "currentPlan().days.flatMap(d=>d.rows).map(r=>r.exerciseId)",
    );
    ids.forEach((id) => assert.ok(!scheduled.includes(id), id));
  }
});
test("explicit goals and technical jump exposure adjust doses", () => {
  const normal = setup("selectedStudent().specialty='排球';");
  const high = setup(
    "selectedStudent().specialty='排球';selectedStudent().jumpContacts=250;",
  );
  assert.notDeepEqual(
    json(
      normal,
      "currentPlan().days.flatMap(d=>d.rows).filter(r=>r.kind==='plyo').map(r=>r.dose)",
    ),
    json(
      high,
      "currentPlan().days.flatMap(d=>d.rows).filter(r=>r.kind==='plyo').map(r=>r.dose)",
    ),
  );
  const upper = setup("selectedStudent().goals='上肢力量';");
  assert.notDeepEqual(
    json(normal, "currentPlan().days[0].rows.map(r=>r.exerciseId)"),
    json(upper, "currentPlan().days[0].rows.map(r=>r.exerciseId)"),
  );
});

test('isometric adductor support always uses seconds, including additional sport accessories',()=>{
 const h=setup("selectedStudent().specialty='足球';");assert.equal(h.run("currentPlan().days.flatMap(d=>d.rows).filter(r=>r.exerciseId==='copenhagen').every(r=>r.dose.includes('s')&&!r.liftId)"),true);
});
