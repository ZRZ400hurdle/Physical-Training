/* Synthetic sample only; node .workbuddy/sample_week.js */
const { setup, json } = require("./training_fixture");
const h = setup();
for (const d of json(h, "currentPlan().days.filter(d=>d.week===1)")) {
 console.log(d.dateStr, d.title);
 for (const r of d.rows) console.log(" ",r.name, r.dose, r.intensity, r.rest);
}
