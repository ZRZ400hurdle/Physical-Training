/* ============================================================
 * app.js — 篮球体能训练工作台 主逻辑 v2
 * ============================================================ */
'use strict';

const STORE_KEY = 'basketball_snc_workbench_v2';
const LEGACY_KEY = 'basketball_snc_workbench_v1';
const MAIN_IDS = ['back_squat','power_clean','deadlift','bench_press','push_press_behind_neck','split_jerk'];
const MAIN_LABEL = { back_squat:'深蹲', power_clean:'高翻', deadlift:'硬拉', bench_press:'卧推', push_press_behind_neck:'颈后急推', split_jerk:'杠铃分腿挺举' };
const WEEKDAYS = ['周日','周一','周二','周三','周四','周五','周六'];

function defaultState(){
  return {
    coach: { name:'', org:'' },
    students: [],
    selectedId: null,
    phaseWeeks: { gpp:4, power:4, speed:3, conversion:3 },
    sessionDays: 4,
    startDate: toDateInput(new Date()),
    competitionDate: '',
    specHours: 10,
    specScheduleText: '',
    plans: [],
    currentPlanId: null,
    rpeHistory: [],
    rpe: { target:8, actual:8, feel:'适中' },
    schemaVersion:3,
    migrationNotices:[],
    cond: { perWeek:1, venue:'both', focus:'auto', metcon:'once', discrete:false },
    deload: { mode:'phase', drop:40 },
    libCat: '全部',
    libKeyword: '',
    libOnlyActive: false,
    equip: EQUIPMENTS.map(function(e){ return e.id; }),
    available: TrainingEngine.CURATED.filter(function(id){ return !!getEx(id); })
  };
}
var pendingRawRecovery=null;
let state = loadState();

/* ---------------- 工具 ---------------- */
function $(s){ return document.querySelector(s); }
function $$(s){ return Array.prototype.slice.call(document.querySelectorAll(s)); }
var _escMap={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
function esc(s){ s=String(s==null?'':s); return (s.indexOf('&')<0&&s.indexOf('<')<0&&s.indexOf('>')<0&&s.indexOf('"')<0&&s.indexOf("'")<0)?s:s.replace(/[&<>"']/g,function(c){return _escMap[c];}); }
/* 备份与本地缓存共用入口：先验证整个候选状态，再允许替换当前数据。 */
function validateState(input){
  function fail(label){ throw new Error('备份数据格式错误：'+label); }
  function object(v,label){ if(!v || typeof v!=='object' || Array.isArray(v)) fail(label); }
  function array(v,label,max){ if(!Array.isArray(v) || v.length>max) fail(label); }
  function text(v,label){ if(typeof v!=='string') fail(label); }
  function numbers(v,keys,label){
    keys.forEach(function(k){
      if(v[k]==null || v[k]==='') return;
      if(typeof v[k]!=='number' || !Number.isFinite(v[k])) fail(label+'.'+k);
    });
  }
  function strings(v,keys,label){ keys.forEach(function(k){ if(v[k]!=null) text(v[k],label+'.'+k); }); }
  function walk(v,depth){
    if(depth>30) fail('嵌套层级过深');
    if(!v || typeof v!=='object') return;
    Object.keys(v).forEach(function(k){
      if(k==='__proto__' || k==='constructor' || k==='prototype') fail('禁止的属性');
      walk(v[k],depth+1);
    });
  }
  function weeks(v){
    object(v,'周期周数');
    PHASE_ORDER.forEach(function(k){ if(!Number.isInteger(v[k]) || v[k]<0 || v[k]>16) fail('周期周数'); });
  }
  function id(v,label){ text(v,label); if(!v || v.length>200) fail(label); }
  function unique(items,label){
    const ids=new Set();
    items.forEach(function(v){ object(v,label); id(v.id,label+' ID'); if(ids.has(v.id)) fail(label+' ID 重复'); ids.add(v.id); });
  }
  function structure(v){
    object(v,'组次');
    if(v.type!=='traditional' && v.type!=='cluster') fail('组次类型');
    numbers(v,['sets','reps','plus','segments','intraRest'],'组次');
    if(!(v.sets>0 && v.reps>0)) fail('组数或次数');
    if(v.pattern!=null){ array(v.pattern,'群聚组模式',100); v.pattern.forEach(function(n){ if(!Number.isFinite(n)||n<=0) fail('群聚组次数'); }); }
  }
  object(input,'根对象'); walk(input,0);
  array(input.students,'学生列表',10000);
  const out=defaultState();
  Object.keys(out).forEach(function(k){ if(Object.prototype.hasOwnProperty.call(input,k)) out[k]=input[k]; });
  if(out.migrationNotices!=null){array(out.migrationNotices,'迁移提示',1000);out.migrationNotices.forEach(function(x){text(x,'迁移提示');});}
  object(out.coach,'教练'); strings(out.coach,['name','org'],'教练');
  weeks(out.phaseWeeks);
  strings(out,['startDate','competitionDate','specScheduleText','libCat','libKeyword'],'设置');
  if(![3,4,5].includes(out.sessionDays)) fail('每周训练次数');
  numbers(out,['specHours'],'设置');
  ['startDate','competitionDate'].forEach(function(k){
    if(k==='competitionDate' && !out[k]) return;
    if(!/^\d{4}-\d{2}-\d{2}$/.test(out[k]) || !Number.isFinite(new Date(out[k]+'T00:00:00').getTime())) fail(k);
  });
  ['cond','deload','rpe'].forEach(function(k){ object(out[k],k); });
  numbers(out.cond,['perWeek'],'体能设置'); numbers(out.deload,['drop'],'减载设置');
  numbers(out.rpe,['target','actual'],'RPE'); strings(out.rpe,['feel'],'RPE');
  ['available','equip'].forEach(function(k){
    array(out[k],k,1000);
    const allowed=new Set((k==='available'?EXERCISES:EQUIPMENTS).map(function(e){return e.id;}));
    out[k].forEach(function(x){ if(!allowed.has(x)) fail(k+' 中存在未知 ID'); });
    out[k]=Array.from(new Set(out[k]));
  });
  if(out.cond.perWeek>1){ out.cond.perWeek=1; out.migrationNotices=(out.migrationNotices||[]).concat('旧设置每周多次专项体能已改为最多1次；已存计划保留，重新生成后生效'); }
  out.schemaVersion=3;
  unique(out.students,'学生');
  out.students.forEach(function(s){
    text(s.name,'学生姓名');
    strings(s,['gender','level','position','specialty','planText','notes','clustermode','olyFocus','goals','restrictions','skills','readiness','matchDates','testDate','contrastMode'],'学生');
    numbers(s,['age','years','height','weight','squat','clean','bench','deadlift','pushpress','jerk','vj','broad','sprint30','agility','pullup','plank','bodyfat','hr','hrmax','hrpeak','clusterhr','clusterpct','snatch','jumpContacts','matchMinutes'],'学生');
    if(s.skills && !['basic','advanced'].includes(s.skills))fail('动作熟练度');
    if(s.readiness && !['normal','fatigued'].includes(s.readiness))fail('恢复状态');
    if(s.contrastMode && !['none','pape','french'].includes(s.contrastMode))fail('对比组模式');
    if(s.level && !['自动','初级','中级','精英'].includes(s.level)) fail('训练水平');
    if(s.schedule!=null){
      array(s.schedule,'专项安排',1000);
      s.schedule.forEach(function(x){ object(x,'专项安排'); strings(x,['day','content','level'],'专项安排'); numbers(x,['minutes'],'专项安排'); });
    }
    if(s.trainingHistory!=null){ array(s.trainingHistory,'完成记录',10000); s.trainingHistory.forEach(function(h){ object(h,'完成记录'); strings(h,['id','exerciseId','mode','unit','date','time','action'],'完成记录'); numbers(h,['weight','reps','sets','rpe','nextWeight','nextReps'],'完成记录'); }); }
    if(s.exerciseHolds!=null){array(s.exerciseHolds,'暂停动作',1000);s.exerciseHolds.forEach(function(k){text(k,'暂停动作');});}
    if(s.exerciseResets!=null){object(s.exerciseResets,'动作恢复时间');Object.values(s.exerciseResets).forEach(function(t){text(t,'动作恢复时间');if(!/^\d{4}-\d{2}-\d{2}T/.test(t)||!Number.isFinite(Date.parse(t)))fail('动作恢复时间');});}
    if(s.excludedExercises!=null){ array(s.excludedExercises,'禁用动作',1000); s.excludedExercises.forEach(function(k){ if(typeof k!=='string') fail('禁用动作'); }); }
    if(s.olyPref!=null){ object(s.olyPref,'奥举偏好'); Object.values(s.olyPref).forEach(function(v){ if(!['cluster15','trad3','trad5'].includes(v)) fail('奥举偏好'); }); }
    if(s.regState!=null){
      object(s.regState,'渐进状态');
      Object.values(s.regState).forEach(function(r){
        object(r,'渐进状态'); numbers(r,['block','step','est1RM','lastWeight'],'渐进状态');
        if(r.block!=null && (!Number.isInteger(r.block)||r.block<0||r.block>3)) fail('阶梯');
        if(r.progression){
          const p=r.progression; object(p,'渐进记录');
          numbers(p,['startPct','currentPct','sessionCount','lastRPE','lastDelta','prilepinMax','topHits','ladderIdx'],'渐进记录');
          array(p.deltas,'渐进增量',10000); p.deltas.forEach(function(d){ if(d!=null && !Number.isFinite(d)) fail('渐进增量'); });
          array(p.history,'渐进历史',10000);
        }
      });
    }
  });
  array(out.plans,'计划列表',1000); unique(out.plans,'计划');
  out.plans.forEach(function(p){
    id(p.studentId,'计划学生 ID'); strings(p,['studentName','createdAt','level','name'],'计划');
    object(p.config,'计划配置'); weeks(p.config.phaseWeeks);
    array(p.days,'训练日',1000);
    if(p.analysis){ object(p.analysis,'诊断'); array(p.analysis.weak,'弱点',1000); array(p.analysis.strong,'优点',1000); }
    p.days.forEach(function(d){
      object(d,'训练日');
      if(!PHASE_ORDER.includes(d.phaseKey)) fail('训练阶段');
      text(d.dateStr,'训练日期');
      strings(d,['weekday','title','phaseName','specialty','emphasis'],'训练日');
      numbers(d,['week','weekInPhase'],'训练日'); array(d.rows,'训练动作',1000);
      d.rows.forEach(function(r){
        object(r,'训练动作'); strings(r,['name','dose','intensity','rest','note','group','g','liftId'],'训练动作');
        if(r.liftId && !EXERCISES.some(function(e){return e.id===r.liftId;})) fail('主项 ID');
        if(r.liftId && !r.struct) fail('主项缺少组次');
        if(r.struct) structure(r.struct);
        numbers(r,['weight','targetRpe','repMin','repMax'],'处方负荷');
        if(r.actual){object(r.actual,'实际完成');numbers(r.actual,['weight','reps','sets','rpe','sessionRpe'],'实际完成');}
        if(r.status && !['planned','completed','locked'].includes(r.status))fail('动作状态');
        numbers(r,['pct','basePct','est1RM','progSession'],'训练动作');
        if(r.alt){ object(r.alt,'升降阶'); array(r.alt.up,'升阶',1000); array(r.alt.down,'降阶',1000); }
      });
    });
  });
  array(out.rpeHistory,'RPE 历史',10000);
  out.rpeHistory.forEach(function(h){
    object(h,'RPE 历史'); id(h.studentId,'RPE 学生 ID'); text(h.time,'RPE 时间');
    strings(h,['time','studentName','lift','struct','feel','action','reason'],'RPE 历史');
    numbers(h,['planned','extra','target','actual','peakHR','hrr','next','pct'],'RPE 历史');
  });
  if(!out.students.some(function(s){return s.id===out.selectedId;})) out.selectedId=out.students.length?out.students[0].id:null;
  if(!out.plans.some(function(p){return p.id===out.currentPlanId;})) out.currentPlanId=out.plans.length?out.plans[0].id:null;
  return out;
}
function loadState(){
  try {
    let raw = localStorage.getItem(STORE_KEY);
    let legacy = false;
    if(!raw){ raw = localStorage.getItem(LEGACY_KEY); legacy = true; }
    if(!raw) return defaultState();
    const s = JSON.parse(raw);
    const merged = validateState(s);
    if(!s.schemaVersion && !localStorage.getItem(STORE_KEY+'_pre_engine3')) localStorage.setItem(STORE_KEY+'_pre_engine3',raw);
    if(legacy){
      merged.available = merged.available.filter(function(k){return !!getEx(k);});
      merged.equip = EQUIPMENTS.map(function(e){ return e.id; });
    }
    return merged;
  } catch(e){ try{const raw=localStorage.getItem(STORE_KEY)||localStorage.getItem(LEGACY_KEY);if(raw)localStorage.setItem(STORE_KEY+'_recovery_'+Date.now(),raw);}catch(ignore){try{pendingRawRecovery=localStorage.getItem(STORE_KEY)||localStorage.getItem(LEGACY_KEY);}catch(unavailable){}} const fallback=defaultState();fallback.migrationNotices=['缓存未通过验证，已尝试保留原始恢复副本；请导出浏览器备份后检查'];return fallback; }
}
function persistState(candidate){
 if(pendingRawRecovery){localStorage.setItem(STORE_KEY+'_recovery',pendingRawRecovery);pendingRawRecovery=null;}
 localStorage.setItem(STORE_KEY,JSON.stringify(candidate));
}
var _saveTimer=null;
function saveState(){
  if(_saveTimer) return;   /* 已有定时器在等待，不重复设置 */
  _saveTimer=setTimeout(function(){
    _saveTimer=null;
    try{ persistState(state); }catch(e){ toast('本地存储写入失败：'+e.message,'err'); }
  },300);
}
function saveStateNow(){   /* 重要操作用：立即写入，不等防抖 */
  if(_saveTimer){ clearTimeout(_saveTimer); _saveTimer=null; }
  try{ persistState(state); return true; }catch(e){ toast('本地存储写入失败：'+e.message,'err'); return false; }
}
function toast(msg,type){
  const el = document.createElement('div');
  el.className = 'toast'+(type?' '+type:'');
  el.textContent = msg;
  $('#toastWrap').appendChild(el);
  setTimeout(function(){ el.style.opacity='0'; el.style.transform='translateX(20px)'; el.style.transition='.25s'; setTimeout(function(){ el.remove(); },260); }, 3400);
}
function getStudent(id){ return state.students.find(function(s){ return s.id===id; }) || null; }
function selectedStudent(){ return getStudent(state.selectedId); }
function uid(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,7); }
function num(v){ const n = parseFloat(v); return Number.isFinite(n)?n:null; }
function toDateInput(d){
  const y=d.getFullYear(), m=('0'+(d.getMonth()+1)).slice(-2), day=('0'+d.getDate()).slice(-2);
  return y+'-'+m+'-'+day;
}
function addDays(d,n){ const x=new Date(d.getTime()); x.setDate(x.getDate()+n); return x; }
function mondayOf(d){ const x=new Date(d.getFullYear(),d.getMonth(),d.getDate()); const w=x.getDay(); return addDays(x, w===0?-6:1-w); }
function fmtDate(d){ return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2); }
function getEx(id){ return EXERCISES.find(function(e){ return e.id===id; }); }
function exName(id){ const e=getEx(id); return e?e.name:id; }
function round25(w){ return Math.round(w/2.5)*2.5; }
function clamp(v,a,b){ return Math.max(a,Math.min(b,v)); }

/* 可用动作池 */
function availableSet(){ return new Set(state.available||[]); }
function activeExercises(){ const set=availableSet(); return EXERCISES.filter(function(e){ return set.has(e.id); }); }
function isAvail(id){ return (state.available||[]).indexOf(id)>=0; }
/* ---------------- 导航 ---------------- */
const VIEW_META = {
  overview:['工作台概览','从档案到逐日计划，一套流程完成'],
  students:['学生档案','录入专项、专项训练安排与体能测试数据'],
  builder:['周期与计划生成','四阶段周期 + 优缺点诊断 + 逐日计划'],
  rpe:['RPE 与自动调节','按实际完成次数、RPE和质量调整同动作负荷'],
  library:['动作库与器械','勾选你能提供的动作，计划只从选中池里生成'],
  refs:['文献与依据','计划生成规则的科学来源']
};
function switchView(v){
  $$('.nav-item').forEach(function(b){ b.classList.toggle('active', b.dataset.view===v); });
  $$('.view').forEach(function(s){ s.classList.toggle('active', s.id==='view-'+v); });
  const meta=VIEW_META[v]||['工作台',''];
  $('#viewTitle').textContent = meta[0];
  $('#viewSub').textContent = meta[1];
  window.scrollTo(0,0);
}
$$('.nav-item').forEach(function(b){ b.addEventListener('click',function(){ switchView(b.dataset.view); }); });
$$('[data-goto]').forEach(function(b){ b.addEventListener('click',function(){ switchView(b.dataset.goto); }); });

/* ---------------- 教练登录 ---------------- */
function showLogin(){
  $('#loginMask').classList.add('on');
  $('#loginName').value = state.coach.name||'';
  $('#loginOrg').value = state.coach.org||'';
  setTimeout(function(){ $('#loginName').focus(); },120);
}
function enterDesk(skip){
  const name = skip ? (state.coach.name||'教练') : ($('#loginName').value||'').trim();
  if(!name){ toast('请填写教练姓名','err'); return; }
  state.coach = { name:name, org: skip?(state.coach.org||''):$('#loginOrg').value.trim() };
  saveState(); renderCoach(); $('#loginMask').classList.remove('on');
  if(!skip) toast('欢迎，'+name+' 教练','ok');
}
function renderCoach(){
  $('#coachName').textContent = state.coach.name||'教练';
  $('#coachOrg').textContent = state.coach.org||'个人训练工作室';
  $('#ovCoach').textContent = (state.coach.name||'教练')+(state.coach.org?' · '+state.coach.org:'');
}
if($('#loginEnter')) $('#loginEnter').addEventListener('click',function(){ enterDesk(false); });
if($('#loginSkip')) $('#loginSkip').addEventListener('click',function(){ enterDesk(true); });
if($('#loginName')) $('#loginName').addEventListener('keydown',function(e){ if(e.key==='Enter') enterDesk(false); });
if($('#switchCoach')) $('#switchCoach').addEventListener('click',showLogin);

/* ---------------- 学生档案 ---------------- */
function studentLevel(s){
  if(!s) return '中级';
  if(s.level && s.level!=='自动') return s.level;
  return ['初级','中级','精英'][TrainingEngine.profile(s).level];
}
function renderStudents(){
  const list = $('#studentList');
  if(!state.students.length){
    list.innerHTML = '<div class="empty" style="grid-column:1/-1"><div class="big">◧</div>还没有学生档案，点击右上角「新建学生」开始。</div>';
  } else {
    list.innerHTML = state.students.map(function(s){
      const ratio = s.weight ? ((num(s.squat)||0)/s.weight).toFixed(2) : '—';
      return '<div class="student-card'+(s.id===state.selectedId?' sel':'')+'" data-id="'+esc(s.id)+'">'+
        '<button class="btn sm danger del" data-del="'+esc(s.id)+'">×</button>'+
        '<h4>'+esc(s.name)+'</h4>'+
        '<div class="meta">'+esc(s.gender==='female'?'女':'男')+' · '+esc(s.age||'—')+' 岁 · '+esc(s.position||s.specialty||'—')+'</div>'+
        '<div class="tags"><span class="tag">体重 '+esc(s.weight||'—')+' kg</span><span class="tag orange">深蹲/体重 '+ratio+'</span>'+
        '<span class="tag purple">'+esc(studentLevel(s))+'</span>'+
        (s.years!==null&&s.years!==undefined?'<span class="tag gray">训练 '+esc(s.years)+' 年</span>':'')+'</div>'+
        '</div>';
    }).join('');
  }
  $('#navStudentCount').textContent = state.students.length;
  $('#stStudents').innerHTML = state.students.length+'<span class="unit">人</span>';
  renderStudentDetail();
  fillHRCal();
}
function renderStudentDetail(){
  const s = selectedStudent();
  const box = $('#studentDetailCard');
  if(!s){ box.style.display='none'; return; }
  box.style.display='block';
  const rows = (s.schedule||[]).map(function(x){ return '<tr><td>'+esc(x.day)+'</td><td>'+esc(x.minutes)+' 分钟</td><td>'+esc(x.content)+'</td><td>'+esc(x.level)+'</td></tr>'; }).join('') || '<tr><td colspan="4" class="muted">未填写专项训练安排</td></tr>';
  const phys = [
    ['深蹲 1RM',s.squat,'kg'],['高翻 1RM',s.clean,'kg'],['卧推 1RM',s.bench,'kg'],['硬拉 1RM',s.deadlift,'kg'],
    ['颈后急推 1RM',s.pushpress,'kg'],['分腿挺举 1RM',s.jerk,'kg'],
    ['纵跳',s.vj,'cm'],['立定跳远',s.broad,'cm'],['30米冲刺',s.sprint30,'s'],['5-10-5折返',s.agility,'s'],
    ['引体向上',s.pullup,'次'],['平板支撑',s.plank,'s'],['体脂',s.bodyfat,'%'],['静息心率',s.hr,'bpm'],
    ['群聚组心率上限',clusterHRInfo(s).target,'bpm']
  ].map(function(p){ return '<div class="stat" style="box-shadow:none"><div class="label">'+p[0]+'</div><div class="value" style="font-size:19px">'+(p[1]!==null&&p[1]!==undefined&&p[1]!==''?esc(p[1]):'—')+'<span class="unit">'+p[2]+'</span></div></div>'; }).join('');
  const regLifts = s.regState ? Object.keys(s.regState).filter(function(k){ return s.regState[k] && s.regState[k].lastWeight; }) : [];
  $('#studentDetail').innerHTML =
    '<div class="flex-wrap" style="margin-bottom:14px"><span class="tag orange">'+esc(s.specialty||'专项')+'</span><span class="tag">'+esc(s.position||'位置未填')+'</span><span class="tag purple">水平：'+esc(studentLevel(s))+'</span><span class="tag gray">身高 '+esc(s.height||'—')+' cm</span><span class="tag gray">体重 '+esc(s.weight||'—')+' kg</span><span class="tag green">训练年限 '+esc(s.years||'—')+' 年</span></div>'+
    '<p class="small"><b>专项训练计划：</b>'+esc(s.planText||'未填写')+'</p>'+
    '<h4 class="small" style="margin:15px 0 7px">专项训练安排与强度</h4>'+
    '<div class="table-wrap" style="max-height:210px"><table><thead><tr><th>星期</th><th>时长</th><th>内容</th><th>强度</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
    '<h4 class="small" style="margin:15px 0 7px">体能测试数据</h4><div class="grid g4">'+phys+'</div>'+
    (regLifts.length?'<h4 class="small" style="margin:15px 0 7px">历史版阶梯记录（不再参与新处方）</h4><div class="flex-wrap">'+regLifts.map(function(k){
      const r=s.regState[k]; const b=AUTO_REG_BLOCKS[clamp(num(r.block)||0,0,3)]||AUTO_REG_BLOCKS[0];
      return '<span class="tag green">'+esc(MAIN_LABEL[k]||k)+'：'+b.id+' 第'+esc((num(r.step)||0)+1)+'/6 档 · '+esc(r.lastWeight)+' kg</span>';
    }).join('')+'</div>':'')+
    (s.notes?'<p class="small" style="margin-top:14px"><b>备注：</b>'+esc(s.notes)+'</p>':'');
}
function addSchedRow(data){
  data = data || {day:'周一',minutes:90,content:'',level:'中等'};
  const tr = document.createElement('tr');
  tr.innerHTML =
    '<td><select class="sc-day"><option>周一</option><option>周二</option><option>周三</option><option>周四</option><option>周五</option><option>周六</option><option>周日</option></select></td>'+
    '<td><input type="number" class="sc-min" min="0" step="15"></td>'+
    '<td><input type="text" class="sc-content" placeholder="技术 / 对抗 / 投篮"></td>'+
    '<td><select class="sc-level"><option>低</option><option>中等</option><option selected>中高</option><option>高</option><option>极高</option></select></td>'+
    '<td><button type="button" class="btn sm danger sc-del">×</button></td>';
  tr.querySelector('.sc-day').value = data.day;
  tr.querySelector('.sc-min').value = data.minutes;
  tr.querySelector('.sc-content').value = data.content||'';
  tr.querySelector('.sc-level').value = data.level;
  tr.querySelector('.sc-del').addEventListener('click',function(){ tr.remove(); });
  $('#schedBody').appendChild(tr);
}
const STUDENT_FIELDS = {
  name:'f_name',gender:'f_gender',age:'f_age',years:'f_years',height:'f_height',weight:'f_weight',
  specialty:'f_specialty',position:'f_position',planText:'f_planText',squat:'f_squat',clean:'f_clean',
  bench:'f_bench',deadlift:'f_deadlift',pushpress:'f_pushpress',jerk:'f_jerk',vj:'f_vj',broad:'f_broad',
  sprint30:'f_sprint30',agility:'f_agility',pullup:'f_pullup',plank:'f_plank',bodyfat:'f_bodyfat',hr:'f_hr',notes:'f_notes',
  hrmax:'f_hrmax',hrpeak:'f_hrpeak',clustermode:'f_clustermode',clusterhr:'f_clusterhr',clusterpct:'f_clusterpct',
  olyFocus:'f_olyFocus',goals:'f_goals',restrictions:'f_restrictions',skills:'f_skills',readiness:'f_readiness',matchDates:'f_matchDates',testDate:'f_testDate',contrastMode:'f_contrastMode',snatch:'f_snatch',jumpContacts:'f_jumpContacts',matchMinutes:'f_matchMinutes'
};
function openStudentModal(id){
  const s = id ? getStudent(id) : null;
  $('#studentModalTitle').textContent = s?'编辑学生档案 — '+s.name:'新建学生档案';
  $('#delStudentBtn').style.display = s?'':'none';
  Object.keys(STUDENT_FIELDS).forEach(function(k){ $('#'+STUDENT_FIELDS[k]).value = s&&s[k]!==null&&s[k]!==undefined ? s[k] : ''; });
  $('#f_gender').value = s?s.gender:'male';
  $('#f_specialty').value = s?s.specialty:'篮球';
  $('#f_level').value = s&&s.level?s.level:'自动';
  $('#f_clustermode').value = s&&s.clustermode?s.clustermode:'default';
  $('#f_clusterhr').value = (s&&s.clusterhr)?s.clusterhr:150;
  $('#f_clusterpct').value = (s&&s.clusterpct)?s.clusterpct:0.89;
  ['skills','readiness','contrastMode'].forEach(function(k){if(!$('#'+STUDENT_FIELDS[k]).value)$('#'+STUDENT_FIELDS[k]).value={skills:'basic',readiness:'normal',contrastMode:'none'}[k];});
  $('#f_olyFocus').value = (s&&s.olyFocus)?s.olyFocus:'auto';
  $('#schedBody').innerHTML='';
  if(s && s.schedule && s.schedule.length) s.schedule.forEach(addSchedRow);
  else { addSchedRow(); addSchedRow({day:'周三',minutes:90,content:'',level:'中等'}); }
  state.editingStudentId = id||null;
  $('#f_resumeHolds').checked=false;$('#holdInfo').textContent=s&&(s.exerciseHolds||[]).length?'已暂停：'+s.exerciseHolds.map(exName).join('、'):'当前无疼痛暂停动作';
  $('#studentMask').classList.add('on');
}
function closeStudentModal(){ $('#studentMask').classList.remove('on'); }
function saveStudent(){
  const before=JSON.stringify(state);
  const name = $('#f_name').value.trim();
  if(!name){ toast('请填写学生姓名','err'); return; }
  const obj = Object.assign({},getStudent(state.editingStudentId)||{}, { id: state.editingStudentId || uid() });
  Object.keys(STUDENT_FIELDS).forEach(function(k){ obj[k] = $('#'+STUDENT_FIELDS[k]).value.trim(); });
  ['age','years','height','weight','squat','clean','bench','deadlift','pushpress','jerk','vj','broad','sprint30','agility','pullup','plank','bodyfat','hr','hrmax','hrpeak','clusterhr','clusterpct','snatch','jumpContacts','matchMinutes'].forEach(function(k){ obj[k] = num(obj[k]); });
  obj.level = $('#f_level').value;
  if($('#f_resumeHolds').checked){obj.exerciseResets=Object.assign({},obj.exerciseResets||{});(obj.exerciseHolds||[]).forEach(function(k){obj.exerciseResets[k]=new Date().toISOString();});obj.exerciseHolds=[];}
  obj.schedule = $$('#schedBody tr').map(function(tr){
    return { day:tr.querySelector('.sc-day').value, minutes:num(tr.querySelector('.sc-min').value)||0,
             content:tr.querySelector('.sc-content').value.trim(), level:tr.querySelector('.sc-level').value };
  }).filter(function(x){ return x.content || x.minutes; });
  if(state.editingStudentId){
    const idx = state.students.findIndex(function(s){ return s.id===state.editingStudentId; });
    obj.regState = state.students[idx].regState || {};
    obj.loadOverrides = state.students[idx].loadOverrides || {};
    obj.olyPref = Object.assign({}, state.students[idx].olyPref || {});
    state.students[idx] = obj;
  } else {
    state.students.push(obj);
    state.selectedId = obj.id;
  }
  if(!saveStateNow()){state=JSON.parse(before);return;} renderStudents(); renderOverview(); fillRpeStudents(); closeStudentModal();
  toast('档案已保存：'+name,'ok');
}
function deleteStudent(id){
  const s = getStudent(id); if(!s) return;
  if(!confirm('确定删除学生「'+s.name+'」及其相关记录？此操作不可撤销。')) return;
  state.students = state.students.filter(function(x){ return x.id!==id; });
  state.plans = state.plans.filter(function(p){ return p.studentId!==id; });
  state.rpeHistory = state.rpeHistory.filter(function(h){ return h.studentId!==id; });
  if(state.selectedId===id) state.selectedId = state.students.length?state.students[0].id:null;
  if(!state.plans.some(function(p){ return p.id===state.currentPlanId; })) state.currentPlanId=state.plans.length?state.plans[0].id:null;
  resetCoachConversation();
  saveStateNow(); renderStudents(); renderOverview(); renderPlan(); renderRpeHistory(); fillRpeStudents(); closeStudentModal(); toast('已删除 '+s.name+' 及其计划、RPE 记录');
}

$('#addStudentBtn').addEventListener('click',function(){ openStudentModal(null); });
$('#closeStudentModal').addEventListener('click',closeStudentModal);
$('#cancelStudentBtn').addEventListener('click',closeStudentModal);
$('#saveStudentBtn').addEventListener('click',saveStudent);
$('#addSchedRow').addEventListener('click',function(){ addSchedRow(); });
$('#delStudentBtn').addEventListener('click',function(){ deleteStudent(state.editingStudentId); });
$('#editSelectedBtn').addEventListener('click',function(){ openStudentModal(state.selectedId); });
$('#delSelectedBtn').addEventListener('click',function(){ deleteStudent(state.selectedId); });
$('#studentList').addEventListener('click',function(e){
  const del = e.target.closest('[data-del]');
  if(del){ e.stopPropagation(); deleteStudent(del.dataset.del); return; }
  const card = e.target.closest('.student-card');
  if(card){ state.selectedId = card.dataset.id; saveState(); renderStudents(); renderOverview(); fillRpeStudents(); toast('已选中 '+selectedStudent().name); }
});

/* ---------------- 周期配置 ---------------- */
function totalWeeks(){ return PHASE_ORDER.reduce(function(a,k){ return a+(state.phaseWeeks[k]||0); },0); }
function renderPhaseConfig(){
  const host = $('#phaseConfigs');
  host.innerHTML = PHASE_ORDER.map(function(k){
    const p=PHASES[k], dose=TrainingEngine.PHASE[k];
    return '<div class="phase-box" style="border-top-color:'+p.color+'">'+
      '<h5><span style="width:8px;height:8px;border-radius:50%;background:'+p.color+'"></span>'+p.name+'</h5>'+
      '<div class="desc">'+p.desc+'</div>'+
      '<div class="small muted">基础力量起点 '+dose.sets+'×'+dose.reps+' · 本动作1RM参考 '+dose.pct+'%；辅项 '+dose.aux[0]+'–'+dose.aux[1]+' 次。功率另行定量，当日以输出和RIR校准。</div>'+
      '<div class="stepper"><button data-phase="'+k+'" data-d="-1">−</button><span class="num">'+state.phaseWeeks[k]+'</span><button data-phase="'+k+'" data-d="1">＋</button><span class="u">周</span></div>'+
      '</div>';
  }).join('');
  $$('.stepper button').forEach(function(b){
    b.addEventListener('click',function(){
      const k=b.dataset.phase, d=parseInt(b.dataset.d,10);
      state.phaseWeeks[k] = Math.max(0, Math.min(16, state.phaseWeeks[k]+d));
      saveState(); renderPhaseConfig(); renderTimelines(); renderOverview(); renderRegTable(); renderCondConfig();
    });
  });
}
const WEEK_PRESETS = {
  12:{ gpp:3, power:4, speed:3, conversion:2 },
  16:{ gpp:4, power:4, speed:4, conversion:4 },
  20:{ gpp:5, power:5, speed:5, conversion:5 },
  24:{ gpp:6, power:6, speed:6, conversion:6 }
};
if($('#weekPresets')) $$('#weekPresets button').forEach(function(b){
  b.addEventListener('click',function(){
    const w=WEEK_PRESETS[b.dataset.weeks];
    if(!w) return;
    state.phaseWeeks=Object.assign({},w);
    saveState(); renderPhaseConfig(); renderTimelines(); renderOverview(); renderRegTable(); renderCondConfig();
    toast('已设为 '+b.dataset.weeks+' 周周期：储备 '+w.gpp+' / 功率 '+w.power+' / 速度力量 '+w.speed+' / 转化 '+w.conversion,'ok');
  });
});
function renderTimelines(){
  [['#builderTimeline'],['#ovTimeline']].forEach(function(a){
    const host=$(a[0]); if(!host) return;
    const tw=totalWeeks();
    host.innerHTML = tw?PHASE_ORDER.filter(function(k){ return state.phaseWeeks[k]>0; }).map(function(k){
      const p=PHASES[k];
      return '<div class="phase-seg" style="background:'+p.color+';flex:'+state.phaseWeeks[k]+'"><span>'+p.name+' '+state.phaseWeeks[k]+'周</span></div>';
    }).join(''):'<div class="phase-seg" style="background:#d7dde6;flex:1;color:#667085"><span>请设置周期周数</span></div>';
  });
  $('#totalWeeksHint').textContent = '总时长 '+totalWeeks()+' 周';
}
function renderOverview(){
  $('#stExercises').innerHTML = state.available.length+'<span class="unit">/ '+EXERCISES.length+'</span>';
  if($('#poolHint')) $('#poolHint').textContent = state.available.length;
  $('#stPlans').innerHTML = state.plans.length+'<span class="unit">份</span>';
  renderTimelines();
  $('#ovPhaseDesc').innerHTML = PHASE_ORDER.map(function(k){
    const p=PHASES[k];
    return '<div class="flex" style="align-items:flex-start"><span style="width:9px;height:9px;border-radius:50%;background:'+p.color+';margin-top:7px;flex:0 0 9px"></span><div><b class="small">'+p.name+'（'+(state.phaseWeeks[k]||0)+' 周）</b><div class="hint">'+p.desc+'</div></div></div>';
  }).join('');
  const s=selectedStudent();
  $('#ovSelected').innerHTML = s ? '<div class="flex-wrap"><span class="tag orange">'+esc(s.name)+'</span><span class="tag">'+esc(s.specialty||'专项')+'</span><span class="tag purple">'+esc(studentLevel(s))+'</span><span class="tag gray">'+esc(s.position||'未填位置')+'</span><span class="tag green">体重 '+esc(s.weight||'—')+' kg</span></div><p class="small" style="margin-top:10px">'+esc(s.planText||'尚未填写专项训练计划')+'</p>' : '尚未选择学生，请到「学生档案」新建或选择。';
  renderCoach();
}

/* ---------------- 优缺点诊断 ---------------- */
function analyzeStudent(s){
 const p=TrainingEngine.profile(s);
 const weak=[{key:p.priority,text:p.focus}].concat(p.warnings.map(function(t){return {key:'profile',text:t};}));
 const strong=['项目 '+(s.specialty||'篮球')+' / 位置 '+(s.position||'待确认')+'；依据训练年限与技术熟练度安排'];
 ['vj','sprint30','agility'].forEach(function(k){if(num(s[k])) strong.push(({vj:'纵跳',sprint30:'30m',agility:'5-10-5折返（不是505）'})[k]+'：'+s[k]+'；同协议复测后判断变化');});
 if((s.exerciseHolds||[]).length)weak.push({key:'holds',text:'疼痛反馈暂停动作：'+s.exerciseHolds.map(exName).join('、')+'；请教练确认恢复后再解除'});
 if(s.goals)weak.push({key:'goal',text:'教练/运动员目标：'+s.goals});
 return {weak:weak,strong:strong,profile:p};
}
function renderAnalysis(){
  const s=selectedStudent();
  if(!s){ $('#analysisArea').innerHTML='<div class="empty"><div class="big">◌</div>请先选择学生</div>'; return null; }
  const a=analyzeStudent(s);
  $('#analysisArea').innerHTML =
    '<div class="flex-wrap" style="margin-bottom:15px"><span class="tag orange">'+esc(s.name)+'</span><span class="tag">'+esc(s.specialty||'篮球')+'</span><span class="tag purple">'+esc(studentLevel(s))+'</span><span class="tag gray">'+esc(s.position||'位置未填')+'</span></div>'+
    '<div class="grid g2">'+
      '<div class="analysis-box weak"><h5 style="color:var(--primary-dark)">◆ 主要弱点</h5><ul>'+a.weak.map(function(w){ return '<li>'+esc(w.text)+'</li>'; }).join('')+'</ul></div>'+
      '<div class="analysis-box strong"><h5 style="color:var(--green)">◆ 现有优点</h5><ul>'+a.strong.map(function(t){ return '<li>'+esc(t)+'</li>'; }).join('')+'</ul></div>'+
    '</div>'+
    '<div class="hint" style="margin-top:13px;line-height:1.8">体测须按同协议、同动作幅度和日期比较；不以跨动作重量比诊断功率缺陷。各周期保留综合素质，通过剂量与侧重变化；辅助项依据RIR和完成记录定重。</div>';
  return a;
}

/* ---------------- 主项 1RM 与阶梯 ---------------- */
function lift1RM(s,key){ return TrainingEngine.measured(s,key); }
function getReg(s,key){
  s.regState = s.regState || {};
  if(!s.regState[key]) s.regState[key] = { block:0, step:0, est1RM:null, lastWeight:null, updated:null };
  return s.regState[key];
}
function liftEst(s,key){ return lift1RM(s,key); }
function clusterPerSet(st){
  if(st && st.pattern && st.pattern.length) return st.pattern.reduce(function(a,b){ return a+b; }, 0);
  return (st.segments||1)*(st.reps||1);
}
function doseText(st, s){
  if(!st) return '';
  /* 奥举：单次课二选一 —— 群聚 1×15（每个之间 15–30 s，按个体心率上限）/ 传统 3×3、3×5 */
  if(st.oly){
    if(st.type==='cluster'){
      if(clusterPerSet(st)===OLY_CLUSTER_TOTAL && (st.reps===1 && !st.pattern))
        return '1 组 × 15 次（每个 1 次）· 每个之间歇 15–30 s，心率 ≤'+clusterHRInfo(s||selectedStudent()).target+' bpm 再上';
      const seg = (st.pattern && st.pattern.length) ? st.pattern.join('+') : (st.segments+'×'+st.reps);
      return st.sets+' 组 × ('+seg+') 次 · 组内 '+st.intraRest+'s';
    }
    return '3 组 × '+st.reps+' 次';
  }
  if(st.type==='cluster'){
    const seg = (st.pattern && st.pattern.length) ? st.pattern.join('+') : (st.segments+'×'+st.reps);
    return st.sets+' 组 × ('+seg+') 次 · 组内 '+st.intraRest+'s';
  }
  return st.sets+' 组 × '+st.reps+(st.plus?('+'+st.plus):'')+' 次';
}
function structReps(st){
  if(!st) return 0;
  return st.type==='cluster' ? st.sets*clusterPerSet(st) : st.sets*(st.reps+(st.plus||0));
}

/* ---------------- 计划生成 ---------------- */
const SLOT_TAGS = { lower:['下肢','蹲','髋'], lower2:['下肢','髋','单侧'], upper:['上肢','推','拉'], upper2:['上肢','拉','稳定'], speed:['速度','灵敏','爆发','弹跳'] };
const COND_VENUE_LABEL = { track:'田径场', indoor:'室内馆', both:'田径场（雨天改室内）' };
const COND_GROUP = '专项体能（田径场 / 能量代谢）';
const CONFIG_COND_GROUP = COND_GROUP;

function condConfig(){
  const c = state.cond || {};
  return {
    perWeek: c.perWeek==null?1:Math.max(0,Math.min(1,c.perWeek)),
    venue: c.venue||'both',
    focus: c.focus||'auto',
    metcon: c.metcon||'once',
    discrete: !!c.discrete
  };
}
const OLY_TAG = '奥举';
const OLY_MAX_REPS = 5;          /* 传统组每组上限 */
const OLY_CLUSTER_TOTAL = 15;    /* 群聚组总量：1 组 15 个单次 */
const OLY_CLUSTER_REST = '15–30 s';
const POWER_MAINS = TrainingEngine.POWER;
const STRENGTH_MAINS = ['back_squat','deadlift','bench_press','front_squat','ohp'];
function isOlyEx(e){ return !!e && TrainingEngine.DUAL.includes(e.id); }
function isOlyKey(k){ return TrainingEngine.DUAL.includes(k); }

/* 群聚间歇：心率仅作为个人恢复提示，不构成生理窗口或统一阈值。 */
const CLUSTER_HR = {
  defaultTarget:150,   /* 大多数人默认约 150 bpm */
  peakRatio:0.89,      /* 恢复目标 = 实测峰值 × 0.89（约待校准经验系数） */
  maxPct:0.78,         /* 无实测峰值、按最大心率推算时：HRmax × 0.78 */
  safeLo:0.72, safeHi:0.90   /* 仅用于旧数据兼容，不作为生理有效区间 */
};
function hrMaxOf(s){
  const m=num(s&&s.hrmax);
  if(m!==null && m>=150 && m<=230) return Math.round(m);       /* 实测优先 */
  const age=num(s&&s.age)||20;
  return Math.round(220-age);                                  /* 220−年龄估算，±10–12 bpm */
}
function hrMaxEstimated(s){ const m=num(s&&s.hrmax); return !(m!==null&&m>=150&&m<=230); }
function hrRestOf(s){ const r=num(s&&s.hr); return (r!==null&&r>=35&&r<=100)?r:60; }
function clusterHRInfo(s){
 s=s||selectedStudent()||{};const hm=hrMaxOf(s),rest=hrRestOf(s),mode=s.clustermode||'default',ratio=clamp(num(s.clusterpct)||.89,.75,.97),peak=num(s.hrpeak);
 let target=mode==='manual'&&num(s.clusterhr)?num(s.clusterhr):mode==='hrmax'?Math.round(hm*.78):peak?Math.round(peak*ratio):150;
 return {target:target,basis:mode==='manual'?'教练校准':peak?'个人峰值×系数（待校准）':'未校准经验提示',pctMax:Math.round(target/hm*100),pctHRR:Math.round((target-rest)/(hm-rest)*100),zone:'心率仅为辅助提示；输出与技术优先，无已验证的统一恢复区间',hrMax:hm,rest:rest,estimated:hrMaxEstimated(s),mode:mode,ratio:ratio,peak:peak};
}
function clusterHRPhrase(s){const i=clusterHRInfo(s);return '个人心率提示 ≤'+i.target+' bpm（'+i.basis+'），仅辅助判断；仍需足够间歇并确认技术/输出恢复';}
function clusterRestText(s){return '单次间15–30s起，可延长；心率参考≤'+clusterHRInfo(s).target+' bpm，输出优先';}
function hrTargetNow(){ return clusterHRInfo(selectedStudent()).target; }
/* 已生成计划也随心率参数实时刷新（不必重新生成） */
function syncClusterHR(day,s){if(!day||!day.rows)return;day.rows.forEach(function(r){if(!r.struct||r.struct.type!=='cluster'||!TrainingEngine.DUAL.includes(r.liftId)||!TrainingEngine.mutable(day,r))return;r.rest=clusterRestText(s);r.hrCue=clusterHRPhrase(s);});}
/* 群聚组：1 组 15 个单次，每个之间按心率决定间歇（15–30 s） */
function olyClusterStruct(){
  return { type:'cluster', sets:1, reps:1, plus:0, segments:OLY_CLUSTER_TOTAL, intraRest:20,
           pattern:null, restText:OLY_CLUSTER_REST, oly:true, preset:'cluster15' };
}
/* 传统组：3×3（高强度）或 3×5（次高强度） */
function olyTraditionalStruct(reps){
  const r = (reps===5)?5:3;
  return { type:'traditional', sets:3, reps:r, plus:0, segments:1, intraRest:0,
           pattern:null, oly:true, preset:(r===5?'trad5':'trad3') };
}
/* 默认推荐：≥87.5% 用 3×3，≥82.5% 用 3×5，其余用群聚 1×15（都可在单次课里改） */
function olyDefaultStruct(pct){
  if(pct>=87.5) return olyTraditionalStruct(3);
  if(pct>=82.5) return olyTraditionalStruct(5);
  return olyClusterStruct();
}
/* ===== 奥举组次偏好（向前传播）：运动员在某次课选了群聚/传统后，
   该主项后续所有训练日默认沿用同一形态，教练可在任意一天切回 ===== */
function getOlyPref(s, key){
  if(!s || !s.olyPref) return null;
  return s.olyPref[key] || null;
}
function setOlyPref(s, key, presetKey){
  if(!s) return;
  s.olyPref = s.olyPref || {};
  s.olyPref[key] = presetKey;
}
/* 按偏好 + 阶段返回奥举组次；无偏好时按阶段默认
   —— 储备期（blockIdx 0–1）群聚 1×15（低负荷练速率、保技术）；
      功率/转化期（blockIdx 2–3）传统 3×3（专项强度）；
      减载周一律传统 3×3（保技术、降负荷）。 */
function olyStructForStudent(s, key, mp, isDeload){
  const pref = getOlyPref(s, key);
  if(pref) return olyPresetStruct(pref);
  if(isDeload) return olyTraditionalStruct(3);
  return (mp.blockIdx<=1) ? olyClusterStruct() : olyTraditionalStruct(3);
}
function olyPresetKey(st){
  if(!st) return 'cluster15';
  if(st.type==='cluster') return 'cluster15';
  return (st.reps>=5)?'trad5':'trad3';
}
function olyPresetLabel(key){
  return key==='trad3'?'传统组 3×3':key==='trad5'?'传统组 3×5':'群聚组 1×15';
}
function olyPresetStruct(key){
  return key==='trad3'?olyTraditionalStruct(3):key==='trad5'?olyTraditionalStruct(5):olyClusterStruct();
}
/* 组次弹窗里奥举三列的只读展示值 */
function olyCols(key){
  if(key!=='trad3' && key!=='trad5') return { sets:1, reps:15, seg:'15×1', rest:'15–30 s · ≤'+hrTargetNow()+' bpm', total:15 };
  const r=(key==='trad5')?5:3;
  return { sets:3, reps:r, seg:'—', rest:'5–6 min', total:3*r };
}

/* ---------------- 减载（deload） ---------------- */
function deloadConfig(){
  const d = state.deload || {};
  return { mode: d.mode||'phase', drop: d.drop==null?40:d.drop };
}
function isDeloadWeek(phaseKey, weekInPhase, phaseWeeks, weekNo){
  const c = deloadConfig();
  if(phaseKey==='conversion' && weekInPhase===phaseWeeks) return true;
  if(c.mode==='none') return false;
  if(c.mode==='auto') return weekNo>1 && weekNo%4===0;
  return phaseWeeks>=4 && weekInPhase===phaseWeeks;
}
/* 测试夹具专用同步路径：只用于规则回归，不从任何 UI 入口暴露。 */
function generatePlanSync(){
 const s=selectedStudent();if(!s){toast('请先选择运动员','err');return;}
 if(totalWeeks()<=0){toast('请设置周期周数','err');return;}
 if(!state.available.length){toast('动作池为空','err');return;}
 if(state.plans.length>=1000){toast('已达1000份计划，请先备份并整理历史计划','err');return;}
 const config={phaseWeeks:state.phaseWeeks,sessionDays:state.sessionDays,startDate:state.startDate,competitionDate:state.competitionDate,specHours:state.specHours,specScheduleText:state.specScheduleText,cond:condConfig(),deload:deloadConfig(),available:state.available,equip:state.equip};
 const result=TrainingEngine.generate(s,config);
 const before=JSON.stringify(state);
 if(!result.days.length){toast('可用日期与比赛冲突，未生成训练日','err');return;}
 const plan=Object.assign(result,{id:uid(),studentId:s.id,studentName:s.name,createdAt:new Date().toLocaleString('zh-CN'),level:studentLevel(s),config:JSON.parse(JSON.stringify(config)),analysis:analyzeStudent(s)});
 plan.days.forEach(function(d){syncClusterHR(d,s);});
 state.plans.unshift(plan);state.currentPlanId=plan.id;
 if(!saveStateNow()){state=JSON.parse(before);return;}renderAnalysis();renderPlan();renderOverview();renderStudents();fillRpeDays();
 toast('已生成 '+plan.days.length+' 个训练日'+(result.warnings.length?'，请查看计划提示':''),'ok');
}

/* 自带模型设置：密钥只存本机 localStorage，不上传任何服务器 */
function renderModelSetup(){
 const hint=$('#modelModeHint');if(!hint||typeof PlannerCloud==='undefined')return;
 const cfg=PlannerCloud.customConfig();
 hint.textContent=cfg?('当前：'+(cfg.label||cfg.modelId)+(cfg.overridden?'（本机覆盖）':'（固定预设）')):'当前：内置云模型';
 if($('#modelBaseUrl'))$('#modelBaseUrl').value=cfg?cfg.baseUrl:'';
 if($('#modelId'))$('#modelId').value=cfg?cfg.modelId:'';
 if($('#modelApiKey'))$('#modelApiKey').value=''; // 不回显密钥
}
function readModelForm(){
 const preset=(typeof PlannerPreset!=='undefined'&&PlannerPreset&&PlannerPreset.PRESET)?PlannerPreset.PRESET:null;
 let apiKey=($('#modelApiKey')||{}).value||'';
 if(!apiKey&&preset)apiKey=preset.apiKey; // 留空 = 用固定预设密钥
 return {
  baseUrl:($('#modelBaseUrl')||{}).value||(preset?preset.baseUrl:''),
  apiKey:apiKey,
  modelId:($('#modelId')||{}).value||(preset?preset.modelId:'')
 };
}
function modelMsg(text,isErr){
 const el=$('#modelTestResult');if(!el)return;
 el.textContent=text;el.style.color=isErr?'var(--danger,#c0392b)':'var(--green,#1e8f4e)';
}
if($('#saveModelBtn'))$('#saveModelBtn').addEventListener('click',function(){
 const c=readModelForm();
 if(!c.baseUrl||!c.apiKey||!c.modelId){modelMsg('请填全接口地址、模型名称和 API Key',true);return;}
 if(typeof PlannerCloud==='undefined'){modelMsg('模型模块未加载，请刷新页面',true);return;}
 PlannerCloud.setCustomConfig(c);
 renderModelSetup();
 const saved=PlannerCloud.customConfig();
 modelMsg(saved?'已保存：之后生成计划将使用你的模型（密钥仅存本机）':'保存失败',!saved);
});
if($('#clearModelBtn'))$('#clearModelBtn').addEventListener('click',function(){
 if(typeof PlannerCloud==='undefined')return;
 PlannerCloud.clearCustomConfig();renderModelSetup();modelMsg('已恢复固定预设（硅基流动 DeepSeek V4.1 Flash）');
});
if($('#testModelBtn'))$('#testModelBtn').addEventListener('click',async function(){
 const c=readModelForm();
 if(!c.baseUrl||!c.apiKey||!c.modelId){modelMsg('请填全接口地址、模型名称和 API Key',true);return;}
 if(typeof PlannerCloud==='undefined'){modelMsg('模型模块未加载，请刷新页面',true);return;}
 const btn=this,old=btn.textContent;btn.disabled=true;btn.textContent='测试中…';modelMsg('正在连接…');
 try{
  const r=await PlannerCloud.testCustom(c);
  const u=r&&r.usage;
  const tail=u?(' · 测试 token：输入 '+(u.prompt_tokens||0)+' / 输出 '+(u.completion_tokens||0)+
   ' / 缓存 '+(((u.prompt_tokens_details&&u.prompt_tokens_details.cached_tokens)||u.prompt_cache_hit_tokens)||0)):'';
  modelMsg('连接成功（模型 '+((r&&r.model)||c.modelId)+'）'+tail);
  renderUsageLog();
 }catch(e){
  modelMsg(((e&&e.message)||'连接失败'),true);
 }finally{btn.disabled=false;btn.textContent=old;}
});

/* 每日生成限额：每个用户每天最多 N 次（N 来自固定预设，默认 3） */
const GEN_QUOTA_STORE='planner_gen_quota_v1';
function todayKey(){ const d=new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); }
function quotaState(){
 const limit=(typeof PlannerPreset!=='undefined'&&PlannerPreset&&PlannerPreset.PRESET)?(PlannerPreset.PRESET.dailyLimit||3):3;
 let q={};try{q=JSON.parse(localStorage.getItem(GEN_QUOTA_STORE)||'{}')||{};}catch(e){}
 if(q.date!==todayKey())q={date:todayKey(),used:0};
 return {date:q.date,used:q.used||0,limit:limit,left:Math.max(0,limit-(q.used||0))};
}
function quotaConsume(){
 const q=quotaState();q.used=q.used+1;
 try{localStorage.setItem(GEN_QUOTA_STORE,JSON.stringify({date:todayKey(),used:q.used}));}catch(e){}
 return q;
}
function renderQuota(){
 const el=$('#quotaHint');if(!el)return;
 const q=quotaState();
 el.textContent='今日 '+q.used+'/'+q.limit+' 次'+(q.left===0?' · 已达上限，次日 00:00 恢复':' · 剩余 '+q.left+' 次');
}
/* 调用消耗明细：token + 估算费用（来自平台 usage，不编造价格） */
function renderUsageLog(){
 const el=$('#usageLog');if(!el||typeof PlannerCloud==='undefined')return;
 const note=$('#modelCostNote');
 if(note){
  const p=(typeof PlannerPreset!=='undefined'&&PlannerPreset&&PlannerPreset.PRESET)?PlannerPreset.PRESET.pricePerMillion:null;
  note.textContent=(p&&p.input!=null&&p.output!=null)?'估算费用按每百万 token 单价计算，仅供估算，以平台账单为准。':'未配置官方单价：费用显示"按平台账单为准"（不编造价格）。token 数来自平台真实 usage。';
 }
 const rows=PlannerCloud.getUsageLog();
 if(!rows.length){el.innerHTML='<div class="hint">尚无调用记录。测试连接或生成计划后显示 token 与费用。</div>';return;}
 el.innerHTML='<table class="usage-table"><thead><tr><th>时间</th><th>阶段</th><th>输入</th><th>输出</th><th>缓存</th><th>合计</th><th>估算费用</th></tr></thead><tbody>'+
  rows.slice(0,10).map(function(r){
   const cost=r.cost==null?'按平台账单为准':'¥'+r.cost.toFixed(6);
   const cached=r.cached?' <span class="cache-hit">命中</span>':'';
   return '<tr><td>'+esc(r.at)+'</td><td>'+esc(r.stage||'—')+'</td><td>'+r.input+'</td><td>'+r.output+'</td><td>'+r.cached+cached+'</td><td>'+r.total+'</td><td>'+cost+'</td></tr>';
  }).join('')+'</tbody></table>';
}

/* 唯一的生成入口：点击「生成逐日计划」直接调用 AI 大模型写计划。
   规则引擎只负责日历、校验与结构适配；失败不回退成规则计划冒充 AI 结果。 */
let genCooldownUntil=0;
function planProgress(text){
 const meta=$('#planMeta'),box=$('#planPreview');
 if(meta) meta.textContent='AI 规划进行中';
 if(box) box.innerHTML='<div class="empty">'+esc(text)+'</div>';
}
async function generatePlan(){
 if(typeof window!=='undefined'&&window.__SYNC_PLAN_TEST__){return generatePlanSync();}
 const usingCustom=typeof PlannerCloud!=='undefined'&&!!PlannerCloud.customConfig();
 const wait=Math.ceil((genCooldownUntil-Date.now())/1000);
 if(wait>0&&!usingCustom){toast('AI 生成触发限流，请 '+wait+' 秒后再试','err');return;}
 const q=quotaState();
 if(q.left<=0){
  toast('今日已达 '+q.limit+' 次生成上限，次日 00:00 自动恢复','err');
  renderQuota();return;
 }
 const s=selectedStudent();if(!s){toast('请先选择运动员','err');return;}
 if(totalWeeks()<=0){toast('请设置周期周数','err');return;}
 if(!state.available.length){toast('动作池为空','err');return;}
 if(state.plans.length>=1000){toast('已达1000份计划，请先备份并整理历史计划','err');return;}
 const config={phaseWeeks:state.phaseWeeks,sessionDays:state.sessionDays,startDate:state.startDate,competitionDate:state.competitionDate,specHours:state.specHours,specScheduleText:state.specScheduleText,cond:condConfig(),deload:deloadConfig(),available:state.available,equip:state.equip};
 const before=JSON.stringify(state);
 let skeleton;
 try{ skeleton=TrainingEngine.generate(s,config); }
 catch(e){ toast('无法生成训练日历：'+(e&&e.message||e),'err'); return; }
 if(!skeleton.days.length){toast('可用日期与比赛冲突，未生成训练日','err');return;}
 if(typeof PlannerBridge==='undefined'){toast('AI 规划模块未加载，请刷新页面','err');return;}
 const btn=$('#genPlanBtn'),oldText=btn.textContent;
 btn.disabled=true;btn.textContent='AI 生成中…';planProgress('正在连接 AI 规划模型…');
 try{
  const result=await PlannerBridge.generate({
   student:s,config:config,skeleton:skeleton,workbench:state,
   onProgress:function(stage,msg){ planProgress(msg); }
  });
  if(!result.ok){
   if(result.code==='RATE_LIMITED') genCooldownUntil=Date.now()+30000;
   toast('AI 生成失败：'+(result.message||result.code||'未知错误'),'err'); renderPlan(); return;
  }
  const plan=Object.assign(result.plan,{
   id:uid(),studentId:s.id,studentName:s.name,
   createdAt:new Date().toLocaleString('zh-CN'),level:studentLevel(s),
   config:JSON.parse(JSON.stringify(config)),analysis:analyzeStudent(s)
  });
  plan.days.forEach(function(d){syncClusterHR(d,s);});
  state.plans.unshift(plan);state.currentPlanId=plan.id;
  if(!saveStateNow()){state=JSON.parse(before);renderPlan();return;}
  quotaConsume();renderQuota();renderUsageLog();
  renderAnalysis();renderPlan();renderOverview();renderStudents();fillRpeDays();
  const reviewCount=(plan.warnings||[]).length;
  toast('AI 已生成 '+plan.days.length+' 个训练日'+(reviewCount?'，'+reviewCount+' 项待复核':''),'ok');
 }catch(e){
  const msg=(e&&e.message)||String(e);
  if(/限流|频繁|额度|429|rate.?limit/i.test(msg)) genCooldownUntil=Date.now()+30000;
  toast('AI 生成失败：'+msg,'err');renderPlan();
 }finally{
  btn.disabled=false;btn.textContent=oldText;
 }
}
function currentPlan(){ return state.plans.find(function(p){ return p.id===state.currentPlanId; })||state.plans[0]||null; }
function renderPlan(){
 const p=currentPlan();if(!p){$('#planPreview').innerHTML='<div class="empty">尚未生成计划</div>';$('#planMeta').textContent='';return;}
 $('#planMeta').textContent=p.studentName+' · '+p.days.length+' 个训练日 · '+p.level+' · '+p.createdAt;
 const warnings=(p.warnings||[]).concat(p.engineVersion===3?[]:['这是历史版计划：原始内容保留；重新生成可使用新版规则']);
 $('#planPreview').innerHTML='<div class="rule-banner">'+esc(TrainingEngine.RULES)+(warnings.length?'<br>'+warnings.map(esc).join('<br>'):'')+'</div>'+p.days.map(function(d,di){
  return '<div class="day-card"><div class="day-head"><div class="t">第'+esc(d.week)+'周 '+esc(d.dateStr)+' '+esc(d.weekday)+' · '+esc(d.title)+' · '+esc(d.phaseName)+'</div><button class="btn sm" data-struct="'+di+'">计划组次</button><button class="btn sm" data-lock="'+di+'">'+(d.status==='locked'?'解除锁定':'锁定本课')+'</button></div><div class="hint">'+esc(d.rationale||'')+'</div><div class="day-body">'+d.rows.map(function(r,ri){
   const mutable=TrainingEngine.mutable(d,r),dual=mutable&&TrainingEngine.DUAL.includes(r.liftId)&&r.olySwitch;
   const modes=dual?'<div class="oly-opts">'+[['cluster15','群聚1×15'],['trad3','传统3×3'],['trad5','传统3×5']].map(function(x){return '<button type="button" class="oly-chip" data-day="'+di+'" data-row="'+ri+'" data-set="'+x[0]+'">'+x[1]+'</button>';}).join('')+'</div>':'';
   const feedback=mutable&&r.liftId?'<button class="btn sm" data-feedback="'+di+'" data-row="'+ri+'">记录实际负荷/反馈</button>':'';
   const alt=r.alt?'<div class="alt-line">↓ '+esc((r.alt.down||[]).join(' / '))+'　↑ '+esc((r.alt.up||[]).join(' / '))+'</div>':'';
   return '<div class="ex-group">'+esc(r.group||r.g||'')+'</div><div class="ex-row"><div class="nm">'+esc(r.name)+modes+alt+feedback+(r.status==='completed'?'<div>已完成：'+esc(r.actual.weight)+' '+esc(r.unit||'kg')+' · '+esc(r.actual.sets)+'×'+esc(r.actual.reps)+' · RPE '+esc(r.actual.rpe)+'</div>':'')+'</div><div>'+esc(r.dose)+'</div><div>'+esc(r.intensity)+'</div><div>'+esc(r.rest)+'</div><div class="ex-cues">'+esc(r.note)+'</div></div>';
  }).join('')+'</div></div>';
 }).join('');
 if(!renderPlan._delegated){renderPlan._delegated=true;$('#planPreview').addEventListener('click',function(ev){
  const t=ev.target;if(!t||!t.closest)return;
  let b=t.closest('[data-struct]');if(b){openStructModal(+b.dataset.struct);return;}
  b=t.closest('[data-set]');if(b){setOlyPreset(+b.dataset.day,+b.dataset.row,b.dataset.set);return;}
  b=t.closest('[data-feedback]');if(b){openFeedback(+b.dataset.feedback,+b.dataset.row);return;}
  b=t.closest('[data-lock]');if(b){const d=currentPlan().days[+b.dataset.lock];d.status=d.status==='locked'?'planned':'locked';saveStateNow();renderPlan();}
 });}
}
/* 奥举主项：单次训练课由运动员自己选 —— 群聚 1×15 / 传统 3×3 / 传统 3×5
   切换后写入该学生的偏好，并从当前日起向前传播到后续所有同主项训练日 */
function setOlyPreset(di,ri,key){
 const p=currentPlan(),d=p&&p.days[di],r=d&&d.rows[ri],s=p&&getStudent(p.studentId);
 if(!r||!TrainingEngine.DUAL.includes(r.liftId)||!r.olySwitch||!TrainingEngine.mutable(d,r)||!['cluster15','trad3','trad5'].includes(key))return;
 const before=JSON.stringify(state);setOlyPref(s,r.liftId,key);
 p.days.forEach(function(day){if(day.dateStr<d.dateStr)return;day.rows.forEach(function(row){
  if(row.liftId!==r.liftId||!row.olySwitch||!TrainingEngine.mutable(day,row))return;
  const replacement=TrainingEngine.makeRow(s,row.liftId,'power',day.phaseKey,day.deload,3,key==='trad5'?5:3);
  Object.assign(row,replacement);syncClusterHR(day,s);
 });});if(!saveStateNow()){state=JSON.parse(before);return;}renderPlan();toast('已调整本次及后续未完成的同动作；按新组次重新校准工作重量','ok');
}
/* 把指定 preset 应用到某一奥举行（改 struct/dose/rest/note 并重算强度） */
function applyOlyStructToRow(row,key,s){
 if(!row||!TrainingEngine.DUAL.includes(row.liftId)||!TrainingEngine.mutable({},row))return;
 s=s||selectedStudent();setOlyPref(s,row.liftId,key);
 Object.assign(row,TrainingEngine.makeRow(s,row.liftId,'power','power',!!row.deload,3,3));
}
/* ★ 形态切换后按「形态」重编渐进序号并统一重算：
   形态与工作量记录保持独立；计划课次本身不会触发负荷增长。 */
function reindexProgSessions(){ /* Future calendar exposures never authorize load increases. */ }

/* ---- 单次训练主项组次设置 ---- */
let structDayIndex = null;
function openStructModal(di){
 const p=currentPlan(),d=p&&p.days[di];if(!d)return;
 structDayIndex=di;$('#structTitle').textContent='调整未完成组次 — '+d.dateStr;
 $('#structBody').innerHTML=d.rows.filter(function(r){return r.liftId&&TrainingEngine.mutable(d,r);}).map(function(r){
  const dual=TrainingEngine.DUAL.includes(r.liftId)&&r.olySwitch;
  return '<tr data-lift="'+esc(r.liftId)+'"><td>'+esc(r.name)+'</td><td>'+(dual?'<select class="st-oly"><option value="trad3"'+(r.struct.reps===3?' selected':'')+'>传统3×3</option><option value="trad5"'+(r.struct.reps===5?' selected':'')+'>传统3×5</option><option value="cluster15"'+(r.struct.type==='cluster'?' selected':'')+'>群聚1×15</option></select>':'传统组')+'</td><td><input type="number" class="st-sets" min="1" max="6" value="'+r.struct.sets+'"></td><td><input type="number" class="st-reps" min="1" max="15" value="'+r.struct.reps+'"></td><td colspan="4">负荷按当日RIR/输出校准</td></tr>';
 }).join('');$('#structMask').classList.add('on');
}
function saveStruct(){
 const p=currentPlan();if(!p||structDayIndex===null)return;
 const day=p.days[structDayIndex],s=getStudent(p.studentId);
 if(day.status==='locked'||day.status==='completed'){toast('本课已锁定或完成','err');return;}
 $$('#structBody tr').forEach(function(tr){const row=day.rows.find(function(r){return r.liftId===tr.dataset.lift;});if(!row||!TrainingEngine.mutable(day,row))return;
  if(TrainingEngine.DUAL.includes(row.liftId)&&row.olySwitch){setOlyPreset(structDayIndex,day.rows.indexOf(row),tr.querySelector('.st-oly').value);return;}
  const sets=clamp(num(tr.querySelector('.st-sets').value)||3,1,6),reps=clamp(num(tr.querySelector('.st-reps').value)||5,1,15);
  Object.assign(row,TrainingEngine.makeRow(s,row.liftId,row.kind||'strength',day.phaseKey,day.deload,sets,reps));
 });saveStateNow();renderPlan();$('#structMask').classList.remove('on');structDayIndex=null;
}
if($('#closeStructModal')) $('#closeStructModal').addEventListener('click',function(){ $('#structMask').classList.remove('on'); });
if($('#cancelStruct')) $('#cancelStruct').addEventListener('click',function(){ $('#structMask').classList.remove('on'); });
if($('#saveStruct')) $('#saveStruct').addEventListener('click',saveStruct);
$('#genPlanBtn').addEventListener('click',generatePlan);
$('#startDate').addEventListener('change',function(){ state.startDate=this.value; saveState(); });
$('#competitionDate').addEventListener('change',function(){ state.competitionDate=this.value; saveState(); if(currentPlan()) renderPlan(); });
$('#sessionDays').addEventListener('change',function(){ state.sessionDays=parseInt(this.value,10); saveState(); });
$('#specHours').addEventListener('change',function(){ state.specHours=num(this.value)||0; saveState(); });
$('#specScheduleText').addEventListener('input',function(){ state.specScheduleText=this.value; saveState(); });

/* ---------------- RPE 与自动调节 ---------------- */
function fillRpeStudents(){
  const sel=$('#rpeStudent');
  sel.innerHTML=state.students.length?state.students.map(function(s){ return '<option value="'+esc(s.id)+'">'+esc(s.name)+'</option>'; }).join(''):'<option value="">请先建立学生档案</option>';
  if(state.selectedId && getStudent(state.selectedId)) sel.value=state.selectedId;
  updateHRmax(); renderRegTable(); fillRpeDays();
}
/* 填充「关联训练日」下拉：列出当前计划所有含主项的训练日 */
function syncFeedbackLift(){
 const p=currentPlan(),d=p&&p.days[Number($('#rpeDay').value)];
 $('#rpeLift').innerHTML=d?d.rows.filter(function(r){return r.liftId&&TrainingEngine.mutable(d,r);}).map(function(r){return '<option value="'+esc(r.liftId)+'">'+esc(r.name)+'</option>';}).join(''):'';
 syncSelectedFeedback();
}
function openFeedback(di,ri){
 const p=currentPlan(),r=p.days[di].rows[ri];
 $('#rpeStudent').value=p.studentId;fillRpeDays();$('#rpeDay').value=String(di);syncFeedbackLift();$('#rpeLift').value=r.liftId;
 $('#rpePlanned').value=r.weight==null?'':r.weight;$('#rpeSets').value=r.struct.type==='cluster'?r.struct.segments:r.struct.sets;$('#rpeRepsPerSet').value=r.struct.reps;
 state.rpe.target=r.targetRpe||8;buildRpeButtons();
 $('#rpeLoadUnit').textContent='实际重量单位：'+(r.unit||TrainingEngine.unit(r.liftId))+'；次数填写各工作组共同完成的最低次数';
 const tab=document.querySelector('[data-view="rpe"]');if(tab)tab.click();
}
function fillRpeDays(){
 const p=currentPlan(),sid=$('#rpeStudent').value;
 $('#rpeDay').innerHTML=p&&p.studentId===sid?p.days.map(function(d,i){return d.rows.some(function(r){return r.liftId&&TrainingEngine.mutable(d,r);})?'<option value="'+i+'">'+esc(d.dateStr+' '+d.title)+'</option>':'';}).join(''):'<option value="">请选对应计划</option>';
 syncFeedbackLift();
}
function buildRpeButtons(){
  $('#targetRpeBtns').innerHTML=[6,7,8,9,10].map(function(v){ return '<button class="rpe-btn'+(state.rpe.target===v?' on':'')+'" disabled aria-label="计划目标RPE '+v+'"><b>'+v+'</b><small>RIR '+(10-v)+'</small></button>'; }).join('');
  $('#actualRpeBtns').innerHTML=[6,7,8,9,10].map(function(v){ return '<button class="rpe-btn'+(state.rpe.actual===v?' on':'')+'" data-a="'+v+'"><b>'+v+'</b><small>RIR '+(10-v)+'</small></button>'; }).join('');
  $('#feelBtns').innerHTML=['轻松','适中','吃力','非常吃力'].map(function(v){ return '<button class="feel-btn'+(state.rpe.feel===v?' on':'')+'" data-f="'+v+'">'+v+'</button>'; }).join('');
  $$('#actualRpeBtns button').forEach(function(b){ b.addEventListener('click',function(){ state.rpe.actual=parseInt(b.dataset.a,10); buildRpeButtons(); }); });
  $$('#feelBtns button').forEach(function(b){ b.addEventListener('click',function(){ state.rpe.feel=b.dataset.f; buildRpeButtons(); }); });
}
function renderRpeTable(){
  $('#rpeTable').innerHTML='<table><thead><tr><th>RPE</th><th>RIR</th>'+RPE_REP_HEADERS.map(function(r){ return '<th>'+r+'次</th>'; }).join('')+'</tr></thead><tbody>'+
    RPE_TABLE.map(function(row){ return '<tr><td><b>'+row.rpe+'</b></td><td>'+row.rir+'</td>'+row.reps.map(function(v){ return '<td>'+v+'%</td>'; }).join('')+'</tr>'; }).join('')+'</tbody></table>';
}
function renderRpeHistory(){
  const tb=$('#rpeHistory tbody');
  if(!state.rpeHistory.length){ tb.innerHTML='<tr><td colspan="13" class="muted center">暂无记录</td></tr>'; return; }
  tb.innerHTML=state.rpeHistory.map(function(h,i){
    const cls=h.pct>0?'up':(h.pct<0?'down':'same');
    const sign=h.pct>0?'+':'';
    return '<tr><td>'+esc(h.time)+'</td><td>'+esc(h.studentName)+'</td><td>'+esc(MAIN_LABEL[h.lift]||exName(h.lift))+'</td><td class="small">'+esc(h.struct||'—')+'</td><td>'+esc(h.planned)+' '+esc(TrainingEngine.unit(h.lift))+'</td>'+
      '<td>'+esc(h.extra==null?'—':h.extra)+'</td><td>'+esc(h.target)+'</td><td>'+esc(h.actual)+'</td><td>'+esc(h.feel)+'</td>'+
      '<td>'+(h.peakHR?esc(h.peakHR)+(h.hrr?' <span class="small muted">('+esc(h.hrr)+'%)</span>':''):'—')+'</td>'+
      '<td class="small">'+esc(h.action||'—')+'</td>'+
      '<td><b>'+esc(h.next)+' '+esc(TrainingEngine.unit(h.lift))+'</b></td><td><span class="delta '+cls+'">'+sign+esc(h.pct)+'%</span></td></tr>';
  }).join('');
}
function rpeStructValue(){
  const type=$('#rpeStructType').value;
  const cluster=type==='cluster';
  return { type:type,
    sets:num($('#rpeSets').value)||1,
    reps:num($('#rpeRepsPerSet').value)||1,
    plus:cluster?0:(num($('#rpePlus').value)||0),
    segments:cluster?(num($('#rpeSegments').value)||1):1,
    intraRest:cluster?(num($('#rpeIntraRest').value)||0):0 };
}
function syncRpeStruct(){
  const type=$('#rpeStructType').value;
  const cluster=type==='cluster';
  $('#rpeSegments').disabled=!cluster;
  $('#rpeIntraRest').disabled=!cluster;
  $('#rpePlus').disabled=cluster;
  $('#rpeTotalReps').value=structReps(rpeStructValue());
}
function updateHRmax(){
  const s=getStudent($('#rpeStudent').value);
  const age=s&&num(s.age)?num(s.age):20;
  $('#rpeHRmax').value=Math.round(208-0.7*age)+' bpm';
  const rs=s&&s.regState?s.regState[$('#rpeLift').value]:null;
  if(rs && $('#rpeBlock')) $('#rpeBlock').value=String(rs.block||0);
  syncExtraTarget();
}
function syncExtraTarget(){if($('#rpeExtraTarget'))$('#rpeExtraTarget').value='完成次数与目标RIR';if($('#rpeLiftHint'))$('#rpeLiftHint').textContent='使用同动作、同幅度、同单位的实际工作组记录；心率不授权加重';}
function expectedHRR(rpe){
  if(rpe<=HR_EXPECTED[0][0]) return HR_EXPECTED[0][1];
  const last=HR_EXPECTED[HR_EXPECTED.length-1];
  if(rpe>=last[0]) return last[1];
  for(let i=0;i<HR_EXPECTED.length-1;i++){
    if(rpe>=HR_EXPECTED[i][0]&&rpe<=HR_EXPECTED[i+1][0]){
      const t=(rpe-HR_EXPECTED[i][0])/(HR_EXPECTED[i+1][0]-HR_EXPECTED[i][0]);
      return Math.round(HR_EXPECTED[i][1]+t*(HR_EXPECTED[i+1][1]-HR_EXPECTED[i][1]));
    }
  }
  return 85;
}
function renderRegTable(){const host=$('#regTable');if(host)host.innerHTML='<div class="hint">辅助项先增加次数，再小幅加重；主项按实际完成度、RPE和训练强度调整。功率动作还需确认输出质量。未来课次不自动加重，实测1RM独立保留。</div>';}
function calcRPE(){
 const p=currentPlan(),s=getStudent($('#rpeStudent').value),di=Number($('#rpeDay').value);
 if(!s||!p||p.studentId!==s.id||!p.days[di]){toast('请选择该运动员的关联训练日','err');return;}
 const ri=p.days[di].rows.findIndex(function(r){return r.liftId===$('#rpeLift').value;});
 const row=p.days[di].rows[ri];if(!row){toast('本课没有该动作','err');return;}
 if(_saveTimer){clearTimeout(_saveTimer);_saveTimer=null;}
 const backup=JSON.stringify(state);
 try{
 const actual={weight:num($('#rpePlanned').value),sets:num($('#rpeSets').value),reps:num($('#rpeRepsPerSet').value),rpe:state.rpe.actual,sessionRpe:num($('#rpeSession').value),intensity:state.rpe.feel==='非常吃力'?'high':$('#rpeIntensity').value,quality:$('#rpeQuality').value==='good'?true:$('#rpeQuality').value==='poor'?false:null,pain:$('#rpeQuality').value==='pain',date:p.days[di].dateStr};
 const h=TrainingEngine.feedback(s,p,di,ri,actual);
 state.rpeHistory.unshift({id:h.id,time:h.time,studentId:s.id,studentName:s.name,lift:row.liftId,planned:h.weight,extra:null,target:row.targetRpe||8,actual:h.rpe,feel:state.rpe.feel,next:h.nextWeight,pct:h.weight?Math.round((h.nextWeight/h.weight-1)*1000)/10:0,action:h.action,struct:TrainingEngine.mode(row.struct),peakHR:num($('#rpePeakHR').value)});
 persistState(state);
 $('#rpeResult').innerHTML='<div class="result-card">'+esc(h.action)+'；下次参考 '+esc(h.nextWeight)+' '+esc(h.unit)+' × '+esc(h.nextReps)+'；更新 '+h.updated+' 条后续同动作记录。实测1RM保留。</div>';
 renderPlan();renderRpeHistory();renderStudents();toast('已保存实际训练反馈','ok');
 }catch(e){state=JSON.parse(backup);toast(e.message,'err');}
}

$('#rpeCalcBtn').addEventListener('click',calcRPE);
$('#rpeResetBtn').addEventListener('click',function(){ $('#rpePlanned').value=''; $('#rpeExtra').value=''; $('#rpePeakHR').value=''; $('#rpeRecHR').value=''; $('#rpeResult').innerHTML=''; state.rpe={target:8,actual:8,feel:'适中'}; buildRpeButtons(); syncRpeStruct(); });
$('#clearRpeHistory').addEventListener('click',function(){ if(confirm('确定清空全部 RPE 调整记录？')){ state.rpeHistory=[]; saveState(); renderRpeHistory(); } });
['#rpeStructType','#rpeSets','#rpeRepsPerSet','#rpePlus','#rpeSegments','#rpeIntraRest'].forEach(function(sel){
  const el=$(sel); if(el){ el.addEventListener('input',syncRpeStruct); el.addEventListener('change',syncRpeStruct); }
});
if($('#rpeStudent')) $('#rpeStudent').addEventListener('change',function(){ updateHRmax(); fillRpeDays(); });
if($('#rpeLift')) $('#rpeLift').addEventListener('change',function(){ updateHRmax(); renderRegTable(); });
if($('#rpeBlock')) $('#rpeBlock').addEventListener('change',function(){ syncExtraTarget(); renderRegTable(); });

/* ---------------- 动作库与器械 ---------------- */
function renderEquip(){
  const host=$('#equipGrid');
  if(!host) return;
  host.innerHTML=EQUIPMENTS.map(function(e){
    const on=(state.equip||[]).indexOf(e.id)>=0;
    return '<label class="chk"><input type="checkbox" class="eq" value="'+e.id+'"'+(on?' checked':'')+'><span>'+esc(e.name)+'</span></label>';
  }).join('');
  $$('#equipGrid .eq').forEach(function(cb){
    cb.addEventListener('change',function(){
      const id=cb.value;
      if(cb.checked){ if(state.equip.indexOf(id)<0) state.equip.push(id); }
      else state.equip=state.equip.filter(function(x){ return x!==id; });
      saveState(); renderEquip(); renderOverview();
    });
  });
  $('#equipCount').textContent='已勾选 '+state.equip.length+' / '+EQUIPMENTS.length+' 类器械';
}
function applyEquipToAvailable(){
  const eq=new Set(state.equip);
  state.available=EXERCISES.filter(function(e){ return TrainingEngine.CURATED.includes(e.id)&&e.equip.every(function(x){ return eq.has(x); }); }).map(function(e){ return e.id; });
  saveState(); renderLibrary(); renderOverview();
  toast('已按器械条件选出 '+state.available.length+' 个动作','ok');
}
function renderLibrary(){
  if(!$('#libCats')) return;
  const cats=['全部','历史归档'].concat(Array.from(new Set(EXERCISES.map(function(e){ return e.cat; }))));
  $('#libCats').innerHTML=cats.map(function(c){ return '<button class="btn sm '+(state.libCat===c?'primary':'')+'" data-c="'+esc(c)+'">'+esc(c)+'</button>'; }).join('');
  $$('#libCats button').forEach(function(b){ b.addEventListener('click',function(){ state.libCat=b.dataset.c; renderLibrary(); }); });
  const kw=(state.libKeyword||'').trim().toLowerCase();
  const avail=new Set(state.available||[]);
  const list=EXERCISES.filter(function(e){
    const catOK=state.libCat==='全部'||e.cat===state.libCat;
    const kwOK=!kw||e.name.toLowerCase().indexOf(kw)>=0||e.tags.join(',').toLowerCase().indexOf(kw)>=0||e.cues.toLowerCase().indexOf(kw)>=0;
    const onlyOK=!state.libOnlyActive||avail.has(e.id);
    return (state.libCat==='历史归档'?!TrainingEngine.CURATED.includes(e.id):TrainingEngine.CURATED.includes(e.id))&&(state.libCat==='历史归档'||catOK)&&kwOK&&onlyOK;
  });
  $('#libCountHint').textContent='显示 '+list.length+' 个 · 已启用 '+state.available.length+'（默认精简 '+TrainingEngine.CURATED.length+'，含历史ID '+EXERCISES.length+'）';
  $('#libTable tbody').innerHTML=list.map(function(e){
    const on=avail.has(e.id);
    const must = TrainingEngine.DUAL.includes(e.id);
    const down=e.down.map(function(id){ return '<span class="alt-tag down">'+esc(exName(id))+'</span>'; }).join('');
    const up=e.up.map(function(id){ return '<span class="alt-tag up">'+esc(exName(id))+'</span>'; }).join('');
    return '<tr class="'+(on?'':'off')+'"><td><label class="chk" style="gap:7px"><input type="checkbox" class="libchk" data-id="'+e.id+'"'+(on?' checked':'')+'><b>'+esc(e.name)+'</b></label>'+
      (must?'<span class="tag" style="background:#fff4e0;color:#b26a00;margin-left:5px">保留功率动作</span>':'')+'</td>'+
      '<td><span class="tag '+(e.main?'orange':'gray')+'">'+esc(e.cat)+'</span></td>'+
      '<td>'+e.tags.map(function(t){ return '<span class="tag">'+esc(t)+'</span>'; }).join('')+'</td>'+
      '<td class="small muted">'+e.equip.map(function(q){ return esc(EQUIP_LABEL[q]||q); }).join(' / ')+'</td>'+
      '<td class="small">'+(down||'<span class="muted">—</span>')+'</td>'+
      '<td class="small">'+(up||'<span class="muted">—</span>')+'</td>'+
      '<td class="small muted">'+esc(e.cues)+'</td></tr>';
  }).join('')||'<tr><td colspan="7" class="center muted">没有匹配的动作</td></tr>';
  $$('#libTable .libchk').forEach(function(cb){
    cb.addEventListener('change',function(){
      const id=cb.dataset.id;
      if(cb.checked){ if(state.available.indexOf(id)<0) state.available.push(id); }
      else{
        state.available=state.available.filter(function(x){ return x!==id; });
        if(TrainingEngine.DUAL.includes(id)) toast(exName(id)+' 是保留功率动作主项——取消后计划不会排它；若器械具备，之后生成计划会尊重取消勾选','err');
      }
      saveState(); renderLibrary(); renderOverview(); renderStats();
    });
  });
  $('#navLibCount').textContent=TrainingEngine.CURATED.length;
  renderStats();
}
function renderStats(){
  const el=$('#libStats');
  if(!el) return;
  const avail=new Set(state.available||[]);
  const plyo=EXERCISES.filter(function(e){ return e.tags.indexOf('增强式')>=0&&avail.has(e.id); }).length;
  const speed=EXERCISES.filter(function(e){ return e.cat==='速度灵敏'&&avail.has(e.id); }).length;
  const main=EXERCISES.filter(function(e){ return e.main&&avail.has(e.id); }).length;
  el.innerHTML='<span class="tag orange">主项 '+main+'/6</span><span class="tag purple">增强式 '+plyo+'</span><span class="tag">速度灵敏 '+speed+'</span><span class="tag green">总计 '+avail.size+'</span>';
}
if($('#libSearch')) $('#libSearch').addEventListener('input',function(){ state.libKeyword=this.value; renderLibrary(); });
if($('#libOnlyActive')) $('#libOnlyActive').addEventListener('change',function(){ state.libOnlyActive=this.checked; renderLibrary(); });
if($('#selAllLib')) $('#selAllLib').addEventListener('click',function(){ state.available=TrainingEngine.CURATED.filter(function(k){return !!getEx(k);}); saveState(); renderLibrary(); renderOverview(); toast('已启用全部动作','ok'); });
if($('#selNoneLib')) $('#selNoneLib').addEventListener('click',function(){ if(!confirm('清空动作池后无法生成计划，确定？')) return; state.available=[]; saveState(); renderLibrary(); renderOverview(); });
if($('#applyEquip')) $('#applyEquip').addEventListener('click',applyEquipToAvailable);
if($('#equipAll')) $('#equipAll').addEventListener('click',function(){ state.equip=EQUIPMENTS.map(function(e){ return e.id; }); saveState(); renderEquip(); });
if($('#equipNone')) $('#equipNone').addEventListener('click',function(){ state.equip=['body','track']; saveState(); renderEquip(); });

/* ---------------- 体能课配置（已并入训练日） ---------------- */
function renderCondConfig(){
 const c=condConfig();['perWeek','venue','focus','metcon','discrete'].forEach(function(k){const id={perWeek:'condPerWeek',venue:'condVenue',focus:'condFocus',metcon:'condMetcon',discrete:'condDiscrete'}[k];const el=$('#'+id);if(el){if(k==='discrete')el.checked=c[k];else el.value=String(c[k]);}});
 const d=deloadConfig();$('#deloadMode').value=d.mode;$('#deloadDrop').value=d.drop;
 $('#condHint').textContent='每周最多1次独立专项体能；比赛密集时可取消。课后仅无器械核心。Met在抗阻课末尾，分站循环不增加额外训练日。';
 $('#deloadHint').textContent='阶段末或每4周按设置降量；比赛前后2天及疲劳时额外降量，保留低量功率与力量。减载百分比调整组数，不代表所有动作统一减重。';
}
function bindCondInputs(){
  const upd=function(){
    state.cond={
      perWeek: parseInt($("#condPerWeek").value,10)||0,
      venue: $("#condVenue").value,
      focus: $("#condFocus").value,
      metcon: $("#condMetcon").value,
      discrete: !!$("#condDiscrete").checked
    };
    saveState(); renderCondConfig();
  };
  ["#condPerWeek","#condVenue","#condFocus","#condMetcon","#condDiscrete"].forEach(function(sel){
    const el=$(sel); if(!el) return;
    el.addEventListener("change",upd);
  });
  const updDeload=function(){
    state.deload={ mode:$("#deloadMode").value, drop:parseInt($("#deloadDrop").value,10)||40 };
    saveState(); renderCondConfig();
  };
  ["#deloadMode","#deloadDrop"].forEach(function(sel){
    const el=$(sel); if(!el) return;
    el.addEventListener("change",updDeload);
  });
}

/* ---------------- 文献 ---------------- */
function renderRefs(){
 $('#refList').innerHTML=REFERENCES.map(function(r,i){return '<div class="ref-item"><div class="t">'+(i+1)+'. '+esc(r.t)+'</div><div class="k">'+esc(r.k)+'</div></div>';}).join('')+'<div class="hint">'+esc(TrainingEngine.RULES)+' 具体百分比、组次、比赛间隔与1×15是可调整的教练/产品默认值，不是研究证明的普适最优值。</div>';
}

/* ---------------- Excel 导出（无第三方依赖） ---------------- */
const CRC_TABLE=(function(){
  const t=new Uint32Array(256);
  for(let n=0;n<256;n++){ let c=n; for(let k=0;k<8;k++) c=(c&1)?(0xEDB88320^(c>>>1)):(c>>>1); t[n]=c>>>0; }
  return t;
})();
function crc32(u8){ let c=0xFFFFFFFF; for(let i=0;i<u8.length;i++) c=CRC_TABLE[(c^u8[i])&0xFF]^(c>>>8); return (c^0xFFFFFFFF)>>>0; }
function enc(s){ return new TextEncoder().encode(s); }
function zipFiles(files){
  const encText=new TextEncoder();
  const chunks=[]; const central=[]; let offset=0;
  const date=new Date();
  const dosTime=((date.getHours()&31)<<11)|((date.getMinutes()&63)<<5)|((date.getSeconds()/2)&31);
  const dosDate=(((date.getFullYear()-1980)&127)<<9)|(((date.getMonth()+1)&15)<<5)|(date.getDate()&31);
  files.forEach(function(f){
    const nameBytes=encText.encode(f.name);
    const data=f.data instanceof Uint8Array?f.data:encText.encode(f.data);
    const crc=crc32(data);
    const local=new Uint8Array(30+nameBytes.length);
    const lv=new DataView(local.buffer);
    lv.setUint32(0,0x04034b50,true); lv.setUint16(4,20,true); lv.setUint16(6,0,true); lv.setUint16(8,0,true);
    lv.setUint16(10,dosTime,true); lv.setUint16(12,dosDate,true); lv.setUint32(14,crc,true);
    lv.setUint32(18,data.length,true); lv.setUint32(22,data.length,true);
    lv.setUint16(26,nameBytes.length,true); lv.setUint16(28,0,true);
    local.set(nameBytes,30);
    chunks.push(local,data);
    const cd=new Uint8Array(46+nameBytes.length); const cv=new DataView(cd.buffer);
    cv.setUint32(0,0x02014b50,true); cv.setUint16(4,20,true); cv.setUint16(6,20,true);
    cv.setUint16(8,0,true); cv.setUint16(10,0,true); cv.setUint16(12,dosTime,true); cv.setUint16(14,dosDate,true);
    cv.setUint32(16,crc,true); cv.setUint32(20,data.length,true); cv.setUint32(24,data.length,true);
    cv.setUint16(28,nameBytes.length,true); cv.setUint16(30,0,true); cv.setUint16(32,0,true);
    cv.setUint16(34,0,true); cv.setUint16(36,0,true); cv.setUint32(38,0,true); cv.setUint32(42,offset,true);
    cd.set(nameBytes,46); central.push(cd);
    offset+=local.length+data.length;
  });
  const cdSize=central.reduce(function(a,b){ return a+b.length; },0);
  const eocd=new Uint8Array(22); const ev=new DataView(eocd.buffer);
  ev.setUint32(0,0x06054b50,true); ev.setUint16(4,0,true); ev.setUint16(6,0,true);
  ev.setUint16(8,files.length,true); ev.setUint16(10,files.length,true);
  ev.setUint32(12,cdSize,true); ev.setUint32(16,offset,true); ev.setUint16(20,0,true);
  const all=chunks.concat(central,[eocd]);
  const total=all.reduce(function(a,b){ return a+b.length; },0);
  const out=new Uint8Array(total); let pos=0;
  all.forEach(function(b){ out.set(b,pos); pos+=b.length; });
  return out;
}
function xmlEsc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,''); }
function colLetter(n){ let s=''; while(n>0){ const m=(n-1)%26; s=String.fromCharCode(65+m)+s; n=Math.floor((n-1)/26); } return s; }
function sheetXml(sheet){
  const widths=sheet.widths||[];
  const cols='<cols>'+widths.map(function(w,i){ return '<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>'; }).join('')+'</cols>';
  const rows=sheet.rows.map(function(row,ri){
    const cells=row.map(function(v,ci){
      const ref=colLetter(ci+1)+(ri+1);
      const style=(ri===0?1:(v&&v.__title?2:0));
      if(v&&v.__title) return '<c r="'+ref+'" s="2" t="inlineStr"><is><t>'+xmlEsc(v.__title)+'</t></is></c>';
      if(typeof v==='number' && isFinite(v)) return '<c r="'+ref+'" s="'+style+'"><v>'+v+'</v></c>';
      return '<c r="'+ref+'" s="'+style+'" t="inlineStr"><is><t xml:space="preserve">'+xmlEsc(v)+'</t></is></c>';
    }).join('');
    return '<row r="'+(ri+1)+'">'+cells+'</row>';
  }).join('');
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+cols+'<sheetData>'+rows+'</sheetData></worksheet>';
}
function buildXlsx(sheets){
  const files=[];
  const n=sheets.length;
  const contentTypes='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
    '<Default Extension="xml" ContentType="application/xml"/>'+
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+
    sheets.map(function(_,i){ return '<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('')+
    '</Types>';
  const rootRels='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'+
    '</Relationships>';
  const wb='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'+
    sheets.map(function(s,i){ return '<sheet name="'+xmlEsc(s.name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>'; }).join('')+
    '</sheets></workbook>';
  const wbRels='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
    sheets.map(function(_,i){ return '<Relationship Id="rId'+(i+1)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>'; }).join('')+
    '<Relationship Id="rId'+(n+1)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'+
    '</Relationships>';
  const styles='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+
    '<fonts count="3"><font><sz val="11"/><color rgb="FF172033"/><name val="Calibri"/></font>'+
    '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>'+
    '<font><b/><sz val="14"/><color rgb="FFFF6B35"/><name val="Calibri"/></font></fonts>'+
    '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'+
    '<fill><patternFill patternType="solid"><fgColor rgb="FFFF6B35"/><bgColor indexed="64"/></patternFill></fill></fills>'+
    '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>'+
    '<border><left style="thin"><color rgb="FFE3E8F0"/></left><right style="thin"><color rgb="FFE3E8F0"/></right>'+
    '<top style="thin"><color rgb="FFE3E8F0"/></top><bottom style="thin"><color rgb="FFE3E8F0"/></bottom><diagonal/></border></borders>'+
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'+
    '<cellXfs count="3">'+
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>'+
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" horizontal="center" wrapText="1"/></xf>'+
    '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf>'+
    '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  files.push({name:'[Content_Types].xml',data:contentTypes});
  files.push({name:'_rels/.rels',data:rootRels});
  files.push({name:'xl/workbook.xml',data:wb});
  files.push({name:'xl/_rels/workbook.xml.rels',data:wbRels});
  files.push({name:'xl/styles.xml',data:styles});
  sheets.forEach(function(s,i){ files.push({name:'xl/worksheets/sheet'+(i+1)+'.xml',data:sheetXml(s)}); });
  return zipFiles(files);
}
function downloadXlsx(sheets,filename){
  try{
    const bytes=buildXlsx(sheets);
    const blob=new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
    const url=URL.createObjectURL(blob);
    const a=document.createElement('a'); a.href=url; a.download=filename; document.body.appendChild(a); a.click();
    setTimeout(function(){ URL.revokeObjectURL(url); a.remove(); },1500);
    toast('Excel 已导出：'+filename,'ok');
  }catch(e){ toast('导出失败：'+e.message,'err'); console.error(e); }
}
function planSheets(p){
 const s=getStudent(p.studentId)||{};
 const overview=[[{__title:'专项体能训练 · 周期化计划'}],['运动员',p.studentName,'专项',s.specialty||'篮球','位置',s.position||'—'],['教练',state.coach.name||'—','生成时间',p.createdAt],['引擎版本',p.engineVersion||'历史版'],['规则',TrainingEngine.RULES],['专项侧重',p.profile?p.profile.focus:'历史记录'],['负荷原则','本动作实测1RM或同动作完成历史；无数据则逐级试重至目标RIR，不折算其他动作。辅助项先加次数再加重量；功率输出下降即停。'],['群聚心率',clusterHRPhrase(s)],['限制',s.restrictions||s.notes||'—']];
 (p.warnings||[]).forEach(function(w){overview.push(['提示',w]);});
 const daily=[['阶段','周','日期','主题','板块','动作','组次','强度/重量','单位','间歇','依据/要点','状态','实际重量','实际组数','实际最低次数','实际RPE','负荷来源','排课理由']];
 p.days.forEach(function(d){d.rows.forEach(function(r){daily.push([d.phaseName,d.week,d.dateStr,d.title,r.group||r.g,r.name,r.dose,r.intensity,r.unit||'—',r.rest,r.note,r.status||'planned',r.actual?r.actual.weight:'',r.actual?r.actual.sets:'',r.actual?r.actual.reps:'',r.actual?r.actual.rpe:'',r.source||'',d.rationale||'']);});});
 const progress=[['时间','动作','重量','单位','组数','次数','RPE','下次重量','下次次数','处理']];
 (s.trainingHistory||[]).forEach(function(h){progress.push([h.time,exName(h.exerciseId),h.weight,h.unit,h.sets,h.reps,h.rpe,h.nextWeight,h.nextReps,h.action]);});
 const refs=[['文献 / 实践依据','可支持内容及边界']].concat(REFERENCES.map(function(r){return [r.t,r.k];}));
 return [{name:'计划总览',rows:overview,widths:[18,80,18,28,12,22]},{name:'逐日计划',rows:daily,widths:[16,7,14,30,20,26,24,30,16,25,70,14,12,12,12,12,48,65]},{name:'实际负荷与推进',rows:progress,widths:[26,28,12,16,10,10,10,14,14,55]},{name:'文献依据',rows:refs,widths:[80,100]}];
}
function exportPlan(){
  const p=currentPlan();
  if(!p){ toast('请先生成计划','err'); return; }
  downloadXlsx(planSheets(p),'篮球体能计划_'+p.studentName+'_'+p.createdAt.slice(0,10)+'.xlsx');
}
function exportAll(){
  if(!state.students.length && !state.plans.length){ toast('暂无数据可导出','err'); return; }
  if(!currentPlan()){
    downloadXlsx([{name:'学生档案',rows:[['姓名','性别','年龄','水平','专项','位置','体重','深蹲','高翻','卧推','硬拉','纵跳','30米','专项计划']].concat(state.students.map(function(s){ return [s.name,s.gender==='female'?'女':'男',s.age,studentLevel(s),s.specialty,s.position,s.weight,s.squat,s.clean,s.bench,s.deadlift,s.vj,s.sprint30,s.planText]; })),widths:[12,8,6,8,12,12,10,10,10,10,10,10,10,50]}],'篮球体能工作台_档案.xlsx'); return;
  }
  exportPlan();
}
$('#exportPlanBtn').addEventListener('click',exportPlan);
$('#globalExport').addEventListener('click',exportAll);
$('#btnPrint').addEventListener('click',function(){ window.print(); });

/* ---------------- 数据备份 / 迁移 ---------------- */
function exportBackup(){
  const data={ app:'basketball_snc_workbench', version:3, exportedAt:new Date().toISOString(), state:state };
  const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');
  a.href=url; a.download='篮球体能工作台_备份_'+toDateInput(new Date())+'.json';
  document.body.appendChild(a); a.click();
  setTimeout(function(){ URL.revokeObjectURL(url); a.remove(); },1500);
  toast('已备份 '+state.students.length+' 名学生与 '+state.plans.length+' 份计划','ok');
}
function importBackup(file){
  if(file.size>50*1024*1024){ toast('备份文件超过 50 MB，请检查文件','err'); return; }
  const reader=new FileReader();
  reader.onload=function(){
    try{
      const obj=JSON.parse(reader.result);
      const st=obj && obj.state ? obj.state : obj;
      if(obj && obj.state && (obj.app!=='basketball_snc_workbench' || ![1,2,3].includes(obj.version))) throw new Error('不是支持的工作台备份版本');
      const candidate=validateState(st);
      if(!confirm('导入将覆盖当前浏览器中的全部数据，确定继续？')) return;
      /* 先持久化候选值；配额不足时保留原状态，不报告导入成功。 */
      localStorage.setItem(STORE_KEY,JSON.stringify(candidate));
      if(_saveTimer){ clearTimeout(_saveTimer); _saveTimer=null; }
      state=candidate;
      toast('导入成功，正在刷新…','ok');
      setTimeout(function(){ location.reload(); },600);
    }catch(e){ toast('导入失败：'+e.message,'err'); }
  };
  reader.onerror=function(){ toast('文件读取失败','err'); };
  reader.readAsText(file);
}
if($('#backupBtn')) $('#backupBtn').addEventListener('click',exportBackup);
if($('#importBtn')) $('#importBtn').addEventListener('click',function(){ $('#importFile').click(); });
if($('#importFile')) $('#importFile').addEventListener('change',function(){ const f=this.files[0]; if(f) importBackup(f); this.value=''; });
if($('#exportAllBtn2')) $('#exportAllBtn2').addEventListener('click',exportAll);

/* ---------------- 初始化 ---------------- */
function init(){
  $('#startDate').value=state.startDate;
  $('#competitionDate').value=state.competitionDate||'';
  $('#sessionDays').value=state.sessionDays;
  $('#specHours').value=state.specHours;
  $('#specScheduleText').value=state.specScheduleText||'';
  renderCoach();
  renderPhaseConfig(); renderTimelines(); renderOverview(); renderStudents();
  fillRpeStudents(); buildRpeButtons(); syncRpeStruct(); renderRpeTable(); renderRpeHistory();
  renderEquip(); renderLibrary(); renderCondConfig(); bindCondInputs(); renderRefs(); renderPlan();
  renderModelSetup(); renderQuota(); renderUsageLog();
  renderRegTable();
  if(!state.coach.name) showLogin();
  else if(!state.students.length) setTimeout(function(){ toast('先从「学生档案」新建学生开始'); },700);
}
window.addEventListener('beforeunload',function(){ if(_saveTimer){ clearTimeout(_saveTimer); _saveTimer=null; try{ persistState(state); }catch(e){} } });
init();

/* ================= AI 教练（WorkBuddy 云服务 · 免密钥大模型） ================= */
/* 此处只能放可公开的 publishableKey；服务端私密密钥、配额与鉴权由云端管理。 */
const COACH_CLOUD = {
  endpoint:'https://basketball-snc-desk.app.workbuddy.host',
  publishableKey:'wbpk_wbTirVffVfhJQX84tU8U50_6oLP9SnnXWzeTspQSNiHcEsN5yuqt3di'
};
/* 按需加载固定版本，并验证脚本完整性；离线工作台不加载云端 SDK。 */
const COACH_SDK = {
  src: "https://cdn.jsdelivr.net/npm/@tencent-ai/workbuddy-cloud-sdk@0.1.4-dev.71e5d1e.202611161655/lib/index.global.js",
  integrity: "sha384-6yxnkOdsYedUWX/Z+ulluqqMcfvl4EimVdKA7jFGD8P8a6yUWNPqK+du0PSKiGWJ"
};
let coachSDKPromise = null;
function loadCoachSDK(){
  if(typeof WorkBuddyCloud!=='undefined') return Promise.resolve();
  if(coachSDKPromise) return coachSDKPromise;
  coachSDKPromise = new Promise(function(resolve,reject){
    const script=document.createElement('script');
    script.src=COACH_SDK.src; script.integrity=COACH_SDK.integrity;
    script.crossOrigin='anonymous'; script.async=true;
    const timer=setTimeout(function(){ script.remove(); reject(new Error('AI 服务加载超时，请检查网络后重试')); },15000);
    script.onload=function(){ clearTimeout(timer); resolve(); };
    script.onerror=function(){ clearTimeout(timer); script.remove(); reject(new Error('AI 服务加载失败或完整性校验未通过')); };
    document.head.appendChild(script);
  }).catch(function(err){ coachSDKPromise=null; throw err; });
  return coachSDKPromise;
}
const coach = {
  cloud:null, model:null, modelId:null,
  convoId:'coach-'+Date.now()+'-'+Math.random().toString(36).slice(2,8),
  history:[],          /* 应用自管对话历史（系统消息之外） */
  sending:false, abort:null, lastSent:0
};
function coachSysPrompt(includeContext){
 const s=includeContext===false?null:selectedStudent();
 const active=currentPlan(),p=s?(active&&active.studentId===s.id?active:state.plans.find(function(x){return x.studentId===s.id;})):null;
 const lines=['你是篮球/足球/排球专项体能教练。',TrainingEngine.RULES,'证据与工程默认值见文献登记；不编造文献、不保证等同现场教练。心率只辅助间歇，PAPE个体反应不确定；不以跨动作比例定重。'];
 if(s){const {name,id,...profile}=s;delete profile.trainingHistory;lines.push('当前运动员档案（结构化姓名省略）：体重 '+(s.weight||'—')+'kg；'+JSON.stringify(profile));}
 if(p){const ordered=p.days.slice().sort(function(a,b){return a.dateStr.localeCompare(b.dateStr);}),today=toDateInput(new Date());const upcoming=ordered.filter(function(d){return d.dateStr>=today;}).slice(0,3);lines.push('该运动员计划：'+JSON.stringify(upcoming.length?upcoming:ordered.slice(-3)));}
 if(s)lines.push('该运动员反馈：'+JSON.stringify(state.rpeHistory.filter(function(h){return h.studentId===s.id;}).slice(0,5).map(function(h){const {studentName,...rest}=h;return rest;})));
 lines.push('回答用中文给出可执行组次、RIR、负荷校准及间歇。疼痛或疲劳需降阶并说明需现场确认。');return lines.join('\n');
}
function coachEl(text, cls){
  const d=document.createElement('div'); d.className='coach-msg '+cls; d.textContent=text;
  $('#coachMsgs').appendChild(d); $('#coachMsgs').scrollTop=$('#coachMsgs').scrollHeight; return d;
}
function coachSetStatus(t){ $('#coachStatus').textContent=t||''; }
async function coachEnsure(){
  if(coach.cloud && coach.modelId) return true;
  try{
    await loadCoachSDK();
    if(!coach.cloud) coach.cloud = WorkBuddyCloud.createWorkBuddyCloud({ endpoint:COACH_CLOUD.endpoint, publishableKey:COACH_CLOUD.publishableKey });
    if(!coach.modelId){
      const models = await coach.cloud.llm.models.list();
      const m = (models||[]).find(function(x){ return x.disabled!==true; });
      if(!m){ coachSetStatus('暂无可用的模型'); return false; }
      coach.model = m; coach.modelId = m.id;
      $('#coachSub').textContent = '已接入 '+(m.name||m.id)+' · 可选择共享个人训练数据';
    }
    return true;
  }catch(err){
    coachSetStatus('AI 教练初始化失败：'+((err&&err.error&&err.error.message)||err.message||'网络错误'));
    return false;
  }
}
function coachErrText(err){
  const code = err && err.error && err.error.code || '';
  if(code.indexOf('auth_')===0) return '当前环境未授权调用 AI 教练（请在已发布的在线网页中使用，或稍后重试）。';
  if(code.indexOf('quota_')===0) return 'AI 教练额度已用完或触发限流，请稍后再试。';
  if(code==='request_stream_required'||code.indexOf('request_')===0) return '请求参数有误，请换个问法再试。';
  if(code.indexOf('gateway_')===0||code.indexOf('model_')===0) return '模型服务暂时不可用，可点发送重试。';
  return 'AI 教练暂时无法响应：'+((err&&err.error&&err.error.message)||err.message||'未知错误');
}
async function coachSend(text){
  text = String(text||'').trim();
  if(!text || coach.sending) return;
  const now = Date.now();
  if(now - coach.lastSent < 2500){ coachSetStatus('请稍等 2 秒再发（限流保护）'); return; }
  coach.lastSent = now;
  const shareContext = !!($('#coachShareContext') && $('#coachShareContext').checked);
  const contextKey = String(state.selectedId||'')+'|'+shareContext;
  if(coach.contextKey!==contextKey){ resetCoachConversation(); coach.contextKey=contextKey; }
  const msgs = [{ role:'system', content:coachSysPrompt(shareContext) }].concat(coach.history.slice(-10)).concat([{ role:'user', content:text }]);
  coachEl(text,'user');
  $('#coachText').value='';
  coach.sending = true; $('#coachSend').disabled=true; $('#coachStop').style.display='';
  coachSetStatus('思考中…');
  const conversationId = coach.convoId;
  coach.cancelled=false;
  const ok = await coachEnsure();
  if(coach.convoId!==conversationId || coach.cancelled){
    coach.sending=false; $('#coachSend').disabled=false; $('#coachStop').style.display='none'; return;
  }
  if(!ok){ coachEl('AI 教练未就绪：请确认已联网，且在已发布的在线网页中打开（本地文件受域名授权限制）。','ai err'); coach.sending=false; $('#coachSend').disabled=false; $('#coachStop').style.display='none'; return; }
  const aiEl = coachEl('','ai coach-typing');
  let full='';
  coach.abort = (typeof AbortController!=='undefined') ? new AbortController() : null;
  try{
    for await (const chunk of coach.cloud.llm.chat.completions.create({
        model: coach.modelId, messages: msgs, stream: true, conversationId: conversationId,
        stream_options:{ include_usage:true }, signal: coach.abort?coach.abort.signal:undefined })) {
      if(coach.convoId!==conversationId) break;
      const delta = chunk.choices && chunk.choices[0] && chunk.choices[0].delta;
      if(delta && delta.content){ full += delta.content; aiEl.innerHTML = esc(full); $('#coachMsgs').scrollTop=$('#coachMsgs').scrollHeight; }
    }
    aiEl.classList.remove('coach-typing');
    if(coach.convoId!==conversationId) return;
    coach.history.push({ role:'user', content:text }, { role:'assistant', content:full });
    if(coach.history.length>20) coach.history = coach.history.slice(-20);
    coachSetStatus(full ? '' : '（空回复，可重试）');
  }catch(err){
    if(coach.convoId!==conversationId) return;
    aiEl.classList.remove('coach-typing');
    if(err && (err.name==='AbortError')){ aiEl.innerHTML = esc(full)+'<div class="hint" style="margin-top:6px">已停止生成</div>'; }
    else { aiEl.classList.add('err'); aiEl.innerHTML = esc(full ? full+'\n\n' : '')+esc(coachErrText(err)); }
    coachSetStatus('');
  }finally{
    coach.sending=false; $('#coachSend').disabled=false; $('#coachStop').style.display='none'; coach.abort=null;
  }
}
function coachToggle(on){
  const p=$('#coachPanel'); if(!p) return;
  p.classList.toggle('on', on===undefined? !p.classList.contains('on') : on);
  if(p.classList.contains('on') && !coach._welcomed){
    coach._welcomed=true;
    coachEl('你好，我是你的 AI 体能教练🏀\n默认只发送你的问题。若需要结合个人训练数据回答，请先勾选下方的共享选项。','ai');
  }
}
if($('#coachFab')) $('#coachFab').addEventListener('click',function(){ coachToggle(); });
if($('#coachClose')) $('#coachClose').addEventListener('click',function(){ coachToggle(false); });
if($('#coachSend')) $('#coachSend').addEventListener('click',function(){ coachSend($('#coachText').value); });
if($('#coachStop')) $('#coachStop').addEventListener('click',function(){ coach.cancelled=true; if(coach.abort) coach.abort.abort(); });
function resetCoachConversation(){
  if(coach.abort) coach.abort.abort();
  coach.convoId='coach-'+Date.now()+'-'+Math.random().toString(36).slice(2,8);
  coach.history=[]; coach.contextKey=null;
  $('#coachMsgs').textContent=''; coach._welcomed=false; coachSetStatus('');
}
if($('#coachNew')) $('#coachNew').addEventListener('click',function(){
  resetCoachConversation(); coachToggle(true);
});
if($('#coachShareContext')) $('#coachShareContext').addEventListener('change',function(){
  resetCoachConversation(); coachToggle(true);
});
if($('#coachText')) $('#coachText').addEventListener('keydown',function(e){
  if(e.key==='Enter' && !e.shiftKey){ e.preventDefault(); coachSend(this.value); }
});
$$('#coachQuick button').forEach(function(b){
  b.addEventListener('click',function(){ coachToggle(true); coachSend(b.dataset.q); });
});

/* ================= 群聚组心率校准面板（按运动员实际心率实时调整） ================= */
function hrCalVal(id){
  const el=$(id); if(!el) return null;
  const t=String(el.value||'').trim();
  return t===''?null:num(t);
}
function hrCalObj(){
  const s=selectedStudent()||{};
  return Object.assign({}, s, {
    hrpeak:hrCalVal('#hrCalPeak'), hrmax:hrCalVal('#hrCalMax'), hr:hrCalVal('#hrCalRest'),
    clustermode:($('#hrCalMode')&&$('#hrCalMode').value)||'default',
    clusterhr:hrCalVal('#hrCalManual'),
    clusterpct:hrCalVal('#hrCalRatio')||CLUSTER_HR.peakRatio
  });
}
function fillHRCal(){
  if(!$('#hrCalPeak')) return;
  const s=selectedStudent();
  if(!s){ ['#hrCalPeak','#hrCalMax','#hrCalRest','#hrCalManual'].forEach(function(id){ $(id).value=''; }); calcHRCal(); return; }
  $('#hrCalPeak').value  = (s.hrpeak!==null&&s.hrpeak!==undefined)?s.hrpeak:'';
  $('#hrCalMax').value   = (s.hrmax!==null&&s.hrmax!==undefined)?s.hrmax:'';
  $('#hrCalRest').value  = (s.hr!==null&&s.hr!==undefined)?s.hr:'';
  $('#hrCalMode').value  = s.clustermode||'default';
  $('#hrCalManual').value= (s.clusterhr!==null&&s.clusterhr!==undefined)?s.clusterhr:CLUSTER_HR.defaultTarget;
  $('#hrCalRatio').value = s.clusterpct||CLUSTER_HR.peakRatio;
  calcHRCal();
}
function calcHRCal(){
 const i=clusterHRInfo(hrCalObj());if(!$('#hrCalOut'))return;
 $('#hrCalOut').innerHTML='<div class="hr-cal-num">'+esc(i.target)+'<small>bpm</small></div><div class="hr-cal-meta">个人恢复心率参考（待校准）：'+esc(i.basis)+'；约'+esc(i.pctMax)+'% HRmax。<br>'+esc(i.zone)+'<br>单次间15–30s起，输出或技术下降即停止/延长休息；心率达到数值不能单独证明已恢复。1×15与心率公式均不是现有研究验证的普适最优处方。</div>';
}
function applyHRCal(){
  const s=selectedStudent();
  if(!s){ toast('请先在「学生档案」选择或新建运动员','err'); return; }
  const o=hrCalObj();
  ['hrpeak','hrmax','hr','clustermode','clusterhr','clusterpct'].forEach(function(k){ s[k]=o[k]; });
  state.plans.filter(function(p){return p.studentId===s.id;}).forEach(function(p){p.days.forEach(function(d){syncClusterHR(d,s);});});
  saveStateNow(); calcHRCal(); renderStudents(); renderPlan();
  toast('已保存：'+(s.name||'该运动员')+' 群聚组心率上限 '+clusterHRInfo(s).target+' bpm','ok');
}
['#hrCalPeak','#hrCalMax','#hrCalRest','#hrCalManual','#hrCalRatio'].forEach(function(sel){
  const el=$(sel); if(el) el.addEventListener('input',calcHRCal);
});
if($('#hrCalMode')) $('#hrCalMode').addEventListener('change',calcHRCal);
if($('#hrCalApply')) $('#hrCalApply').addEventListener('click',applyHRCal);
$$('[data-hr]').forEach(function(b){
  b.addEventListener('click',function(){
    const target=num(b.dataset.hr); if(!target) return;
    const ratio=hrCalVal('#hrCalRatio')||CLUSTER_HR.peakRatio;
    const peak=Math.round(target/ratio);
    $('#hrCalPeak').value=peak;
    $('#hrCalMode').value='peak';
    calcHRCal();
    toast('已按实测峰值 '+peak+' bpm 反推：恢复上限 ≈'+clusterHRInfo(hrCalObj()).target+' bpm','ok');
  });
});
fillHRCal();

$('#rpeDay').addEventListener('change',function(){syncFeedbackLift();syncSelectedFeedback();});
$('#rpeLift').addEventListener('change',syncSelectedFeedback);
function syncSelectedFeedback(){
 const p=currentPlan(),d=p&&p.days[Number($('#rpeDay').value)],r=d&&d.rows.find(function(x){return x.liftId===$('#rpeLift').value;});if(!r)return;
 $('#rpePlanned').value=r.weight==null?'':r.weight;$('#rpeSets').value=r.struct.type==='cluster'?r.struct.segments:r.struct.sets;$('#rpeRepsPerSet').value=r.struct.reps;
 state.rpe.target=r.targetRpe||8;buildRpeButtons();
 $('#rpeLoadUnit').textContent='实际负荷单位：'+(r.unit||TrainingEngine.unit(r.liftId))+'；记录工作组最低完成次数。';
}
if(state.migrationNotices&&state.migrationNotices.length)$('#planPreview').innerHTML='<div class="rule-banner">'+state.migrationNotices.map(esc).join('<br>')+'</div>'+$('#planPreview').innerHTML;
