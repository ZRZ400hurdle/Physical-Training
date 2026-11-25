"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { setup, json } = require("./training_fixture");
const { harness } = require("./test_harness");
test("all protected movements exist in the compact library and archival IDs remain importable", () => {
  const h = setup();
  assert.ok(h.run("TrainingEngine.CURATED.length") < 80);
  assert.equal(h.run("TrainingEngine.CURATED.every(k=>!!getEx(k))"), true);
  assert.equal(
    h.run(
      "['mid_thigh_pull','mid_thigh_jump','db_deadbug_press','weighted_pushup','barbell_squat_jump','split_quarter_squat','drop_jump','straight_knee_jump'].every(k=>TrainingEngine.CURATED.includes(k))",
    ),
    true,
  );
  h.run(
    "state.available.push('snatch');const backup=validateState(JSON.parse(JSON.stringify(state)));",
  );
  assert.equal(h.run("backup.available.includes('snatch')"), true);
  assert.equal(h.run("backup.plans[0].engineVersion"), 3);
});
test("migration clamps future config, preserves old plans and saves a raw snapshot", () => {
  const old = setup();
  old.run("delete state.schemaVersion;state.cond.perWeek=3;saveStateNow();");
  const raw = old.storage.basketball_snc_workbench_v2;
  const h = harness({ storage: { basketball_snc_workbench_v2: raw } });
  assert.equal(h.run("state.cond.perWeek"), 1);
  assert.equal(h.storage.basketball_snc_workbench_v2_pre_engine3, raw);
  assert.ok(h.run("state.migrationNotices.length") > 0);
});
test("starting midweek never schedules earlier dates or packs three consecutive days", () => {
  const h = setup("state.startDate='2026-12-03';");
  const dates = json(h, "currentPlan().days.map(d=>d.dateStr)");
  assert.ok(dates.every((d) => d >= "2026-12-03"));
  for (let i = 2; i < dates.length; i++)
    assert.ok((new Date(dates[i]) - new Date(dates[i - 2])) / 86400000 !== 2);
});
test("export contains feedback units and rules without touching the plan", () => {
  const h = setup();
  h.run(
    "const before=JSON.stringify(currentPlan());const sheets=planSheets(currentPlan());",
  );
  assert.equal(h.run("JSON.stringify(currentPlan())===before"), true);
  assert.ok(h.run("sheets.some(x=>x.name==='实际负荷与推进')"));
  assert.ok(!h.run("JSON.stringify(sheets)").includes("六次后"));
});

test('training evidence panel includes the registered bibliography without unsupported missing sources',()=>{
 const fs=require('node:fs');const path=require('node:path');const registry=JSON.parse(fs.readFileSync(path.join(__dirname,'../docs/research/training-evidence-2026-11-25.json'),'utf8'));
 const h=setup();assert.equal(h.run('REFERENCES.length'),registry.sources.length);for(const r of registry.sources)assert.ok(h.run('JSON.stringify(REFERENCES)').includes(r.id+' · '+r.title));
});

test("generation preserves older completed and locked plans beyond the old twenty-plan cap", () => {
 const h=setup();
 h.run("const old=currentPlan();old.days[0].status='completed';old.days[1].status='locked';const snapshot=JSON.stringify(old);state.plans=Array.from({length:20},(_,i)=>({...JSON.parse(snapshot),id:'old-'+i}));const beforePlans=JSON.stringify(state.plans);generatePlan();");
 assert.equal(h.run("state.plans.length"),21);
 assert.equal(h.run("JSON.stringify(state.plans.slice(1))===beforePlans"),true);
});
