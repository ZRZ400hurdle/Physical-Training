'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { harness, root } = require('./test_harness');

function setup() {
  const h = harness();
  h.run(`
    state=defaultState();
    state.students=[{id:'a',name:'运动员 A',gender:'male',age:20,years:3,height:190,
      weight:85,squat:140,bench:100,deadlift:180,clean:100,pushpress:80,jerk:110,
      schedule:[],regState:{}}];
    state.selectedId='a';state.startDate='2026-01-05';
    state.phaseWeeks={gpp:4,power:0,speed:0,conversion:0};
  `);
  return h;
}

test('RPE UI entry saves history and propagates the selected training day', () => {
  const h = setup();
  h.run(`generatePlan();
    $('#rpeStudent').value='a';$('#rpeLift').value='back_squat';
    $('#rpePlanned').value='100';$('#rpeDay').value='0';
    $('#rpeBlock').value='0';$('#rpeStructType').value='traditional';
    $('#rpeSets').value='5';$('#rpeRepsPerSet').value='5';state.rpe.actual=9;
    calcRPE();`);
  assert.equal(h.run('state.rpeHistory.length'), 1);
  assert.equal(h.run("selectedStudent().trainingHistory[0].nextWeight"),95);
  assert.equal(h.run("selectedStudent().squat"),140);
  assert.equal(h.run('JSON.parse(localStorage.getItem(STORE_KEY)).rpeHistory.length'), 1);
});

test('generating B uses B progression and never mutates A', () => {
  const h = setup();
  h.run(`generatePlan();
    const a=selectedStudent();
    const b=Object.assign({},a,{id:'b',name:'运动员 B',regState:{}});
    state.students.push(b);state.selectedId='b';
    b.squat=160; b.regState={back_squat:{est1RM:999}};
    const beforeA=JSON.stringify(a);generatePlan();`);
  assert.equal(h.run('JSON.stringify(a)===beforeA'), true);
  assert.equal(h.run("currentPlan().days.flatMap(d=>d.rows).find(r=>r.liftId==='back_squat').weight"), 115);
});

test('HTML in student fields and plan labels remains inert text', () => {
  const h = setup();
  h.run(`const payload='<img src=x onerror="window.reviewXSS=1">';
    selectedStudent().name=payload;selectedStudent().position=payload;
    renderStudents();generatePlan();
    currentPlan().days[0].title=payload;currentPlan().days[0].phaseName=payload;
    currentPlan().days[0].weekday=payload;
    $('#rpeStudent').value='a';renderPlan();fillRpeDays();`);
  for (const id of ['#studentList', '#planPreview', '#rpeDay']) {
    assert.ok(!h.get(id).innerHTML.includes('<img'), id);
    assert.ok(h.get(id).innerHTML.includes('&lt;img'), id);
  }

});

test('backup validation accepts generated data and rejects malformed nested records', () => {
  const h = setup();
  h.run('generatePlan(); const backup=JSON.parse(JSON.stringify(state));');
  assert.equal(h.run('validateState(backup).plans.length'), 1);
  for (const change of [
    "bad.students[0].weight='<img src=x>'",
    'bad.plans[0].days={}',
    "bad.plans[0].days[0].phaseKey='not-a-phase'",
    'bad.students.push(bad.students[0])',
    'bad.coach=null',
    "bad.phaseWeeks.gpp='<img src=x>'"
  ]) {
    assert.throws(() => h.run(`{const bad=JSON.parse(JSON.stringify(backup));${change};validateState(bad);}`));
  }
  assert.throws(() => h.run(`validateState(JSON.parse('{"students":[],"__proto__":{"polluted":true}}'))`));
  h.run('backup.available=[];backup.equip=[];');
  assert.equal(h.run('validateState(backup).available.length'), 0);
});

test('failed imports preserve both in-memory and persisted data', () => {
  const h = setup();
  h.run('saveStateNow(); const before=JSON.stringify(state);');
  h.run(`importBackup({size:10,content:'{"students":[],"plans":null}'});`);
  assert.equal(h.run('JSON.stringify(state)===before'), true);
  h.run(`localStorage.setItem=function(){throw new Error('quota');};
    importBackup({size:10,content:JSON.stringify({students:[]})});`);
  assert.equal(h.run('JSON.stringify(state)===before'), true);
  assert.equal(h.run('localStorage.getItem(STORE_KEY)===before'), true);
});

test('competition adjustments reduce volume without a ten-day strength ban', () => {
 const h=setup();h.run("state.competitionDate='2026-01-30';generatePlan();");
 assert.equal(h.run("currentPlan().days.some(d=>d.dateStr==='2026-01-30')"),false);
 assert.ok(h.run("currentPlan().days.some(d=>d.dateStr>='2026-01-20'&&d.dateStr<'2026-01-30'&&d.rows.some(r=>r.kind==='strength'))"));
});

test('legacy progression records survive round-trip without driving new planned loads', () => {
 const h=setup();h.run(`selectedStudent().regState={back_squat:{block:0,step:0,est1RM:999,progression:{deltas:[0,null,-2.5],history:[]}}};
 const before=JSON.stringify(selectedStudent().regState);generatePlan();state=validateState(JSON.parse(JSON.stringify(state)));`);
 assert.equal(h.run('JSON.stringify(selectedStudent().regState)===before'),true);
 assert.equal(h.run("currentPlan().days[0].rows.find(r=>r.liftId==='back_squat').weight"),102.5);
});

test('editing a student preserves Olympic preferences', () => {
  const h = setup();
  h.run(`selectedStudent().olyPref={power_clean:'trad5'};openStudentModal('a');saveStudent();`);
  assert.equal(h.run("selectedStudent().olyPref.power_clean"), 'trad5');
});

test('disabled quarter squat is never substituted into a plan', () => {
  const h = setup();
  h.run(`state.available=state.available.filter(id=>id!=='quarter_squat');
    state.phaseWeeks={gpp:0,power:0,speed:0,conversion:4};generatePlan();`);
  assert.equal(h.run("currentPlan().days.some(d=>d.rows.some(r=>r.liftId==='quarter_squat'))"), false);
  assert.ok(h.run("currentPlan().days.some(d=>d.rows.some(r=>r.liftId==='back_squat'))"));
});

test('partial-ROM squats require explicit goals and never borrow full-squat 1RM',()=>{
 const h=setup();h.run("selectedStudent().skills='advanced';selectedStudent().goals='1/4蹲短幅力量';generatePlan();");
 assert.ok(h.run("currentPlan().days.some(d=>d.rows.some(r=>r.liftId==='quarter_squat'))"));
 assert.equal(h.run("currentPlan().days.flatMap(d=>d.rows).filter(r=>r.liftId==='quarter_squat').every(r=>r.weight===null)"),true);
});

test('student deletion removes only their plans/history and persists the result', () => {
  const h = setup();
  h.run(`generatePlan();state.students.push({id:'b',name:'B',schedule:[]});
    state.selectedId='b';generatePlan();
    state.rpeHistory=[{studentId:'a',time:'2026-01-01'},{studentId:'b',time:'2026-01-02'}];
    deleteStudent('a');`);
  assert.equal(h.run('state.students.length'), 1);
  assert.equal(h.run('state.plans.length'), 1);
  assert.equal(h.run('state.rpeHistory.length'), 1);
  assert.equal(h.run('state.rpeHistory[0].studentId'), 'b');
  assert.equal(h.run('JSON.parse(localStorage.getItem(STORE_KEY)).plans[0].studentId'), 'b');
});

test('standalone HTML preserves source scripts and initializes successfully', () => {
  const html = fs.readFileSync(path.join(root, '篮球体能训练工作台_单文件版.html'), 'utf8');
  for (const name of ['data.js','training.js','app.js']) assert.ok(html.includes(fs.readFileSync(path.join(root,name),'utf8')));
  assert.doesNotThrow(() => harness({standalone:true}));
});
