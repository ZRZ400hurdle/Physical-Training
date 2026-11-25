"use strict";
const { harness } = require("./test_harness");
function setup(extra = "") {
  const h = harness();
  h.run(`state=defaultState();state.startDate='2026-11-30';state.phaseWeeks={gpp:4,power:4,speed:3,conversion:3};
 state.students=[{id:'a',name:'合成运动员',specialty:'篮球',position:'后卫',gender:'male',age:22,years:4,weight:85,height:190,squat:140,bench:100,deadlift:180,clean:90,pushpress:70,jerk:90,snatch:65,testDate:'2026-11-20',skills:'advanced',readiness:'normal',schedule:[],regState:{}}];state.selectedId='a';${extra}generatePlan();`);
  return h;
}
function json(h, code) {
  return JSON.parse(h.run("JSON.stringify(" + code + ")"));
}
module.exports = { setup, json };
