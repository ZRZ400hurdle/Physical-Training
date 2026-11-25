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
  assert.equal(h.run("progressionState(selectedStudent(),'back_squat').deltas[0]"), -2.5);
  assert.equal(h.run('JSON.parse(localStorage.getItem(STORE_KEY)).rpeHistory.length'), 1);
});

test('generating B uses B progression and never mutates A', () => {
  const h = setup();
  h.run(`generatePlan();
    const a=selectedStudent();
    const b=Object.assign({},a,{id:'b',name:'运动员 B',regState:{}});
    state.students.push(b);state.selectedId='b';
    Object.assign(progressionState(a,'back_squat'),{startPct:55,currentPct:55});
    Object.assign(progressionState(b,'back_squat'),{startPct:75,currentPct:75});
    const beforeA=JSON.stringify(a);generatePlan();`);
  assert.equal(h.run('JSON.stringify(a)===beforeA'), true);
  assert.equal(h.run("currentPlan().days.flatMap(d=>d.rows).find(r=>r.liftId==='back_squat').pct"), 75);
});

test('HTML in student fields, plan labels and AI welcome remains inert text', () => {
  const h = setup();
  h.run(`const payload='<img src=x onerror="window.reviewXSS=1">';
    selectedStudent().name=payload;selectedStudent().position=payload;
    renderStudents();generatePlan();
    currentPlan().days[0].title=payload;currentPlan().days[0].phaseName=payload;
    currentPlan().days[0].weekday=payload;
    $('#rpeStudent').value='a';renderPlan();fillRpeDays();coachToggle(true);`);
  for (const id of ['#studentList', '#planPreview', '#rpeDay']) {
    assert.ok(!h.get(id).innerHTML.includes('<img'), id);
    assert.ok(h.get(id).innerHTML.includes('&lt;img'), id);
  }
  const message = h.run("coachEl('<img src=x onerror=alert(1)>','ai')");
  assert.equal(message.innerHTML, '');
  assert.ok(message.textContent.startsWith('<img'));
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

test('all training days in the taper window override conditioning and deload', () => {
  for (const sessionDays of [3,4,5]) {
    const h = setup();
    h.run(`state.sessionDays=${sessionDays};state.competitionDate='2026-01-30';generatePlan();
      const taper=currentPlan().days.filter(d=>d.dateStr>='2026-01-20'&&d.dateStr<='2026-01-30');`);
    assert.ok(h.run('taper.length') >= 4);
    assert.equal(h.run('taper.every(d=>d.taperDay && !d.rows.some(r=>r.liftId || r.kind==="cond" || r.kind==="metcon"))'), true);
    assert.ok(h.run('currentPlan().days.some(d=>d.dateStr<"2026-01-20"&&d.rows.some(r=>r.liftId))'));
  }
});

test('sparse RPE entries and explicit zero deltas survive save/load consistently', () => {
  const h = setup();
  h.run(`const s=selectedStudent(), st={type:'traditional',sets:5,reps:5,plus:0};
    progressionPct(s,'back_squat',st,false,false,1);
    recordProgressionRPE(s,'back_squat',3,9,100,-2.5,st,false);`);
  assert.equal(h.run("progressionPct(s,'back_squat',st,false,false,4).pct"), 75);
  h.run(`state=JSON.parse(JSON.stringify(state));
    progressionState(selectedStudent(),'back_squat').deltas=[null,undefined,-2.5];`);
  assert.equal(h.run("progressionPct(selectedStudent(),'back_squat',st,false,false,4).pct"), 75);
  h.run("progressionState(selectedStudent(),'back_squat').deltas=[0];");
  assert.equal(h.run("progressionPct(selectedStudent(),'back_squat',st,false,false,2).pct"), 72.5);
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

test('quarter squat substitution only applies during the conversion phase', () => {
  const h = setup();
  h.run('state.phaseWeeks={gpp:4,power:4,speed:3,conversion:3};generatePlan();');
  assert.equal(h.run("currentPlan().days.some(d=>d.phaseKey!=='conversion' && d.rows.some(r=>r.liftId==='quarter_squat'))"), false);
  assert.ok(h.run("currentPlan().days.some(d=>d.phaseKey==='conversion' && d.rows.some(r=>r.liftId==='quarter_squat'))"));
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

test('AI context uses current athlete, actual dates and most recent past sessions', () => {
  const h = setup();
  h.run(`generatePlan();const p=currentPlan();
    p.days=p.days.slice(0,6).map((d,i)=>Object.assign({},d,{dateStr:toDateInput(addDays(new Date(),i-2)),title:'LESSON_'+i}));`);
  const prompt = h.run('coachSysPrompt()');
  assert.ok(prompt.includes('LESSON_2') && prompt.includes('LESSON_4'));
  assert.ok(!prompt.includes('LESSON_0') && !prompt.includes('LESSON_5'));
  assert.ok(!prompt.includes('当前计划（undefined'));
  h.run('p.days.forEach((d,i)=>d.dateStr=toDateInput(addDays(new Date(),i-10)));');
  const past = h.run('coachSysPrompt()');
  assert.ok(past.includes('LESSON_3') && past.includes('LESSON_5') && !past.includes('LESSON_0'));
  h.run("state.students.push({id:'b',name:'B',schedule:[]});state.selectedId='b';");
  assert.ok(!h.run('coachSysPrompt()').includes('LESSON_'));
});

test('cloud SDK stays unloaded until sending and personal context is opt-in', async () => {
  const h = setup();
  h.run(`generatePlan();selectedStudent().weight=1987;coachToggle(true);`);
  assert.equal(h.document.head.children.length, 0);
  const requests = [];
  h.context.WorkBuddyCloud = { createWorkBuddyCloud() {
    return { llm: { models: { async list() { return [{id:'mock'}]; } },
      chat: { completions: { async *create(request) { requests.push(request); yield {choices:[{delta:{content:'test'}}]}; } } } } };
  } };
  await h.run("coachSend('question one')");
  assert.equal(requests.length, 1);
  assert.ok(!requests[0].messages[0].content.includes('1987kg'));
  assert.ok(!requests[0].messages[0].content.includes('运动员档案：'));
  h.get('#coachShareContext').checked = true;
  h.run('coach.lastSent=0;');
  await h.run("coachSend('question two')");
  assert.ok(requests[1].messages[0].content.includes('1987kg'));
  assert.ok(!requests[1].messages[0].content.includes('运动员 A'));
  assert.equal(requests[1].messages.length, 2); // New context cannot inherit prior messages.
});

test('standalone HTML preserves source scripts and initializes successfully', () => {
  const html = fs.readFileSync(path.join(root, '篮球体能训练工作台_单文件版.html'), 'utf8');
  for (const name of ['data.js','app.js']) assert.ok(html.includes(fs.readFileSync(path.join(root,name),'utf8')));
  assert.doesNotThrow(() => harness({standalone:true}));
});

test('resetting a conversation while the SDK loads prevents a stale cloud request', async () => {
  const h = setup();
  let finishInit;
  let sent = 0;
  h.context.WorkBuddyCloud = { createWorkBuddyCloud() {
    return { llm: { models: { list() { return new Promise(resolve => { finishInit=resolve; }); } },
      chat: { completions: { async *create() { sent++; } } } } };
  } };
  const sending = h.run("coachSend('do not send after reset')");
  await Promise.resolve();
  h.run('resetCoachConversation();');
  finishInit([{id:'mock'}]);
  await sending;
  assert.equal(sent, 0);
  assert.equal(h.run('coach.sending'), false);
});

test('SDK is pinned with SHA-384 integrity and no floating script loads in HTML', () => {
  const h = harness();
  assert.match(h.run('COACH_SDK.src'), /@0\.1\.4-dev\.71e5d1e\.202611161655\//);
  assert.match(h.run('COACH_SDK.integrity'), /^sha384-[A-Za-z0-9+/]{64}$/);
  assert.ok(!fs.readFileSync(path.join(root,'index.html'),'utf8').includes('@dev/'));
});
