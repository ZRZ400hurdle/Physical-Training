'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { harness, root } = require('../.workbuddy/test_harness');

function makeTeamHarness() {
  const h = harness();
  h.run(`
    state = defaultState();
    state.coach = { name: '张教练', org: '体能中心' };
    state.students = [
      { id:'s1', name:'弹性前锋', gender:'male', age:20, years:5, skills:'advanced', readiness:'normal',
        specialty:'篮球', position:'前锋', testDate:'2026-11-20',
        height:195, weight:88, squat:120, bench:100, deadlift:130, clean:90, hangClean:86,
        pushpress:75, vj:68, sprint30:4.30, pullup:12, pullupLoad:10, pullupLoadReps:3, schedule:[] },
      { id:'s2', name:'重甲内线', gender:'male', age:22, years:6, skills:'advanced', readiness:'normal',
        specialty:'篮球', position:'中锋', testDate:'2026-11-20',
        height:185, weight:95, squat:200, bench:140, deadlift:260, clean:100, hangClean:95,
        pushpress:85, vj:48, sprint30:4.45, pullup:10, pullupLoad:20, pullupLoadReps:3, schedule:[] },
      { id:'s3', name:'均衡后卫', gender:'male', age:21, years:5, skills:'advanced', readiness:'normal',
        specialty:'篮球', position:'后卫', testDate:'2026-11-20',
        height:190, weight:85, squat:160, bench:100, deadlift:200, clean:105, hangClean:96,
        pushpress:80, vj:58, sprint30:4.15, pullup:14, pullupLoad:30, pullupLoadReps:3, schedule:[] }
    ];
    state.selectedId = 's1';
    state.startDate = '2026-11-30';
    state.phaseWeeks = { gpp:4, power:4, speed:3, conversion:3 };
    state.sessionDays = 5;
  `);
  return h;
}

test('student modal & detail support floor/hang clean split, 60% snatch default, 5D typing, and individualized UI blueprints', () => {
  const h = makeTeamHarness();
  h.run(`renderStudents(); renderAnalysis();`);
  const detail = h.get('#studentDetail').innerHTML;
  assert.match(detail, /地面高翻 1RM/);
  assert.match(detail, /悬垂高翻 1RM/);
  assert.match(detail, /54（默认）/); // 90 * 60%
  assert.match(detail, /五维 24 型体能分型/);
  assert.match(detail, /01 弹性力量赤字型/);
  assert.match(detail, /07 前链伸膝主导型/);
  assert.match(h.get('#analysisArea').innerHTML, /个体化抗阻与周期定制蓝图/);

  // Generate plans for all 3 athletes in UI and verify their resistance structures & blueprints differ
  h.run(`
    state.selectedId = 's1'; generatePlan(); var p1 = currentPlan();
    state.selectedId = 's2'; generatePlan(); var p2 = currentPlan();
    state.selectedId = 's3'; generatePlan(); var p3 = currentPlan();
  `);
  assert.equal(h.run('p1.blueprint.fvMode'), 'force_deficit');
  assert.equal(h.run('p2.blueprint.fvMode'), 'velocity_deficit');
  assert.equal(h.run('p2.blueprint.splitMode'), 'pull_rebalance');
  assert.match(h.get('#planPreview').innerHTML, /个体化定制蓝图/);
  const sig1 = h.run(`p1.days.filter(d=>d.week===1).map(d=>d.sessionType+':'+d.rows.filter(r=>r.liftId).map(r=>r.liftId+'@'+r.dose).join(',')).join('|')`);
  const sig2 = h.run(`p2.days.filter(d=>d.week===1).map(d=>d.sessionType+':'+d.rows.filter(r=>r.liftId).map(r=>r.liftId+'@'+r.dose).join(',')).join('|')`);
  const sig3 = h.run(`p3.days.filter(d=>d.week===1).map(d=>d.sessionType+':'+d.rows.filter(r=>r.liftId).map(r=>r.liftId+'@'+r.dose).join(',')).join('|')`);
  assert.notEqual(sig1, sig2);
  assert.notEqual(sig2, sig3);
  assert.notEqual(sig1, sig3);

  h.run(`state.selectedId = 's1'; openStudentModal('s1'); $('#f_hangClean').value='92'; $('#f_cleanVariant').value='hang'; saveStudent();`);
  assert.equal(h.run('selectedStudent().hangClean'), 92);
  assert.equal(h.run('selectedStudent().cleanVariant'), 'hang');
});

test('plan generation presets cluster 1x15 (15s rest), runs live HR monitor, and regulates next load via HR + RPE', () => {
  const h = makeTeamHarness();
  h.run(`
    state.clusterGen = { lifts: ['push_press_behind_neck','power_clean','hang_power_clean','mid_thigh_pull'], rest: 15 };
    generatePlan();
  `);
  const count = h.run(`currentPlan().days.flatMap(d=>d.rows).filter(r=>r.struct&&r.struct.type==='cluster').length`);
  assert.ok(count > 10);
  assert.match(h.get('#planPreview').innerHTML, /预设群聚1×15/);

  // Open live cluster monitor on first cluster row, simulate HR above personal target (150 bpm) extending rest +5s
  h.run(`
    var p = currentPlan();
    var di = p.days.findIndex(d => d.rows.some(r => r.liftId==='push_press_behind_neck' && r.struct.type==='cluster'));
    var ri = p.days[di].rows.findIndex(r => r.liftId==='push_press_behind_neck');
    openClusterMonitor(di, ri);
    $('#clusterMonHr').value = '168';
    clusterMonDone();
    for(var k=0;k<15;k++) clusterMonTick();
  `);
  assert.equal(h.run('clusterMon.extended'), 1);
  assert.equal(h.run('clusterMon.planned'), 20);
  assert.match(h.get('#clusterMonStatus').textContent, /延长 5 s/);

  // Also verify direct RPE + recHR submission holds/adjusts load and extends next session intraRest
  h.run(`
    $('#rpeStudent').value = 's1';
    fillRpeDays();
    $('#rpeDay').value = String(di);
    syncFeedbackLift();
    $('#rpeLift').value = String(ri);
    syncSelectedFeedback();
    $('#rpeSets').value = '15';
    $('#rpeRepsPerSet').value = '1';
    $('#rpeActual').value = '7.5';
    $('#rpeQuality').value = 'good';
    $('#rpePeakHR').value = '175';
    $('#rpeRecHR').value = '158';
    calcRPE();
  `);
  assert.match(h.get('#rpeResult').innerHTML, /心率/);
  assert.match(h.get('#rpeResult').innerHTML, /下次单次间歇起点 20 s/);
});

test('struct modal custom set×rep edit recalculates mid-thigh pull AND unilateral/main lifts via Prilepin', () => {
  const h = makeTeamHarness();
  h.run(`
    state.available = state.available.filter(k => k !== 'kb_swing');
    selectedStudent().squat = 155;
    generatePlan();
    var p = currentPlan();
    var di = p.days.findIndex(d => d.phaseKey==='gpp' && d.rows.some(r => r.liftId==='mid_thigh_pull'));
    var ri = p.days[di].rows.findIndex(r => r.liftId==='mid_thigh_pull');
    var before3x3 = p.days[di].rows[ri].weight; // 86 * 150% = 129 -> 130 kg
    TrainingEngine.chooseMode(selectedStudent(), p, di, ri, 'custom', { sets: 5, reps: 3 });
    var after5x3 = p.days[di].rows[ri].weight;

    // Also test UI openStructModal + Prilepin traditional edit on power day weighted_step_up (4x4=100kg -> 3x6=90kg)
    var pdi = p.days.findIndex(d => d.phaseKey==='power' && d.sessionType==='lower' && d.rows.some(r => r.liftId==='weighted_step_up'));
    var pri = p.days[pdi].rows.findIndex(r => r.liftId==='weighted_step_up');
    var stepBefore = p.days[pdi].rows[pri].weight;
    openStructModal(pdi);
    var modalHtml = $('#structBody').innerHTML;
    TrainingEngine.editTraditional(selectedStudent(), p.days[pdi], p.days[pdi].rows[pri], 3, 6);
    renderPlan();
    var stepAfter = p.days[pdi].rows[pri].weight;
  `);
  assert.equal(h.run('before3x3'), 130);
  assert.equal(h.run('after5x3'), 122.5); // 129 / 0.9 * 0.85 = 121.8 -> 122.5 kg
  assert.equal(h.run('stepBefore'), 100);
  assert.equal(h.run('stepAfter'), 90);
  assert.match(h.run('modalHtml'), /按普列平表自动换算负荷/);
});

test('Excel export, backup validation (including v7 zip1 state), evidence registry, standalone HTML & offline-platform match', () => {
  const h = makeTeamHarness();
  h.run(`state.clusterGen = { lifts:['clean','mid_thigh_pull'], rest:15 }; generatePlan();`);
  const bytes = h.run(`buildXlsx(planSheets(currentPlan())).length`);
  assert.ok(bytes > 4000);
  const validated = h.run(`validateState(JSON.parse(JSON.stringify(state)))`);
  assert.equal(validated.plans.length, 1);

  // Evidence registry parity
  const registry = JSON.parse(fs.readFileSync(path.join(root, 'docs/research/training-evidence-2026-11-25.json'), 'utf8'));
  assert.equal(h.run('REFERENCES.length'), registry.sources.length);

  // Standalone single-file HTML & clean barbell offline-platform verification
  const html = fs.readFileSync(path.join(root, '篮球体能训练工作台_单文件版.html'), 'utf8');
  for (const name of ['data.js', 'typing.js', 'training.js', 'app.js']) {
    assert.ok(html.includes(fs.readFileSync(path.join(root, name), 'utf8')), name);
  }
  assert.match(html, /data:image\/svg\+xml/);
  assert.doesNotThrow(() => harness({ standalone: true }));

  // Verify local file:// mode renders the clean Desktop App maker button & modal
  const fileHarness = harness({
    standalone: true,
    location: { protocol: 'file:', href: 'file:///D:/专项体能训练工作台_离线版.html', reload() {} }
  });
  assert.match(fileHarness.get('.top-actions').children.map((c) => c.innerHTML || c.textContent).join(' '), /制作桌面应用/);
  fileHarness.run('openOfflineDesktopAppModal();');
  assert.match(fileHarness.document.body.children.map((c) => c.innerHTML).join(' '), /一键前往生成杠铃桌面应用/);

  for (const f of [
    'index.html', 'manifest.webmanifest', 'sw.js', 'offline-pwa.js', 'typing.js',
    'icon.svg', 'icon-192.png', 'icon-512.png', 'favicon.ico', '篮球体能训练工作台_单文件版.html'
  ]) {
    assert.ok(fs.existsSync(path.join(root, 'offline-platform', f)), 'offline-platform/' + f);
  }
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'offline-platform', 'manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.id, './?pwa=barbell-v2');
  assert.ok(manifest.icons.some((i) => i.src === './icon-512.png' && i.type === 'image/png'));

  // Guarantee zero script/installer files (.vbs/.bat/.exe) in offline-platform
  const offlineEntries = fs.readdirSync(path.join(root, 'offline-platform'));
  for (const entry of offlineEntries) {
    assert.doesNotMatch(entry, /\.(vbs|bat|cmd|exe|msi|ps1)$/i);
  }
});
