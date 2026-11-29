/* ============================================================
 * app.js — 篮球体能训练工作台 主逻辑 v2
 * ============================================================ */
'use strict';

const ONLINE_SHARED = location.hostname==='physical-training.y6756428.workers.dev';
var sharedSync=null;
var clusterLogs={};   /* 群聚实时监控记录（本页会话内），反馈时自动填入 */
const STORE_KEY = 'basketball_snc_workbench_v2';
const LEGACY_KEY = 'basketball_snc_workbench_v1';
const MAIN_IDS = ['back_squat','power_clean','hang_power_clean','deadlift','bench_press','push_press_behind_neck','split_jerk'];
const MAIN_LABEL = { back_squat:'深蹲', power_clean:'地面高翻', hang_power_clean:'悬垂高翻', deadlift:'硬拉', bench_press:'卧推', push_press_behind_neck:'颈后急推', split_jerk:'杠铃分腿挺举' };
const CLUSTER_GEN_LIFTS = [['push_press_behind_neck','颈后急推'],['power_clean','地面高翻'],['hang_power_clean','悬垂高翻'],['mid_thigh_pull','中腿拉']];
const CLUSTER_GEN_VALID = new Set(['clean'].concat(CLUSTER_GEN_LIFTS.map(function(x){return x[0];})));
const WEEKDAYS = ['周日','周一','周二','周三','周四','周五','周六'];

function defaultState(){
  return {
    coach: { name:'', org:'' },
    students: [],
    selectedId: null,
    phaseWeeks: { gpp:4, power:4, speed:3, conversion:3 },
    sessionDays: 4,
    reference: false,
    plannerVersion: TrainingEngine.VERSION,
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
    clusterGen: { lifts:[], rest:15 },
    libraryVersion: TrainingEngine.LIBRARY_VERSION,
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
  if(input.plannerVersion == null && TrainingEngine.CURATED.filter(function(id){return !TrainingEngine.INTRODUCED.includes(id);}).every(function(id){return out.available.includes(id);})) {
    out.available=Array.from(new Set(out.available.concat(TrainingEngine.INTRODUCED)));
  }
  if((input.plannerVersion??0)<5){
    const defaults=TrainingEngine.NEW_DEFAULTS.filter(function(k){return k==='weighted_pullup' ? out.available.includes('pullup') : k==='tuck_jump' ? out.available.includes('pogo_jump') : out.available.includes('landmine_press');});
    out.available=Array.from(new Set(out.available.concat(defaults)));
  }
  out.plannerVersion=TrainingEngine.VERSION;
  /* 动作库升级：多向减速防伤、横向对抗、单侧哑铃降阶与三维核心动作按现有器械自动加入动作池，并过滤已归档旧动作 */
  if((input.libraryVersion??0)<TrainingEngine.LIBRARY_VERSION){
    const eq=new Set(out.equip);
    const retired=new Set(['cm_jump','penultimate_brake','approach_jump_stick']);
    const added=TrainingEngine.ADDED_LIBRARY.filter(function(k){const e=getEx(k);return e&&e.equip.every(function(x){return eq.has(x);});});
    out.available=Array.from(new Set(out.available.filter(function(k){return !retired.has(k);}).concat(added)));
  }
  out.libraryVersion=TrainingEngine.LIBRARY_VERSION;
  object(out.clusterGen,'群聚组设置');
  if(!Array.isArray(out.clusterGen.lifts)||out.clusterGen.lifts.some(function(k){return !CLUSTER_GEN_VALID.has(k);}))fail('群聚组动作');
  out.clusterGen={lifts:Array.from(new Set(out.clusterGen.lifts.flatMap(function(k){return k==='clean'?['power_clean','hang_power_clean']:[k];}))),rest:clamp(Math.round(Number(out.clusterGen.rest)||15),10,45)};
  out.reference=out.reference===true;
  if(out.cond.perWeek>1){ out.cond.perWeek=1; out.migrationNotices=(out.migrationNotices||[]).concat('旧设置每周多次专项体能已改为最多1次；已存计划保留，重新生成后生效'); }
  out.schemaVersion=3;
  unique(out.students,'学生');
  out.students.forEach(function(s){
    text(s.name,'学生姓名');
    strings(s,['gender','level','position','specialty','planText','notes','clustermode','olyFocus','goals','restrictions','skills','readiness','matchDates','testDate','contrastMode','weakness','squatVariant','pullClean','cleanVariant'],'学生');
    numbers(s,['age','years','height','weight','squat','clean','hangClean','bench','deadlift','pushpress','jerk','vj','broad','sprint30','agility','pullup','plank','bodyfat','hr','hrmax','hrpeak','clusterhr','clusterpct','snatch','jumpContacts','matchMinutes','midThighPull','boxSquat','ohp','pullupLoad','pullupLoadReps'],'学生');
    if(s.pullClean && !['auto','never','prefer'].includes(s.pullClean))fail('拉日高翻偏好');
    if(s.cleanVariant && !['floor','hang','alternate'].includes(s.cleanVariant))fail('高翻主选变式');
    if(s.liftCalibrations!=null){
      object(s.liftCalibrations,'动作工作重量');
      Object.entries(s.liftCalibrations).forEach(function([k,v]){
        if(!TrainingEngine.CURATED.includes(k))fail('动作工作重量ID');
        object(v,'动作工作重量');numbers(v,['weight','reps','rir'],'动作工作重量');strings(v,['time'],'动作工作重量');
        if(!validCalibration(v))fail('动作工作重量范围');
      });
    }
    if(s.skills && !['basic','advanced'].includes(s.skills))fail('动作熟练度');
    if(s.readiness && !['normal','fatigued'].includes(s.readiness))fail('恢复状态');
    if(s.contrastMode && !['none','pape','french'].includes(s.contrastMode))fail('对比组模式');
    if(s.level && !['自动','初级','中级','精英'].includes(s.level)) fail('训练水平');
    if(s.schedule!=null){
      array(s.schedule,'专项安排',1000);
      s.schedule.forEach(function(x){ object(x,'专项安排'); strings(x,['day','content','level'],'专项安排'); numbers(x,['minutes'],'专项安排'); });
    }
    if(s.trainingHistory!=null){ array(s.trainingHistory,'完成记录',10000); s.trainingHistory.forEach(function(h){ object(h,'完成记录'); strings(h,['id','exerciseId','mode','unit','date','time','action'],'完成记录'); numbers(h,['weight','reps','sets','rpe','nextWeight','nextReps','nextPct','firstRir','powerLoss'],'完成记录'); }); }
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
    const splitPlan=TrainingEngine.currentPolicy(p);
    if(splitPlan){
      array(p.calendar,'周日历',64);
      p.calendar.forEach(function(w){
        object(w,'日历周');numbers(w,['week'],'日历周');strings(w,['phaseName','blockName'],'日历周');
        array(w.days,'日期格',7);if(w.days.length!==7)fail('每周应有7天');
        w.days.forEach(function(d){object(d,'日期格');text(d.date,'日历日期');text(d.label,'日历内容');});
      });
    }
    if([5,6,7,8,TrainingEngine.VERSION].includes(p.engineVersion)){
      array(p.conditioning,'独立专项体能',64);
      p.conditioning.forEach(function(r){object(r,'独立专项体能');strings(r,['name','dateStr','weekday','dose','intensity','rest','note'],'独立专项体能');numbers(r,['week'],'独立专项体能');});
      array(p.specialtySchedule,'专项安排快照',1000);
      p.specialtySchedule.forEach(function(r){object(r,'专项安排快照');strings(r,['day','content','level'],'专项安排快照');numbers(r,['minutes'],'专项安排快照');});
    }
    if(p.blueprint!=null){
      object(p.blueprint,'个体化处方蓝图');
      strings(p.blueprint,['fvMode','fvLabel','splitMode','splitLabel','chainBias','vectorBias','leverProfile','upperBalance','sportLabel'],'个体化处方蓝图');
      if(p.blueprint.pillars!=null){array(p.blueprint.pillars,'蓝图要点',20);p.blueprint.pillars.forEach(function(x){text(x,'蓝图要点');});}
    }
    p.days.forEach(function(d){
      object(d,'训练日');
      if(!PHASE_ORDER.includes(d.phaseKey)) fail('训练阶段');
      text(d.dateStr,'训练日期');
      strings(d,['weekday','title','phaseName','specialty','emphasis'],'训练日');
      numbers(d,['week','weekInPhase'],'训练日'); array(d.rows,'训练动作',1000);
      if(splitPlan){object(d.context,'训练上下文');strings(d.context,['date','phase'],'训练上下文');numbers(d.context,['week','drop'],'训练上下文');}
      d.rows.forEach(function(r){
        object(r,'训练动作'); strings(r,['name','dose','intensity','rest','note','group','g','liftId'],'训练动作');
        if(r.liftId && !EXERCISES.some(function(e){return e.id===r.liftId;})) fail('主项 ID');
        if(r.liftId && !r.struct) fail('主项缺少组次');
        if(r.struct) structure(r.struct);
        if(splitPlan&&r.liftId){
          object(r.policy,'负荷规则');text(r.policy.key,'负荷规则标识');numbers(r.policy,['start','cap','index'],'负荷规则');
          object(r.traditional,'默认传统处方');object(r.traditional.policy,'默认负荷规则');structure(r.traditional.struct);
          if(r.struct.type==='cluster'&&(!TrainingEngine.DUAL.includes(r.liftId)||r.struct.sets!==1||r.struct.reps!==1||r.struct.segments!==15))fail('群聚单次处方');
          if(!['default','coach','preview','plan'].includes(r.modeSource))fail('组次来源');
        }
        numbers(r,['weight','plannedWeight','targetRpe','repMin','repMax'],'处方负荷');
        if(r.loadEstimate){object(r.loadEstimate,'e1RM');numbers(r.loadEstimate,['value'],'e1RM');strings(r.loadEstimate,['method','basis','anchorId'],'e1RM');}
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
  // Online release starts from the new cloud workspace; legacy local data is never uploaded implicitly.
  if(ONLINE_SHARED) return defaultState();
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
 if(ONLINE_SHARED){
   if(!sharedSync)throw new Error('云端尚未就绪');
   const saved=sharedSync.draft(validateState(candidate)); updateSyncStatus();
   return Promise.resolve(saved).then(function(){updateSyncStatus();void flushShared();},function(error){updateSyncStatus();throw error;});
 }
 if(pendingRawRecovery){localStorage.setItem(STORE_KEY+'_recovery',pendingRawRecovery);pendingRawRecovery=null;}
 localStorage.setItem(STORE_KEY,JSON.stringify(candidate));
}
var _saveTimer=null;
function saveState(){
  if(_saveTimer) return;   /* 已有定时器在等待，不重复设置 */
  _saveTimer=setTimeout(function(){
    _saveTimer=null;
    try{ const saved=persistState(state);if(saved&&saved.then)saved.catch(reportStorageFailure); }catch(e){ reportStorageFailure(e); }
  },300);
}
function saveStateNow(){   /* 重要操作用：立即写入，不等防抖 */
  if(_saveTimer){ clearTimeout(_saveTimer); _saveTimer=null; }
  try{
    const saved=persistState(state);
    return saved&&saved.then?saved.then(function(){return true;},function(e){reportStorageFailure(e);return false;}):true;
  }catch(e){reportStorageFailure(e);return false;}
}
function reportStorageFailure(error){
  updateSyncStatus();
  toast(ONLINE_SHARED?'本机缓存写入失败，修改尚未保存。请到“数据管理 → 本机应急副本”下载当前内容后重试。':'本地存储写入失败：'+error.message,'err');
}
function finishStateSave(success,failure){
  const snapshot=JSON.stringify(state),saved=saveStateNow();
  const finish=function(ok){
    if(!ok){if(failure&&JSON.stringify(state)===snapshot)failure();return false;}
    return success?success():true;
  };
  return saved&&saved.then?saved.then(finish):finish(saved);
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
  refs:['文献与依据','计划生成规则的科学来源'],
  data:['数据管理','查看同步状态、坚果云备份与本机应急副本']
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
    ['深蹲 1RM',s.squat,'kg'],['地面高翻 1RM',s.clean,'kg'],['悬垂高翻 1RM',s.hangClean,'kg'],['卧推 1RM',s.bench,'kg'],['硬拉 1RM',s.deadlift,'kg'],
    ['颈后急推 1RM',s.pushpress,'kg'],['分腿挺举 1RM',s.jerk,'kg'],['高抓 1RM',s.snatch!=null&&s.snatch!==''?s.snatch:(num(s.clean)||num(s.hangClean)?Math.round((num(s.clean)||num(s.hangClean))*6)/10+'（默认）':null),'kg'],
    ['CMJ纵跳',s.vj,'cm'],['立定跳远',s.broad,'cm'],['30米冲刺',s.sprint30,'s'],['5-10-5折返',s.agility,'s'],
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
    typingHtml(s)+
    (regLifts.length?'<h4 class="small" style="margin:15px 0 7px">历史版阶梯记录（不再参与新处方）</h4><div class="flex-wrap">'+regLifts.map(function(k){
      const r=s.regState[k]; const b=AUTO_REG_BLOCKS[clamp(num(r.block)||0,0,3)]||AUTO_REG_BLOCKS[0];
      return '<span class="tag green">'+esc(MAIN_LABEL[k]||k)+'：'+b.id+' 第'+esc((num(r.step)||0)+1)+'/6 档 · '+esc(r.lastWeight)+' kg</span>';
    }).join('')+'</div>':'')+
    (s.notes?'<p class="small" style="margin-top:14px"><b>备注：</b>'+esc(s.notes)+'</p>':'');
}
/* ---------------- 五维 24 型分类（建档后自动分型；只调整计划侧重，不改主课结构） ---------------- */
function typingOf(s){ try{ return AthleteTyping.classify(s, state.students); }catch(e){ return null; } }
function typingHtml(s){
  const t=typingOf(s); if(!t) return '';
  const st=AthleteTyping.inputStatus(s), m=t.metrics;
  const fmt=function(v){return v==null?'—':v;};
  const rows=t.dims.map(function(d){
    return '<tr><td><b>维度'+d.dim+'</b><br><span class="small muted">'+esc(d.title)+'</span></td>'+
      (d.code?'<td><span class="tag '+(d.exact?'orange':'gray')+'">'+esc(d.code)+' '+esc(d.name)+'</span>'+(d.exact?'':'<div class="hint">未完全达阈值，最接近（余量 '+esc(d.margin)+'）'+(d.applied?'，按接近型轻度配套':'，不做配套')+'</div>')+'</td><td class="small">'+esc(d.portrait)+'</td>'
        :'<td colspan="2" class="small muted">数据不足：缺 '+esc(d.missing.join('、'))+'</td>')+'</tr>';
  }).join('');
  return '<h4 class="small" style="margin:15px 0 7px">五维 24 型体能分型 <span class="hint">（标准分来源：'+esc(t.zSource)+(t.adaptive?'；女性/青少年按Z分数换算阈值':'')+'）</span></h4>'+
    '<div class="hint" style="margin-bottom:6px">分型建档数据 '+st.filled+'/'+st.total+(st.missing.length?'，缺：'+esc(st.missing.join('、')):'，已齐全')+'</div>'+
    '<div class="table-wrap"><table class="typing-table"><thead><tr><th style="width:150px">维度</th><th style="width:210px">分型</th><th>体能画像</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
    '<div class="flex-wrap" style="margin-top:8px">'+[['SQrel',m.SQrel],['SQallo',m.SQallo],['翻蹲比CSR',m.CSR],['硬蹲比H/K',m.HK],['v30 m/s',m.v30],['P峰值 W',m.Ppeak],['P/W',m.Prel],['RPI',m.RPI],['推拉比PPR',m.PPR],['上下肢比U/L',m.UL],['Z(爆发)',m.zBurst]].map(function(x){return '<span class="tag gray">'+x[0]+' '+esc(fmt(x[1]))+'</span>';}).join('')+'</div>'+
    (t.adjust.notes.length?'<div class="analysis-box strong" style="margin-top:10px"><h5 style="color:var(--green)">◆ 分型配套（生成计划时自动应用）</h5><ul>'+t.adjust.notes.map(function(n){return '<li>'+esc(n)+'</li>';}).join('')+'</ul></div>':'');
}
function typingInputHint(){
  const el=$('#typingInputs'); if(!el) return;
  const probe={}; ['height','weight','squat','bench','deadlift','clean','hangClean','vj','sprint30','pullupLoad','pullupLoadReps','pullup'].forEach(function(k){const f=$('#f_'+k);probe[k]=f?num(f.value):null;});
  const st=AthleteTyping.inputStatus(probe);
  el.textContent='五维分型所需9项：'+st.filled+'/'+st.total+(st.missing.length?' · 还缺：'+st.missing.join('、'):' · 已齐全，保存后自动分型');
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
  specialty:'f_specialty',position:'f_position',planText:'f_planText',squat:'f_squat',clean:'f_clean',hangClean:'f_hangClean',cleanVariant:'f_cleanVariant',
  bench:'f_bench',deadlift:'f_deadlift',pushpress:'f_pushpress',jerk:'f_jerk',vj:'f_vj',broad:'f_broad',
  sprint30:'f_sprint30',agility:'f_agility',pullup:'f_pullup',plank:'f_plank',bodyfat:'f_bodyfat',hr:'f_hr',notes:'f_notes',
  hrmax:'f_hrmax',hrpeak:'f_hrpeak',clustermode:'f_clustermode',clusterhr:'f_clusterhr',clusterpct:'f_clusterpct',
  olyFocus:'f_olyFocus',goals:'f_goals',restrictions:'f_restrictions',skills:'f_skills',readiness:'f_readiness',matchDates:'f_matchDates',testDate:'f_testDate',contrastMode:'f_contrastMode',snatch:'f_snatch',jumpContacts:'f_jumpContacts',matchMinutes:'f_matchMinutes',weakness:'f_weakness',squatVariant:'f_squatVariant',midThighPull:'f_midThighPull',boxSquat:'f_boxSquat',ohp:'f_ohp',pullupLoad:'f_pullupLoad',pullupLoadReps:'f_pullupLoadReps',pullClean:'f_pullClean'
};
function validCalibration(v){return Number.isFinite(v.weight)&&v.weight>=0&&v.weight<=500&&Number.isInteger(v.reps)&&v.reps>=1&&v.reps<=30&&Number.isFinite(v.rir)&&v.rir>=0&&v.rir<=10;}
function readCalibrations(text, previous){
 const result={};
 for(const line of text.split(/\r?\n/).map(function(l){return l.trim();}).filter(Boolean)){
  const fields=line.split(/[,，]/).map(function(v){return v.trim();});
  const e=EXERCISES.find(function(x){return x.id===fields[0]||x.name===fields[0]||(fields[0]==='高翻'&&x.id==='power_clean');});
  const v={weight:num(fields[1]),reps:num(fields[2]),rir:num(fields[3])};
  if(fields.length!==4||!e||!TrainingEngine.CURATED.includes(e.id)||e.id==='weighted_pullup'||!validCalibration(v))throw Error('工作重量无法识别：'+line+'。请用动作名/ID, kg, 次数, RIR。');
  if(result[e.id])throw Error('同一动作请只填写一行：'+e.name);
  const old=previous?.[e.id];
  v.time=old&&v.weight===old.weight&&v.reps===old.reps&&v.rir===old.rir?old.time:new Date().toISOString();
  result[e.id]=v;
 }
 return result;
}
function openStudentModal(id){
  const s = id ? getStudent(id) : null;
  $('#studentModalTitle').textContent = s?'编辑学生档案 — '+s.name:'新建学生档案';
  $('#delStudentBtn').style.display = s?'':'none';
  Object.keys(STUDENT_FIELDS).forEach(function(k){ $('#'+STUDENT_FIELDS[k]).value = s&&s[k]!==null&&s[k]!==undefined ? s[k] : ''; });
  $('#f_pullClean').value=s?.pullClean||'auto';
  $('#f_cleanVariant').value=s?.cleanVariant||'floor';
  $('#f_liftCalibrations').value=Object.entries(s?.liftCalibrations||{}).map(function([id,v]){return [exName(id),v.weight,v.reps,v.rir].join(', ');}).join('\n');
  $('#f_gender').value = s?s.gender:'male';
  $('#f_specialty').value = s?s.specialty:'篮球';
  $('#f_level').value = s&&s.level?s.level:'自动';
  $('#f_clustermode').value = s&&s.clustermode?s.clustermode:'default';
  $('#f_clusterhr').value = (s&&s.clusterhr)?s.clusterhr:150;
  $('#f_clusterpct').value = (s&&s.clusterpct)?s.clusterpct:0.89;
  ['skills','readiness','contrastMode'].forEach(function(k){if(!$('#'+STUDENT_FIELDS[k]).value)$('#'+STUDENT_FIELDS[k]).value={skills:'basic',readiness:'normal',contrastMode:'none'}[k];});
  $('#f_weakness').value = (s&&s.weakness)||'';
  $('#f_squatVariant').value = (s&&s.squatVariant)||'back';
  $('#f_olyFocus').value = (s&&s.olyFocus)?s.olyFocus:'auto';
  $('#schedBody').innerHTML='';
  if(s && s.schedule && s.schedule.length) s.schedule.forEach(addSchedRow);
  else addSchedRow({day:'周一',minutes:0,content:'',level:'中等'});
  state.editingStudentId = id||null;
  $('#f_resumeHolds').checked=false;$('#holdInfo').textContent=s&&(s.exerciseHolds||[]).length?'已暂停：'+s.exerciseHolds.map(exName).join('、'):'当前无疼痛暂停动作';
  typingInputHint();
  $('#studentMask').classList.add('on');
}
function closeStudentModal(){ $('#studentMask').classList.remove('on'); }
function saveStudent(){
  const before=JSON.stringify(state);
  const name = $('#f_name').value.trim();
  if(!name){ toast('请填写学生姓名','err'); return; }
  const obj = Object.assign({},getStudent(state.editingStudentId)||{}, { id: state.editingStudentId || uid() });
  Object.keys(STUDENT_FIELDS).forEach(function(k){ obj[k] = $('#'+STUDENT_FIELDS[k]).value.trim(); });
  ['age','years','height','weight','squat','clean','hangClean','bench','deadlift','pushpress','jerk','vj','broad','sprint30','agility','pullup','plank','bodyfat','hr','hrmax','hrpeak','clusterhr','clusterpct','snatch','jumpContacts','matchMinutes','midThighPull','boxSquat','ohp','pullupLoad','pullupLoadReps'].forEach(function(k){ obj[k] = num(obj[k]); });
  if(!['floor','hang','alternate'].includes(obj.cleanVariant)) obj.cleanVariant='floor';
  if((obj.pullupLoad!=null||obj.pullupLoadReps!=null)&&(!(obj.pullupLoad>0)||!Number.isInteger(obj.pullupLoadReps)||obj.pullupLoadReps<1||obj.pullupLoadReps>10)){toast('严格负重引体请同时填写外加重量及1–10次标准次数','err');return;}
  try{obj.liftCalibrations=readCalibrations($('#f_liftCalibrations').value,obj.liftCalibrations);}catch(e){toast(e.message,'err');return;}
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
    state.students[idx] = obj;
  } else {
    state.students.push(obj);
    state.selectedId = obj.id;
  }
  return finishStateSave(function(){
    renderStudents();renderOverview();fillRpeStudents();closeStudentModal();
    const t=typingOf(obj);
    toast('档案已保存：'+name+(t?' · 五维分型 '+t.code+(t.complete<5?'（'+t.complete+'/5维有数据）':''):''),'ok');
  },function(){state=JSON.parse(before);});
}
function deleteStudent(id){
  const s = getStudent(id); if(!s) return;
  if(!confirm('确定删除学生「'+s.name+'」及其相关记录？此操作不可撤销。')) return;
  const before=JSON.stringify(state);
  state.students = state.students.filter(function(x){ return x.id!==id; });
  state.plans = state.plans.filter(function(p){ return p.studentId!==id; });
  state.rpeHistory = state.rpeHistory.filter(function(h){ return h.studentId!==id; });
  if(state.selectedId===id) state.selectedId = state.students.length?state.students[0].id:null;
  if(!state.plans.some(function(p){ return p.id===state.currentPlanId; })) state.currentPlanId=state.plans.length?state.plans[0].id:null;
  return finishStateSave(function(){renderStudents();renderOverview();renderPlan();renderRpeHistory();fillRpeStudents();closeStudentModal();toast('已删除 '+s.name+' 及其计划、RPE 记录');},function(){state=JSON.parse(before);});
}

$('#addStudentBtn').addEventListener('click',function(){ openStudentModal(null); });
$('#closeStudentModal').addEventListener('click',closeStudentModal);
$('#cancelStudentBtn').addEventListener('click',closeStudentModal);
$('#saveStudentBtn').addEventListener('click',saveStudent);
$('#addSchedRow').addEventListener('click',function(){ addSchedRow(); });
['height','weight','squat','bench','deadlift','clean','hangClean','vj','sprint30','pullupLoad','pullupLoadReps','pullup'].forEach(function(k){const el=$('#f_'+k);if(el)el.addEventListener('input',typingInputHint);});
$('#delStudentBtn').addEventListener('click',function(){ deleteStudent(state.editingStudentId); });
$('#editSelectedBtn').addEventListener('click',function(){ openStudentModal(state.selectedId); });
$('#delSelectedBtn').addEventListener('click',function(){ deleteStudent(state.selectedId); });
$('#studentList').addEventListener('click',function(e){
  const del = e.target.closest('[data-del]');
  if(del){ e.stopPropagation(); deleteStudent(del.dataset.del); return; }
  const card = e.target.closest('.student-card');
  if(card){ state.selectedId = card.dataset.id; saveState(); renderStudents(); renderOverview(); renderAnalysis(); fillRpeStudents(); toast('已选中 '+selectedStudent().name); }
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
      '<div class="small muted">'+esc(dose.summary)+'</div>'+
      '<div class="stepper"><button data-phase="'+k+'" data-d="-1">−</button><span class="num">'+state.phaseWeeks[k]+'</span><button data-phase="'+k+'" data-d="1">＋</button><span class="u">周</span></div>'+
      '</div>';
  }).join('');
  $$('.stepper button').forEach(function(b){
    b.addEventListener('click',function(){
      const k=b.dataset.phase, d=parseInt(b.dataset.d,10);
      state.reference=false;
      state.phaseWeeks[k] = Math.max(0, Math.min(16, state.phaseWeeks[k]+d));
      saveState(); renderPhaseConfig(); renderTimelines(); renderOverview(); renderRegTable(); renderCondConfig();
    });
  });
}
const WEEK_PRESETS = {
  reserve:{ gpp:12, power:0, speed:0, conversion:0 },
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
    state.reference=b.dataset.weeks==='reserve';
    if(state.reference){state.sessionDays=5;$('#sessionDays').value='5';state.deload={mode:'phase',drop:50};}
    saveState(); renderPhaseConfig(); renderTimelines(); renderOverview(); renderRegTable(); renderCondConfig();
    toast(state.reference?'已载入12周力量储备模板（每周5课，专项以档案为准）':'已设为 '+b.dataset.weeks+' 周周期：储备 '+w.gpp+' / 功率 '+w.power+' / 速度力量 '+w.speed+' / 转化 '+w.conversion,'ok');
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

/* ---------------- 优缺点诊断与个体化处方蓝图 ---------------- */
function analyzeStudent(s){
 const t=typingOf(s);
 const enriched=Object.assign({},s,{typingAdjust:t?t.adjust:null});
 const p=TrainingEngine.profile(enriched);
 const bp=TrainingEngine.buildBlueprint(enriched,p,t,{reference:state.reference,sessionDays:state.sessionDays});
 const weak=p.deficits.map(function(k){return {key:k,text:'补强优先：'+TrainingEngine.FOCUS[k][0]};}).concat(p.warnings.map(function(t){return {key:'profile',text:t};}));
 const strong=['项目 '+(s.specialty||'篮球')+' / 位置 '+(s.position||'待确认')+'；依据训练年限与技术熟练度定制抗阻结构'];
 if(t)t.dims.filter(function(d){return d.code;}).forEach(function(d){(d.exact?strong:weak).push(d.exact?'五维分型 '+d.code+' '+d.name+'：'+d.portrait:{key:'typing',text:'维度'+d.dim+'接近 '+d.code+' '+d.name+'（未完全达阈值）'});});
 if(t&&t.complete<5)weak.push({key:'typing',text:'五维分型缺数据：'+t.dims.filter(function(d){return !d.code;}).map(function(d){return '维度'+d.dim+'（'+d.missing.join('/')+'）';}).join('；')});
 ['vj','sprint30','agility'].forEach(function(k){if(num(s[k])) strong.push(({vj:'纵跳',sprint30:'30m',agility:'5-10-5折返（不是505）'})[k]+'：'+s[k]+'；同协议复测后判断变化');});
 if((s.exerciseHolds||[]).length)weak.push({key:'holds',text:'疼痛反馈暂停动作：'+s.exerciseHolds.map(exName).join('、')+'；请教练确认恢复后再解除'});
 if(s.goals)weak.push({key:'goal',text:'教练/运动员目标：'+s.goals});
 return {weak:weak,strong:strong,profile:p,blueprint:bp,typing:t?{code:t.code,dims:t.dims,notes:t.adjust.notes}:null};
}
function renderAnalysis(){
  const s=selectedStudent();
  if(!s){ $('#analysisArea').innerHTML='<div class="empty"><div class="big">◌</div>请先选择学生</div>'; return null; }
  const a=analyzeStudent(s);
  const bpHtml=a.blueprint?'<div class="analysis-box strong" style="margin-bottom:12px"><h5 style="color:var(--primary-dark)">◆ 个体化抗阻与周期定制蓝图（不同运动员生成不同动作与组次）</h5><ul>'+a.blueprint.pillars.map(function(x){return '<li>'+esc(x)+'</li>';}).join('')+'</ul></div>':'';
  $('#analysisArea').innerHTML =
    '<div class="flex-wrap" style="margin-bottom:15px"><span class="tag orange">'+esc(s.name)+'</span><span class="tag">'+esc(s.specialty||'篮球')+'</span><span class="tag purple">'+esc(studentLevel(s))+'</span><span class="tag gray">'+esc(s.position||'位置未填')+'</span>'+(a.blueprint?'<span class="tag green">'+esc(a.blueprint.splitLabel.split(' · ')[0])+'</span>':'')+'</div>'+
    bpHtml+
    '<div class="grid g2">'+
      '<div class="analysis-box weak"><h5 style="color:var(--primary-dark)">◆ 主要弱点</h5><ul>'+a.weak.map(function(w){ return '<li>'+esc(w.text)+'</li>'; }).join('')+'</ul></div>'+
      '<div class="analysis-box strong"><h5 style="color:var(--green)">◆ 现有优点</h5><ul>'+a.strong.map(function(t){ return '<li>'+esc(t)+'</li>'; }).join('')+'</ul></div>'+
    '</div>'+
    '<div class="hint" style="margin-top:13px;line-height:1.8">体测须按同协议、同动作幅度和日期比较；系统按五维分型、前后链与推拉结构、体型杠杆及专项位置差异化定制周课表、主辅项动作与组次曲线。</div>';
  return a;
}

/* ---------------- 主项 1RM 与阶梯 ---------------- */
function clusterPerSet(st){
  if(st && st.pattern && st.pattern.length) return st.pattern.reduce(function(a,b){ return a+b; }, 0);
  return (st.segments||1)*(st.reps||1);
}
function structReps(st){
  if(!st) return 0;
  return st.type==='cluster' ? st.sets*clusterPerSet(st) : st.sets*(st.reps+(st.plus||0));
}

/* ---------------- 计划生成 ---------------- */
const COND_VENUE_LABEL = { track:'田径场', indoor:'室内馆', both:'田径场（雨天改室内）' };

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
function clusterRestText(s,r){const sec=r&&r.struct&&r.struct.intraRest||15;return '单次间歇默认'+sec+' s；实时心率>'+clusterHRInfo(s).target+' bpm时每次+5 s（≤45 s）至回落，输出优先';}
/* 已生成计划也随心率参数实时刷新（不必重新生成） */
function syncClusterHR(day,s){if(!day||!day.rows)return;day.rows.forEach(function(r){if(!r.struct||r.struct.type!=='cluster'||!TrainingEngine.DUAL.includes(r.liftId)||!TrainingEngine.mutable(day,r))return;r.rest=clusterRestText(s,r);r.hrCue=clusterHRPhrase(s);});}
/* 群聚组：1 组 15 个单次，单次间歇默认 15 s，按实时心率延长 */
function clusterGenConfig(){
  const c=state.clusterGen||{};
  return {lifts:(c.lifts||[]).filter(function(k){return CLUSTER_GEN_LIFTS.some(function(x){return x[0]===k;});}),rest:clamp(Math.round(num(c.rest)||15),10,45)};
}
function renderClusterGen(){
  const host=$('#clusterGenBox'); if(!host) return;
  const c=clusterGenConfig();
  host.innerHTML=CLUSTER_GEN_LIFTS.map(function(x){return '<label class="chk"><input type="checkbox" class="cg-lift" value="'+x[0]+'"'+(c.lifts.includes(x[0])?' checked':'')+'><span>'+x[1]+'</span></label>';}).join('');
  $$('#clusterGenBox .cg-lift').forEach(function(cb){cb.addEventListener('change',function(){
    const lifts=$$('#clusterGenBox .cg-lift').filter(function(x){return x.checked;}).map(function(x){return x.value;});
    state.clusterGen={lifts:lifts,rest:clusterGenConfig().rest};saveState();
  });});
  if($('#clusterGenRest'))$('#clusterGenRest').value=c.rest;
}
if($('#clusterGenRest'))$('#clusterGenRest').addEventListener('change',function(){state.clusterGen={lifts:clusterGenConfig().lifts,rest:clamp(Math.round(num(this.value)||15),10,45)};this.value=state.clusterGen.rest;saveState();});
/* ---------------- 减载（deload） ---------------- */
function deloadConfig(){
  const d = state.deload || {};
  return { mode: d.mode||'phase', drop: d.drop==null?40:d.drop };
}
function generatePlan(){
 const s=selectedStudent();if(!s){toast('请先选择运动员','err');return;}
 if(!/^\d{4}-\d{2}-\d{2}$/.test(state.startDate)){toast('请填写计划起始日期','err');return;}
 if(totalWeeks()<=0){toast('请设置周期周数','err');return;}
 if(!state.available.length){toast('动作池为空','err');return;}
 if(state.plans.length>=1000){toast('已达1000份计划，请先备份并整理历史计划','err');return;}
 const config={reference:state.reference,phaseWeeks:state.phaseWeeks,sessionDays:state.sessionDays,startDate:state.startDate,competitionDate:state.competitionDate,specHours:state.specHours,specScheduleText:state.specScheduleText,cond:condConfig(),deload:deloadConfig(),clusterGen:clusterGenConfig(),available:state.available,equip:state.equip};
 const result=TrainingEngine.generate(s,config,{team:state.students});
 const before=JSON.stringify(state);
 if(!result.days.length){toast('可用日期与比赛冲突，未生成训练日','err');return;}
 const plan=Object.assign(result,{id:uid(),studentId:s.id,studentName:s.name,createdAt:new Date().toLocaleString('zh-CN'),level:studentLevel(s),config:JSON.parse(JSON.stringify(config)),analysis:analyzeStudent(s)});
 plan.days.forEach(function(d){syncClusterHR(d,s);});
 state.plans.unshift(plan);state.currentPlanId=plan.id;
 return finishStateSave(function(){
  renderAnalysis();renderPlan();renderOverview();renderStudents();fillRpeDays();
  toast('已生成 '+plan.days.length+' 个训练日'+(result.warnings.length?'，请查看计划提示':''),'ok');
 },function(){state=JSON.parse(before);});
}
function currentPlan(){ return state.plans.find(function(p){ return p.id===state.currentPlanId; })||state.plans[0]||null; }
function renderWeekPreview(p){
 if(!Array.isArray(p.calendar)||!p.calendar.length)return '';
 return '<details class="week-preview"><summary>周训练日历 · 含专项、比赛和休息日</summary><div class="table-wrap"><table><thead><tr><th>周次 / 分期</th>'+WEEKDAYS.slice(1).concat(WEEKDAYS[0]).map(function(d){return '<th>'+d+'</th>';}).join('')+'</tr></thead><tbody>'+p.calendar.map(function(w){
  return '<tr><th>第'+esc(w.week)+'周 · '+esc(w.blockName)+'</th>'+w.days.map(function(d){return '<td><small>'+esc(d.date.slice(5))+'</small><br>'+esc(d.label)+'</td>';}).join('')+'</tr>';
 }).join('')+'</tbody></table></div></details>';
}
function conditioningRows(p){
 const rows=[['周次','日期/星期','项目','组次/时长','强度','休息','备注']];
 (p.specialtySchedule||[]).forEach(function(r){rows.push(['每周',r.day,r.content,r.minutes?r.minutes+' min':'',r.level||'','','档案专项安排']);});
 (p.conditioning||[]).forEach(function(r){rows.push([r.week,r.dateStr+' '+r.weekday,r.name,r.dose,r.intensity,r.rest,r.note]);});
 return rows;
}
function renderConditioning(p){
 if(!p.conditioning)return '';
 const [head,...rows]=conditioningRows(p);
 return '<section class="week-preview" aria-label="专项体能独立排课"><b>专项体能 · 独立排课</b>'+(!rows.length?'<div class="hint">本计划未单独安排专项体能课。</div>':'<div class="table-wrap"><table><thead><tr>'+head.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>')+'</section>';
}
function renderPlan(){
 const p=currentPlan();if(!p){$('#planPreview').innerHTML='<div class="empty">尚未生成计划</div>';$('#planMeta').textContent='';return;}
 $('#planMeta').textContent=p.studentName+' · '+p.days.length+' 个训练日 · '+p.level+' · '+p.createdAt;
 const v4=TrainingEngine.currentPolicy(p);
 const warnings=(p.warnings||[]).concat(p.engineVersion===TrainingEngine.VERSION?[]:['这是历史版计划：原始内容保留；重新生成可使用新版规则']);
 const typingLine=p.typing?'<br><b>五维分型 '+esc(p.typing.code)+'</b>：'+p.typing.dims.filter(function(d){return d.code;}).map(function(d){return esc(d.code+' '+d.name+(d.exact?'':'（接近）'));}).join('、')+(p.typing.adjust&&p.typing.adjust.notes.length?'<br>配套：'+p.typing.adjust.notes.map(esc).join('；'):''):'';
 const bpLine=p.blueprint&&p.blueprint.pillars?'<br><b>个体化定制蓝图</b>：'+p.blueprint.pillars.map(esc).join(' ｜ '):'';
 const clusterLine=p.clusterPlan&&p.clusterPlan.lifts.length?'<br><b>预设群聚1×15</b>：'+p.clusterPlan.lifts.map(exName).map(esc).join('、')+' · 单次间歇默认'+esc(p.clusterPlan.rest)+' s，按实时心率延长 · 共'+esc(p.clusterPlan.rows)+'处':'';
 $('#planPreview').innerHTML='<div class="rule-banner">'+esc(TrainingEngine.RULES)+bpLine+typingLine+clusterLine+(warnings.length?'<br>'+warnings.map(esc).join('<br>'):'')+'</div>'+renderWeekPreview(p)+renderConditioning(p)+p.days.map(function(d,di){
  return '<div class="day-card"><div class="day-head"><div class="t">第'+esc(d.week)+'周 '+esc(d.dateStr)+' '+esc(d.weekday)+' · '+esc(d.title)+' · '+esc(d.phaseName)+(d.blockName?' · '+esc(d.blockName):'')+'</div>'+(v4&&d.status!=='locked'&&d.status!=='completed'?(!d.started&&d.rows.some(function(r){return r.olySwitch;})?'<button class="btn sm" data-start="'+di+'">按传统组开始</button>':'')+'<button class="btn sm" data-struct="'+di+'">计划组次</button>':'')+'<button class="btn sm" data-lock="'+di+'">'+(d.status==='locked'?'解除锁定':'锁定本课')+'</button></div><div class="hint">'+(!p.conditioning&&d.specialty?'专项：'+esc(d.specialty)+' · ':'')+esc(d.rationale||'')+'</div><div class="day-body">'+d.rows.map(function(r,ri){
   const mutable=TrainingEngine.mutable(d,r),dual=v4&&mutable&&TrainingEngine.DUAL.includes(r.liftId)&&r.olySwitch;
   const modes=dual?'<div class="oly-opts">'+[['cluster15','群聚1×15'],['trad3','传统3×3'],['trad5','传统3×5']].map(function(x){return '<button type="button" class="oly-chip" data-day="'+di+'" data-row="'+ri+'" data-set="'+x[0]+'" aria-pressed="'+(r.struct.type==='cluster'?x[0]==='cluster15':r.struct.preset!=='custom'&&x[0]===(r.struct.reps===5?'trad5':'trad3'))+'">'+x[1]+'</button>';}).join('')+'</div>'+(r.modeSource==='preview'?'<div class="hint">群聚预览；新课开始时恢复传统，做群聚请本课重新确认。</div>':r.modeSource==='plan'?'<div class="hint">生成计划时预设的群聚组：单次间歇默认'+esc(r.struct.intraRest||15)+' s，心率超上限自动延长；可点下方按钮实时监控。</div>':''):'';
   const monitor=mutable&&r.struct&&r.struct.type==='cluster'&&r.modeSource!=='preview'?'<button class="btn sm" data-monitor="'+di+'" data-row="'+ri+'">群聚实时监控（心率/间歇）</button>':'';
   const feedback=mutable&&r.liftId?'<button class="btn sm" data-feedback="'+di+'" data-row="'+ri+'">记录实际负荷/反馈</button>':'';
   const alt=r.alt?'<div class="alt-line">↓ '+esc((r.alt.down||[]).join(' / '))+'　↑ '+esc((r.alt.up||[]).join(' / '))+'</div>':'';
   return '<div class="ex-group">'+esc(r.group||r.g||'')+'</div><div class="ex-row'+(r.kind==='decel'||r.kind==='prehab'?' ex-prehab':'')+'"><div class="nm">'+esc(r.name)+modes+alt+monitor+feedback+(r.status==='completed'?'<div>已完成：'+esc(r.actual.weight)+' '+esc(r.unit||'kg')+' · '+esc(r.actual.sets)+'×'+esc(r.actual.reps)+' · RPE '+esc(r.actual.rpe)+(r.actual.powerLoss==null?'':' · 功率损失 '+esc(r.actual.powerLoss.toFixed(1))+'%')+'</div>':'')+'</div><div>'+esc(r.dose)+'</div><div>'+esc(r.intensity)+(r.plannedSource?'<div class="hint">'+esc(r.plannedSource)+(r.loadEstimate?' · '+esc(r.loadEstimate.value)+' '+esc(r.unit):'')+(r.source&&r.source!==r.plannedSource?'；'+esc(r.source):'')+'</div>':'')+'</div><div>'+esc(r.rest)+'</div><div class="ex-cues">'+esc(r.note)+'</div></div>';
  }).join('')+'</div></div>';
 }).join('');
 if(!renderPlan._delegated){renderPlan._delegated=true;$('#planPreview').addEventListener('click',function(ev){
  const t=ev.target;if(!t||!t.closest)return;
  let b=t.closest('[data-start]');if(b){startPlanDay(+b.dataset.start,true);return;}
  b=t.closest('[data-struct]');if(b){openStructModal(+b.dataset.struct);return;}
  b=t.closest('[data-set]');if(b){setOlyPreset(+b.dataset.day,+b.dataset.row,b.dataset.set);return;}
  b=t.closest('[data-monitor]');if(b){openClusterMonitor(+b.dataset.monitor,+b.dataset.row);return;}
  b=t.closest('[data-feedback]');if(b){openFeedback(+b.dataset.feedback,+b.dataset.row);return;}
  b=t.closest('[data-lock]');if(b){const d=currentPlan().days[+b.dataset.lock];if(d.status==='completed')return;const previous=d.status;d.status=d.status==='locked'?'planned':'locked';finishStateSave(renderPlan,function(){d.status=previous;renderPlan();});}
 });}
}
/* Propagated modes are previews, never an athlete-wide preference. */
function startPlanDay(di, notify){
 const p=currentPlan(),s=p&&getStudent(p.studentId),before=JSON.stringify(state);
 if(!s||!TrainingEngine.startSession(s,p,di))return false;
 return finishStateSave(function(){renderPlan();if(notify)toast('已开始本课：自动预览已恢复为传统组，本课仍可明确选择群聚','ok');return true;},function(){state=JSON.parse(before);});
}
function setOlyPreset(di,ri,key){
 const p=currentPlan(),s=p&&getStudent(p.studentId),before=JSON.stringify(state);
 if(!s)return;
 const changed=TrainingEngine.chooseMode(s,p,di,ri,key);
 if(!changed)return;
 p.days.forEach(function(d){syncClusterHR(d,s);});
 return finishStateSave(function(){renderPlan();toast(key==='cluster15'?'已选本课群聚；'+(changed-1)+'个后续同动作显示群聚预览，新课开始仍默认传统':'本课已切换为传统组，未来同动作的自动预览已清除','ok');},function(){state=JSON.parse(before);});
}
/* ---- 单次训练主项组次设置 ---- */
let structDayIndex = null;
function openStructModal(di){
 const p=currentPlan(),d=p&&p.days[di];if(!TrainingEngine.currentPolicy(p)||!d)return;
 structDayIndex=di;$('#structTitle').textContent='调整未完成组次 — '+d.dateStr;
 $('#structBody').innerHTML=d.rows.flatMap(function(r,ri){
  if(!r.liftId||!TrainingEngine.mutable(d,r))return [];
  const dual=r.olySwitch&&TrainingEngine.DUAL.includes(r.liftId);
  const preset=r.struct.type==='cluster'?'cluster15':r.struct.preset==='custom'?'custom':r.struct.reps===5?'trad5':'trad3';
  const mtp=r.liftId==='mid_thigh_pull';
  return '<tr data-row="'+ri+'"><td>'+esc(r.name+(r.segment?' · '+r.group:''))+'</td><td>'+(dual?'<select class="st-oly" data-current="'+preset+'"><option value="trad3"'+(preset==='trad3'?' selected':'')+'>传统3×3</option><option value="trad5"'+(preset==='trad5'?' selected':'')+'>传统3×5</option><option value="cluster15"'+(preset==='cluster15'?' selected':'')+'>群聚1×15</option><option value="custom"'+(preset==='custom'?' selected':'')+'>自定义组次</option></select>':'传统组')+'</td><td><input type="number" class="st-sets" min="1" max="8" value="'+r.struct.sets+'"'+(dual&&preset!=='custom'?' disabled':'')+'></td><td><input type="number" class="st-reps" min="1" max="20" value="'+(r.struct.type==='cluster'?15:r.struct.reps)+'"'+(dual&&preset!=='custom'?' disabled':'')+'></td><td colspan="4">'+(mtp?'中腿拉：3×3=150%悬垂高翻1RM，其他组次按普列平表反推基线后取负荷':r.liftId==='high_pull'?'杠铃高拉：与高翻同基准（3×3高翻+2.5 kg、3×5同高翻），改组次按普列平表换算':dual?'选“自定义组次”后可改组数/次数，按普列平表自动换算负荷；群聚请在课卡确认':'修改组数/次数后按普列平表自动换算负荷')+'</td></tr>';
 }).join('');$('#structMask').classList.add('on');
 $$('#structBody .st-oly').forEach(function(sel){sel.addEventListener('change',function(){const tr=sel.closest('tr');const on=sel.value==='custom';tr.querySelector('.st-sets').disabled=!on;tr.querySelector('.st-reps').disabled=!on;});});
}
function saveStruct(){
 const p=currentPlan(),day=p&&p.days[structDayIndex],s=p&&getStudent(p.studentId);
 if(!day||!s||!TrainingEngine.currentPolicy(p)||day.status==='locked'||day.status==='completed')return;
 const before=JSON.stringify(state);
 let changed=false;
 for(const tr of $$('#structBody tr')){
  const ri=Number(tr.dataset.row),row=day.rows[ri];
  if(!row||!TrainingEngine.mutable(day,row))continue;
  const select=tr.querySelector('.st-oly');
  if(select&&select.value==='custom'){
   const cs=Number(tr.querySelector('.st-sets').value),cr=Number(tr.querySelector('.st-reps').value);
   if(!Number.isInteger(cs)||cs<1||cs>8||!Number.isInteger(cr)||cr<1||cr>20){state=JSON.parse(before);toast('组数必须为1–8，次数必须为1–20的整数','err');return;}
   if(select.dataset.current!=='custom'||cs!==row.struct.sets||cr!==row.struct.reps)changed=!!TrainingEngine.chooseMode(s,p,structDayIndex,ri,'custom',{sets:cs,reps:cr})||changed;
   continue;
  }
  if(select){if(select.value!==select.dataset.current)changed=!!TrainingEngine.chooseMode(s,p,structDayIndex,ri,select.value)||changed;continue;}
  const sets=Number(tr.querySelector('.st-sets').value),reps=Number(tr.querySelector('.st-reps').value);
  if(!Number.isInteger(sets)||sets<1||sets>8||!Number.isInteger(reps)||reps<1||reps>20){state=JSON.parse(before);toast('组数必须为1–8，次数必须为1–20的整数','err');return;}
  changed=TrainingEngine.editTraditional(s,day,row,sets,reps)||changed;
 }
 const complete=function(){if(changed)renderPlan();$('#structMask').classList.remove('on');structDayIndex=null;};
 if(changed){p.days.forEach(function(d){syncClusterHR(d,s);});return finishStateSave(complete,function(){state=JSON.parse(before);});}
 complete();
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
 const p=currentPlan(),d=p&&$('#rpeDay').value!==''&&p.days[Number($('#rpeDay').value)];
 $('#rpeLift').innerHTML=d?d.rows.map(function(r,ri){return r.liftId&&TrainingEngine.mutable(d,r)?'<option value="'+ri+'">'+esc(r.name+(r.segment?' · '+r.group+' '+r.dose:''))+'</option>':'';}).join(''):'';
 syncSelectedFeedback();
}
function openFeedback(di,ri){
 const p=currentPlan(),d=p.days[di],r=d.rows[ri];
 if(r.modeSource==='preview'){
  toast('这是群聚预览。请先按传统组开始，或点该动作的“群聚1×15”确认本课','err');return;
 }
 $('#rpeStudent').value=p.studentId;fillRpeDays();$('#rpeDay').value=String(di);syncFeedbackLift();$('#rpeLift').value=String(ri);syncSelectedFeedback();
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
  $$('#actualRpeBtns button').forEach(function(b){ b.addEventListener('click',function(){ state.rpe.actual=parseInt(b.dataset.a,10); $('#rpeActual').value=String(state.rpe.actual); buildRpeButtons(); }); });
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
    return '<tr><td>'+esc(h.time)+'</td><td>'+esc(h.studentName)+'</td><td>'+esc(MAIN_LABEL[h.lift]||exName(h.lift))+'</td><td class="small">'+esc(h.struct||'—')+'</td><td>'+esc(h.planned)+' '+esc(h.unit||TrainingEngine.unit(h.lift))+'</td>'+
      '<td>'+esc(h.extra==null?'—':h.extra)+'</td><td>'+esc(h.target)+'</td><td>'+esc(h.actual)+'</td><td>'+esc(h.feel)+'</td>'+
      '<td>'+(h.peakHR?esc(h.peakHR)+(h.hrr?' <span class="small muted">('+esc(h.hrr)+'%)</span>':''):'—')+'</td>'+
      '<td class="small">'+esc(h.action||'—')+'</td>'+
      '<td><b>'+esc(h.next)+' '+esc(h.unit||TrainingEngine.unit(h.lift))+'</b></td><td><span class="delta '+cls+'">'+sign+esc(h.pct)+'%</span></td></tr>';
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
  const d=currentPlan()?.days[Number($('#rpeDay').value)],id=d?.rows[Number($('#rpeLift').value)]?.liftId;
  const rs=s&&s.regState?s.regState[id]:null;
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
function renderRegTable(){const host=$('#regTable');if(host)host.textContent='主项按计划百分点和实际完成推进；未达标不执行预定加重。速度、最大功率和专项的受控爆发项须填可比功率，损失≤5%才推进。辅助项按首组RIR或次数范围进阶。';}
function calcRPE(){
 const p=currentPlan(),s=getStudent($('#rpeStudent').value),di=$('#rpeDay').value===''?-1:Number($('#rpeDay').value);
 if(!s||!p||p.studentId!==s.id||!p.days[di]){toast('请选择该运动员的关联训练日','err');return;}
 const ri=$('#rpeLift').value===''?-1:Number($('#rpeLift').value);
 const row=p.days[di].rows[ri];if(!row){toast('本课没有该动作','err');return;}
 if(row.modeSource==='preview'){toast('群聚预览未确认，请回计划卡按传统组开始或确认群聚','err');return;}
 if(_saveTimer){clearTimeout(_saveTimer);_saveTimer=null;}
 const backup=JSON.stringify(state);
 try{
 const actual={weight:num($('#rpePlanned').value),sets:num($('#rpeSets').value),reps:num($('#rpeRepsPerSet').value),rpe:num($('#rpeActual').value),sessionRpe:num($('#rpeSession').value),intensity:state.rpe.feel==='非常吃力'?'high':$('#rpeIntensity').value,quality:$('#rpeQuality').value==='good'?true:$('#rpeQuality').value==='poor'?false:null,pain:$('#rpeQuality').value==='pain',firstRir:num($('#rpeFirstRir').value),bestPower:row.policy?.gate?num($('#rpeBestPower').value):null,outputPower:row.policy?.gate?num($('#rpeOutputPower').value):null,date:p.days[di].dateStr};
 if(row.struct&&row.struct.type==='cluster'){const hr=clusterHRFromForm(s,row,actual.sets);if(hr)actual.clusterHR=hr;}
 const h=TrainingEngine.feedback(s,p,di,ri,actual);
 state.rpeHistory.unshift({id:h.id,time:h.time,studentId:s.id,studentName:s.name,lift:row.liftId,unit:h.unit,planned:h.weight,extra:null,target:row.targetRpe||8,actual:h.rpe,feel:state.rpe.feel,next:h.nextWeight,pct:h.weight?Math.round((h.nextWeight/h.weight-1)*1000)/10:0,action:h.action,struct:TrainingEngine.mode(row.struct),peakHR:num($('#rpePeakHR').value)??(actual.clusterHR?actual.clusterHR.maxHr:null)});
 return finishStateSave(function(){
 $('#rpeResult').innerHTML='<div class="result-card">'+esc(h.action)+'；下次参考 '+esc(h.nextWeight)+' '+esc(h.unit)+' × '+esc(h.nextReps)+(h.nextIntraRest?'；下次单次间歇起点 '+esc(h.nextIntraRest)+' s（心率'+esc({good:'恢复良好',moderate:'恢复一般',strained:'恢复不足'}[h.hrStatus]||'')+'）':'')+'；更新 '+h.updated+' 条后续同动作记录。实测1RM保留。</div>';
 renderPlan();renderRpeHistory();renderStudents();toast('已保存实际训练反馈','ok');
 },function(){state=JSON.parse(backup);});
 }catch(e){state=JSON.parse(backup);toast(e.message,'err');}
}

$('#rpeCalcBtn').addEventListener('click',calcRPE);
$('#rpeActual').addEventListener('input',function(){state.rpe.actual=num(this.value);buildRpeButtons();});
$('#rpeResetBtn').addEventListener('click',function(){ $('#rpeActual').value=''; $('#rpePlanned').value=''; $('#rpeExtra').value=''; $('#rpePeakHR').value=''; $('#rpeRecHR').value=''; $('#rpeFirstRir').value=''; $('#rpeBestPower').value=''; $('#rpeOutputPower').value=''; $('#rpeResult').innerHTML=''; state.rpe={target:8,actual:null,feel:'适中'}; buildRpeButtons(); syncRpeStruct(); });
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
  const decel=EXERCISES.filter(function(e){ return e.cat==='减速防伤'&&avail.has(e.id); }).length;
  const main=EXERCISES.filter(function(e){ return e.main&&avail.has(e.id); }).length;
  const mainTotal=EXERCISES.filter(function(e){ return e.main; }).length;
  el.innerHTML='<span class="tag orange">主项 '+main+'/'+mainTotal+'</span><span class="tag purple">增强式 '+plyo+'</span><span class="tag">减速防伤 '+decel+'</span><span class="tag">速度灵敏 '+speed+'</span><span class="tag green">总计 '+avail.size+'</span>';
}
if($('#libSearch')) $('#libSearch').addEventListener('input',function(){ state.libKeyword=this.value; renderLibrary(); });
if($('#libOnlyActive')) $('#libOnlyActive').addEventListener('change',function(){ state.libOnlyActive=this.checked; renderLibrary(); });
if($('#selAllLib')) $('#selAllLib').addEventListener('click',function(){ state.available=TrainingEngine.CURATED.filter(function(k){return !!getEx(k);}); saveState(); renderLibrary(); renderOverview(); toast('已启用全部动作','ok'); });
if($('#selNoneLib')) $('#selNoneLib').addEventListener('click',function(){ if(!confirm('清空动作池后无法生成计划，确定？')) return; state.available=[]; saveState(); renderLibrary(); renderOverview(); });
if($('#applyEquip')) $('#applyEquip').addEventListener('click',applyEquipToAvailable);
if($('#equipAll')) $('#equipAll').addEventListener('click',function(){ state.equip=EQUIPMENTS.map(function(e){ return e.id; }); saveState(); renderEquip(); });
if($('#equipNone')) $('#equipNone').addEventListener('click',function(){ state.equip=['body','track']; saveState(); renderEquip(); });

/* ---------------- 独立专项体能配置 ---------------- */
function renderCondConfig(){
 const c=condConfig();['perWeek','venue','focus','metcon','discrete'].forEach(function(k){const id={perWeek:'condPerWeek',venue:'condVenue',focus:'condFocus',metcon:'condMetcon',discrete:'condDiscrete'}[k];const el=$('#'+id);if(el){if(k==='discrete')el.checked=c[k];else el.value=String(c[k]);}});
 const d=deloadConfig();$('#deloadMode').value=d.mode;$('#deloadDrop').value=d.drop;
 $('#condHint').textContent='每周最多1次，单列安排，不计入力量课；已有专项或比赛/疲劳时不叠加。Met只使用同区域动作，不混上下肢。';
 $('#deloadHint').textContent='12周储备模板第6周约减量20%、第12周约减量50%；其他周期按设置。比赛前后及疲劳时额外降量，正常进阶不由减量课推进。';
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
 const calendar=[['周次','阶段','分期','周一','周二','周三','周四','周五','周六','周日']].concat((p.calendar||[]).map(function(w){return [w.week,w.phaseName,w.blockName].concat(w.days.map(function(d){return d.date+' '+d.label;}));}));
 const overview=[[{__title:'专项体能训练 · 周期化计划'}],['运动员',p.studentName,'专项',s.specialty||'篮球','位置',s.position||'—'],['教练',state.coach.name||'—','生成时间',p.createdAt],['引擎版本',p.engineVersion||'历史版'],['规则',TrainingEngine.RULES],['专项侧重',p.profile?p.profile.focus:'历史记录'],['负荷原则','优先本动作实测或同动作记录；缺失时由相关动作估算e1RM，无参考时用轻量/减载/自重起步。按实际RPE和完成质量更新，功率项仍有独立输出门槛。'],['群聚心率',clusterHRPhrase(s)],['限制',s.restrictions||s.notes||'—']];
 (p.warnings||[]).forEach(function(w){overview.push(['提示',w]);});
 if(p.blueprint&&p.blueprint.pillars){overview.push(['个体化定制蓝图',p.blueprint.pillars.join('；')]);}
 if(p.typing){overview.push(['五维分型',p.typing.code]);p.typing.dims.forEach(function(d){overview.push(['维度'+d.dim+' '+d.title,d.code?d.code+' '+d.name+(d.exact?'':'（接近）')+'：'+d.portrait:'数据不足：缺 '+d.missing.join('、')]);});(p.typing.adjust.notes||[]).forEach(function(n){overview.push(['分型配套',n]);});}
 if(p.clusterPlan&&p.clusterPlan.lifts.length)overview.push(['预设群聚1×15',p.clusterPlan.lifts.map(exName).join('、')+'；单次间歇默认'+p.clusterPlan.rest+' s，按实时心率延长；下次负荷按RPE+心率调控']);
 const daily=[['阶段','分期','周','日期','主题','板块','动作','组次','计划%1RM','1RM/e1RM参考值','初始负荷依据','目标RPE','计划首组公斤数','当前首组公斤数','强度/重量','单位','间歇','依据/要点','状态','实际重量','实际组数','实际最低次数','实际RPE','首组RIR','功率损失%','负荷来源','排课理由']];
 p.days.forEach(function(d){d.rows.forEach(function(r){daily.push([d.phaseName,d.blockName||'',d.week,d.dateStr,d.title,r.group||r.g,r.name,r.dose+(r.modeSource==='preview'?'（预览，需本课确认）':''),r.plannedPct??'',r.loadEstimate?.value??'',r.plannedSource??'',r.targetRpe??'',r.plannedWeight??'',r.weight??'',r.intensity,r.unit||'—',r.rest,r.note,r.status||'planned',r.actual?r.actual.weight:'',r.actual?r.actual.sets:'',r.actual?r.actual.reps:'',r.actual?r.actual.rpe:'',r.actual?.firstRir??'',r.actual?.powerLoss??'',r.source||'',d.rationale||'']);});});
 const progress=[['时间','动作','重量','单位','组数','次数','RPE','下次重量','下次次数','处理']];
 (s.trainingHistory||[]).forEach(function(h){progress.push([h.time,exName(h.exerciseId),h.weight,h.unit,h.sets,h.reps,h.rpe,h.nextWeight,h.nextReps,h.action]);});
 const refs=[['文献 / 实践依据','可支持内容及边界']].concat(REFERENCES.map(function(r){return [r.t,r.k];}));
 return [{name:'计划总览',rows:overview,widths:[18,80,18,28,12,22]},...(p.calendar?[{name:'周训练日历',rows:calendar,widths:[8,26,18,34,34,34,34,34,34,34]}]:[]),{name:'逐日计划',rows:daily,widths:[26,18,7,14,30,20,26,24,15,17,38,12,18,18,46,16,25,70,14,12,12,12,12,12,14,48,65]},...(p.conditioning?[{name:'独立专项体能',rows:conditioningRows(p),widths:[10,23,38,23,24,20,55]}]:[]),{name:'实际负荷与推进',rows:progress,widths:[26,28,12,16,10,10,10,14,14,55]},{name:'文献依据',rows:refs,widths:[80,100]}];
}
function exportPlan(){
  const p=currentPlan();
  if(!p){ toast('请先生成计划','err'); return; }
  downloadXlsx(planSheets(p),'篮球体能计划_'+p.studentName+'_'+p.createdAt.slice(0,10)+'.xlsx');
}
$('#exportPlanBtn').addEventListener('click',exportPlan);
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
  toast('已下载本机副本：'+state.students.length+' 名学生、'+state.plans.length+' 份计划','ok');
}
function importBackup(file){
  if(ONLINE_SHARED){ toast('在线版通过登录读取共享数据；如需恢复历史备份，请联系维护者。','err'); return; }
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
      const saved=persistState(candidate);
      const complete=function(){
        if(_saveTimer){clearTimeout(_saveTimer);_saveTimer=null;}
        state=candidate;toast('导入成功，正在刷新…','ok');setTimeout(function(){location.reload();},600);
      };
      if(saved&&saved.then)return saved.then(complete,function(e){toast('导入失败：'+e.message,'err');});
      complete();
    }catch(e){ toast('导入失败：'+e.message,'err'); }
  };
  reader.onerror=function(){ toast('文件读取失败','err'); };
  reader.readAsText(file);
}
if($('#backupBtn')) $('#backupBtn').addEventListener('click',exportBackup);
if(!ONLINE_SHARED){
  $('#offlineImportControls').hidden=false;
  $('#importBtn').addEventListener('click',function(){ $('#importFile').click(); });
  $('#importFile').addEventListener('change',function(){ const f=this.files[0]; if(f) importBackup(f); this.value=''; });
}else{
  // Online recovery is a maintenance operation; do not expose a full-state import control.
  $('#offlineImportControls').remove();
}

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
  renderEquip(); renderLibrary(); renderCondConfig(); bindCondInputs(); renderClusterGen(); renderRefs(); renderPlan();
  renderRegTable();
  setupLocalFileDesktopGuide();
  if(!state.coach.name) showLogin();
  else if(!state.students.length) setTimeout(function(){ toast('先从「学生档案」新建学生开始'); },700);
}

var _fileGuideReady = false;
var BARBELL_ICON_SVG_INLINE = '<svg viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
  '<rect x="4" y="4" width="120" height="120" rx="28" fill="#182338"/>' +
  '<path d="M27 23L29.2 28.8L35 31L29.2 33.2L27 39L24.8 33.2L19 31L24.8 28.8Z" fill="#fde047"/>' +
  '<path d="M101 89L102.6 93.4L107 95L102.6 96.6L101 101L99.4 96.6L95 95L99.4 93.4Z" fill="#38bdf8"/>' +
  '<g transform="translate(64 64) rotate(-36) scale(0.90) translate(-64 -64)">' +
  '<path d="M30 64Q64 59.5 98 64" fill="none" stroke="#0f172a" stroke-width="13.5" stroke-linecap="round"/>' +
  '<path d="M30 64Q64 59.5 98 64" fill="none" stroke="#e2e8f0" stroke-width="7.2" stroke-linecap="round"/>' +
  '<rect x="-5" y="59" width="11" height="11" rx="4.5" fill="#cbd5e1" stroke="#0f172a" stroke-width="3.4"/>' +
  '<rect x="122" y="59" width="11" height="11" rx="4.5" fill="#cbd5e1" stroke="#0f172a" stroke-width="3.4"/>' +
  '<rect x="2" y="54" width="7" height="21" rx="3" fill="#e2e8f0" stroke="#0f172a" stroke-width="3.2"/>' +
  '<rect x="119" y="54" width="7" height="21" rx="3" fill="#e2e8f0" stroke="#0f172a" stroke-width="3.2"/>' +
  '<rect x="8" y="46" width="9.5" height="37" rx="4.8" fill="#f59e0b" stroke="#0f172a" stroke-width="3.4"/>' +
  '<rect x="110.5" y="46" width="9.5" height="37" rx="4.8" fill="#f59e0b" stroke="#0f172a" stroke-width="3.4"/>' +
  '<rect x="16.5" y="39" width="11" height="51" rx="5.5" fill="#2563eb" stroke="#0f172a" stroke-width="3.5"/>' +
  '<rect x="100.5" y="39" width="11" height="51" rx="5.5" fill="#2563eb" stroke="#0f172a" stroke-width="3.5"/>' +
  '<rect x="26.5" y="31" width="13.5" height="66" rx="6.5" fill="#ff5722" stroke="#0f172a" stroke-width="3.8"/>' +
  '<rect x="88" y="31" width="13.5" height="66" rx="6.5" fill="#ff5722" stroke="#0f172a" stroke-width="3.8"/>' +
  '</g></svg>';

function openOfflineDesktopAppModal(){
  let mask = document.getElementById ? document.getElementById('offlineAppGuideMask') : null;
  if(mask){ mask.classList.add('on'); return; }
  const appArg = '--app="' + String((location && location.href) || '').replace(/"/g, '%22') + '"';
  mask = document.createElement('div');
  mask.id = 'offlineAppGuideMask';
  mask.className = 'mask on';
  mask.innerHTML =
    '<div class="modal" style="width:min(580px,94vw)">' +
      '<div class="modal-head"><h3>制作桌面应用 · 在独立桌面应用中打开</h3><button class="x" id="closeOfflineAppGuide" type="button">×</button></div>' +
      '<div class="modal-body" style="padding:20px 24px">' +
        '<div style="display:flex;align-items:center;gap:16px;margin-bottom:16px;padding-bottom:14px;border-bottom:1px solid var(--line)">' +
          '<div style="width:76px;height:76px;flex:0 0 76px;border-radius:18px;overflow:hidden;box-shadow:0 8px 22px rgba(15,23,42,.2)">' + BARBELL_ICON_SVG_INLINE + '</div>' +
          '<div>' +
            '<div style="font-weight:700;font-size:16px;margin-bottom:4px">专项体能训练工作台 · 卡通杠铃桌面版</div>' +
            '<span class="tag green" style="font-weight:600">纯净无安装包 · 零脚本 · 杀毒软件 100% 放行</span>' +
            '<div class="hint" style="margin-top:6px">无需下载任何安装程序，按下方任一方式即可生成独立桌面软件窗口并在桌面应用中打开：</div>' +
          '</div>' +
        '</div>' +
        '<div style="background:var(--primary-soft);border:1px solid #ffdfd0;border-radius:12px;padding:14px 16px;margin-bottom:12px;line-height:1.75">' +
          '<div style="font-weight:700;color:var(--primary-dark);margin-bottom:4px">方式一（推荐）：一键生成【卡通杠铃桌面图标】并在桌面应用中打开</div>' +
          '<div class="small" style="color:var(--ink-2)">点击下方按钮打开线上独立工作台，直接点一次<b>「立即安装」</b>即可在电脑桌面生成<b>奥运卡通杠铃图标</b>，并自动在无地址栏的<b>独立桌面软件窗口</b>中打开（安装后自动完整缓存到本机，后续永久断网也能直接双击桌面杠铃图标打开）。</div>' +
          '<div class="flex-wrap" style="margin-top:10px;gap:8px">' +
            '<a class="btn primary sm" href="https://zrz400hurdle.github.io/Physical-Training/?install=1" target="_blank" rel="noopener" style="text-decoration:none;display:inline-flex;align-items:center;gap:6px">' +
              '<span style="width:16px;height:16px;display:inline-flex">' + BARBELL_ICON_SVG_INLINE + '</span><span>一键前往生成杠铃桌面应用 ↗</span>' +
            '</a>' +
            '<button class="btn sm" id="offlineGuideBackupBtn" type="button">导出当前本机数据备份（JSON）</button>' +
          '</div>' +
        '</div>' +
        '<div style="background:var(--panel-2);border:1px solid var(--line);border-radius:12px;padding:14px 16px;line-height:1.75">' +
          '<div style="font-weight:700;margin-bottom:4px">方式二（纯本地无网）：直接把当前离线网页制作为独立桌面应用窗口</div>' +
          '<div class="small muted">' +
            '1. <b>Chrome 浏览器</b>：点击右上角 <b>⋮ →「投放、保存并分享」（或「更多工具」）→「创建快捷方式…」</b>，勾选 <b>☑ 在窗口中打开</b> 后点「创建」，桌面即生成独立软件快捷方式，双击直接在桌面应用窗口中打开。<br>' +
            '2. <b>Edge / 桌面快捷方式独立窗口模式</b>：也可右键本文件发送到桌面快捷方式，若需无边框独立软件窗口启动，可复制下方纯文本窗口参数填入快捷方式目标末尾：' +
          '</div>' +
          '<div style="margin-top:8px;display:flex;gap:8px;align-items:center">' +
            '<input id="offlineAppArgInput" readonly style="flex:1;font-size:12px;padding:6px 9px;border:1px solid var(--line);border-radius:8px;background:#fff;color:var(--ink-2)" value="">' +
            '<button class="btn sm" id="copyOfflineAppArgBtn" type="button">复制窗口参数</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>';
  document.body.appendChild(mask);
  const argInput = mask.querySelector('#offlineAppArgInput');
  if(argInput) argInput.value = appArg;
  const closeBtn = mask.querySelector('#closeOfflineAppGuide');
  if(closeBtn) closeBtn.addEventListener('click', function(){ mask.classList.remove('on'); });
  const bkBtn = mask.querySelector('#offlineGuideBackupBtn');
  if(bkBtn) bkBtn.addEventListener('click', exportBackup);
  const copyBtn = mask.querySelector('#copyOfflineAppArgBtn');
  if(copyBtn) copyBtn.addEventListener('click', function(){
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(appArg).then(function(){ toast('已复制独立应用窗口启动参数','ok'); }).catch(function(){});
    } else if(argInput && argInput.select){
      argInput.select();
      try{ document.execCommand('copy'); toast('已复制独立应用窗口启动参数','ok'); }catch(e){}
    }
  });
  mask.addEventListener('click', function(e){ if(e.target === mask) mask.classList.remove('on'); });
}

function setupLocalFileDesktopGuide(){
  if(_fileGuideReady || !location || location.protocol !== 'file:') return;
  _fileGuideReady = true;
  const isAppWindow = Boolean(
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
    (window.menubar && window.menubar.visible === false)
  );
  const topActions = $('.top-actions');
  if(topActions){
    const pill = document.createElement('span');
    pill.id = 'fileModePill';
    pill.className = 'tag green';
    pill.style.fontWeight = '600';
    pill.textContent = isAppWindow ? '● 桌面独立应用运行中（本机离线存储）' : '● 本机离线网页模式';
    if(topActions.insertBefore && topActions.firstChild) topActions.insertBefore(pill, topActions.firstChild);
    else topActions.appendChild(pill);

    if(!isAppWindow){
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'fileDesktopAppBtn';
      btn.className = 'btn sm primary';
      btn.style.display = 'inline-flex';
      btn.style.alignItems = 'center';
      btn.style.gap = '6px';
      btn.innerHTML = '<span style="width:16px;height:16px;display:inline-flex;border-radius:4px;overflow:hidden">' + BARBELL_ICON_SVG_INLINE + '</span><span>制作桌面应用 · 在桌面应用中打开</span>';
      btn.addEventListener('click', openOfflineDesktopAppModal);
      if(topActions.insertBefore && pill.nextSibling) topActions.insertBefore(btn, pill.nextSibling);
      else topActions.appendChild(btn);
    }
  }
  const overview = $('#view-overview');
  let hideBanner = false;
  try{ hideBanner = localStorage.getItem('pt_hide_file_app_bar') === '1'; }catch(e){}
  if(overview && !isAppWindow && !hideBanner){
    const bar = document.createElement('div');
    bar.id = 'offlineAppGuideBar';
    bar.className = 'card';
    bar.style.marginBottom = '14px';
    bar.style.borderColor = '#ffdfd0';
    bar.style.background = 'linear-gradient(90deg,#fff7f3 0%,#ffffff 100%)';
    bar.innerHTML =
      '<div class="card-body tight" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:11px 16px">' +
        '<div style="display:flex;align-items:center;gap:10px">' +
          '<span style="width:28px;height:28px;flex:0 0 28px;border-radius:7px;overflow:hidden;display:inline-flex">' + BARBELL_ICON_SVG_INLINE + '</span>' +
          '<span class="small"><b>提示：当前正在浏览器标签页中打开离线网页。</b>无需下载安装包，可一键制作为带<b>卡通杠铃图标</b>的桌面应用并在独立软件窗口中打开。</span>' +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:8px">' +
          '<button class="btn sm primary" id="bannerMakeDesktopBtn" type="button">制作桌面应用并在应用中打开</button>' +
          '<button class="btn sm ghost" id="bannerHideDesktopBtn" type="button" title="不再提示">×</button>' +
        '</div>' +
      '</div>';
    if(overview.insertBefore && overview.firstChild) overview.insertBefore(bar, overview.firstChild);
    else overview.appendChild(bar);
    const openB = bar.querySelector('#bannerMakeDesktopBtn');
    if(openB) openB.addEventListener('click', openOfflineDesktopAppModal);
    const hideB = bar.querySelector('#bannerHideDesktopBtn');
    if(hideB) hideB.addEventListener('click', function(){
      try{ localStorage.setItem('pt_hide_file_app_bar', '1'); }catch(e){}
      bar.remove();
    });
  }
}
window.addEventListener('beforeunload',function(event){
 if(ONLINE_SHARED&&(_saveTimer||(sharedSync&&(sharedSync.writing||sharedSync.storageError)))){event.preventDefault();event.returnValue='';return;}
 if(_saveTimer){clearTimeout(_saveTimer);_saveTimer=null;try{persistState(state);}catch(e){}}
});
if(!ONLINE_SHARED)init();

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
 $('#hrCalOut').innerHTML='<div class="hr-cal-num">'+esc(i.target)+'<small>bpm</small></div><div class="hr-cal-meta">个人恢复心率参考（待校准）：'+esc(i.basis)+'；约'+esc(i.pctMax)+'% HRmax。<br>'+esc(i.zone)+'<br>单次间歇默认15 s；间歇结束时实时心率仍高于该数值则每次+5 s（≤45 s），输出或技术下降即停止；群聚下次负荷按RPE＋心率恢复共同调控，心率单独不授权加重。1×15与心率公式均不是现有研究验证的普适最优处方。</div>';
}
function applyHRCal(){
  const s=selectedStudent();
  if(!s){ toast('请先在「学生档案」选择或新建运动员','err'); return; }
  const before=JSON.stringify(state),o=hrCalObj();
  ['hrpeak','hrmax','hr','clustermode','clusterhr','clusterpct'].forEach(function(k){ s[k]=o[k]; });
  state.plans.filter(function(p){return p.studentId===s.id;}).forEach(function(p){p.days.forEach(function(d){syncClusterHR(d,s);});});
  return finishStateSave(function(){calcHRCal();renderStudents();renderPlan();toast('已保存：'+(s.name||'该运动员')+' 群聚组心率上限 '+clusterHRInfo(s).target+' bpm','ok');},function(){state=JSON.parse(before);});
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
 const p=currentPlan(),d=p&&$('#rpeDay').value!==''&&p.days[Number($('#rpeDay').value)],r=d&&$('#rpeLift').value!==''&&d.rows[Number($('#rpeLift').value)];
 $('#rpeActual').value='';state.rpe.actual=null;state.rpe.feel='适中';
 $('#rpeQuality').value='unknown';$('#rpeIntensity').value='normal';$('#rpeSession').value='';
 $('#rpePowerFields').hidden=!r?.policy?.gate; $('#rpeBestPower').value='';$('#rpeOutputPower').value='';$('#rpeFirstRir').value='';
 const cluster=!!(r&&r.struct&&r.struct.type==='cluster');
 if($('#rpeClusterFields')){
  $('#rpeClusterFields').hidden=!cluster;
  const log=cluster?clusterLogs[p.id+'|'+d.dateStr+'|'+r.id]:null;
  $('#rpeClAvgRest').value=log?log.avgRest:'';$('#rpeClMaxHr').value=log?log.maxHr:'';$('#rpeClExtended').value=log?log.extended:'';
  if($('#rpeClTarget'))$('#rpeClTarget').value=cluster?clusterHRInfo(getStudent(p.studentId)).target+' bpm · 起点 '+(r.struct.intraRest||15)+' s':'';
 }
 if(!r){buildRpeButtons();return;}
 $('#rpePlanned').value=r.weight==null?'':r.weight;$('#rpeSets').value=r.struct.type==='cluster'?r.struct.segments:r.struct.sets;$('#rpeRepsPerSet').value=r.struct.reps;
 if(cluster){const log=clusterLogs[p.id+'|'+d.dateStr+'|'+r.id];if(log)$('#rpeSets').value=log.reps;}
 state.rpe.target=r.targetRpe||8;buildRpeButtons();
 $('#rpeLoadUnit').textContent='实际负荷单位：'+(r.unit||TrainingEngine.unit(r.liftId))+'；记录工作组最低完成次数。'+(r.modeSource==='preview'?' 群聚预览未确认。':'')+(r.source?' 负荷来源：'+r.source+'。':'');
}
if(state.migrationNotices&&state.migrationNotices.length)$('#planPreview').innerHTML='<div class="rule-banner">'+state.migrationNotices.map(esc).join('<br>')+'</div>'+$('#planPreview').innerHTML;

/* ================= 群聚组实时监控：单次间歇默认15 s，心率高于个人上限时每次+5 s（≤45 s） ================= */
function clusterHRFromForm(s,row,sets){
 const avg=num($('#rpeClAvgRest').value),max=num($('#rpeClMaxHr').value)??num($('#rpePeakHR').value),rec=num($('#rpeRecHR').value),ext=num($('#rpeClExtended').value);
 if(avg==null&&max==null&&rec==null&&ext==null)return null;
 return {target:clusterHRInfo(s).target,maxHr:max,recHr:rec,avgRest:avg,baseRest:row.struct.intraRest||15,extended:ext||0,reps:num(sets)||15};
}
var clusterMon=null;
function openClusterMonitor(di,ri){
 const p=currentPlan(),d=p&&p.days[di],r=d&&d.rows[ri],s=p&&getStudent(p.studentId);
 if(!r||!s||!r.struct||r.struct.type!=='cluster'||!$('#clusterMonMask'))return;
 if(clusterMon&&clusterMon.timer)clearInterval(clusterMon.timer);
 const info=clusterHRInfo(s);
 clusterMon={key:p.id+'|'+d.dateStr+'|'+r.id,di:di,ri:ri,target:info.target,base:r.struct.intraRest||15,rep:0,rests:[],hrs:[],extended:0,remaining:0,planned:0,extThis:false,timer:null,last:null,maxHr:null};
 $('#clusterMonTitle').textContent=r.name+' · 群聚1×15 实时监控';
 $('#clusterMonInfo').textContent='当前首组 '+(r.weight==null?'—':r.weight+' '+r.unit)+' · 个人恢复心率上限 '+info.target+' bpm（'+info.basis+'） · 单次间歇起点 '+clusterMon.base+' s；倒计时结束时若当前心率仍高于上限，自动+5 s（单次最长45 s）。心率只辅助，技术或速度下降立即结束本组。';
 $('#clusterMonHr').value='';
 renderClusterMon('准备第 1 次：完成后点「完成本次」开始计时');
 $('#clusterMonMask').classList.add('on');
}
function renderClusterMon(status){
 const m=clusterMon;if(!m)return;
 $('#clusterMonRep').textContent=m.rep+' / 15';
 $('#clusterMonClock').textContent=m.remaining>0?m.remaining+' s':'—';
 if(status)$('#clusterMonStatus').textContent=status;
 const avg=m.rests.length?Math.round(m.rests.reduce(function(a,b){return a+b;},0)/m.rests.length*10)/10:null;
 $('#clusterMonSummary').textContent='已完成 '+m.rep+' 次 · 平均单次间歇 '+(avg==null?'—':avg+' s')+' · 因心率延长 '+m.extended+' 次 · 记录最高心率 '+(m.maxHr==null?'—':m.maxHr+' bpm');
}
function clusterMonHr(){const v=num($('#clusterMonHr').value);if(v!=null&&v>=40&&v<=230){clusterMon.maxHr=Math.max(clusterMon.maxHr||0,v);return v;}return null;}
function clusterMonTick(){
 const m=clusterMon;if(!m)return;
 m.remaining--;
 if(m.remaining>0){renderClusterMon();return;}
 const hr=clusterMonHr();
 if(hr!=null&&hr>m.target&&m.planned+5<=45){
  m.remaining=5;m.planned+=5;if(!m.extThis){m.extThis=true;m.extended++;}
  renderClusterMon('心率 '+hr+' bpm > 上限 '+m.target+'：间歇延长 5 s（本次共 '+m.planned+' s）');return;
 }
 clearInterval(m.timer);m.timer=null;m.remaining=0;
 renderClusterMon(hr!=null&&hr>m.target?'已达单次间歇上限45 s，心率仍偏高：建议提前结束本组或下次减重':'✔ 可以开始第 '+(m.rep+1)+' 次'+(hr!=null?'（心率 '+hr+' bpm）':'（未录入心率，按默认间歇）'));
 if(navigator.vibrate)try{navigator.vibrate(200);}catch(e){}
}
function clusterMonDone(){
 const m=clusterMon;if(!m)return;
 const now=Date.now();
 if(m.last!=null)m.rests.push(Math.round((now-m.last)/1000));
 const hr=clusterMonHr();if(hr!=null)m.hrs.push(hr);
 m.rep++;m.last=now;
 if(m.timer){clearInterval(m.timer);m.timer=null;}
 if(m.rep>=15){m.remaining=0;renderClusterMon('15 次完成，点「完成并填入反馈」');return;}
 m.planned=m.base;m.remaining=m.base;m.extThis=false;
 m.timer=setInterval(clusterMonTick,1000);
 renderClusterMon('间歇计时中：请在倒计时结束前录入当前心率');
}
function clusterMonFinish(){
 const m=clusterMon;if(!m)return;
 if(m.timer){clearInterval(m.timer);m.timer=null;}
 if(!m.rep){toast('尚未完成任何单次','err');return;}
 const avg=m.rests.length?Math.round(m.rests.reduce(function(a,b){return a+b;},0)/m.rests.length*10)/10:m.base;
 clusterLogs[m.key]={reps:m.rep,avgRest:avg,maxHr:m.maxHr,extended:m.extended};
 $('#clusterMonMask').classList.remove('on');
 openFeedback(m.di,m.ri);
 toast('已填入群聚监控：'+m.rep+' 次 · 平均间歇 '+avg+' s · 延长 '+m.extended+' 次；补充RPE与质量后保存','ok');
}
if($('#clusterMonDone'))$('#clusterMonDone').addEventListener('click',clusterMonDone);
if($('#clusterMonFinish'))$('#clusterMonFinish').addEventListener('click',clusterMonFinish);
if($('#clusterMonClose'))$('#clusterMonClose').addEventListener('click',function(){if(clusterMon&&clusterMon.timer)clearInterval(clusterMon.timer);$('#clusterMonMask').classList.remove('on');});
if($('#clusterMonHr'))$('#clusterMonHr').addEventListener('input',function(){if(clusterMon)clusterMonHr();renderClusterMon();});


/* ---------------- 共享云端工作空间 ---------------- */
function updateSyncStatus(message){
 const el=$('#cloudSyncStatus');if(!el)return;
 const r=sharedSync&&sharedSync.record;
 el.textContent=sharedSync&&sharedSync.storageError?'本机保存失败 · 请重试同步':
  _saveTimer||sharedSync&&sharedSync.writing?'正在保存到本机…':
  message||(r&&r.conflict?'编辑冲突 · 请处理本机修改':r&&r.pending?'已存本机 · 等待云端确认':r?'已同步 · 共享版本 '+r.revision:'正在连接云端…');
}
async function flushShared(){
 if(!sharedSync)return;
 try{await sharedSync.flush();updateSyncStatus();if(sharedSync.record.conflict)showSyncConflict();}
 catch(e){updateSyncStatus('待同步 · 网络或登录不可用，请重试同步');}
}
function showSyncConflict(){
 let box=$('#cloudConflict');if(box)return;
 box=document.createElement('div');box.id='cloudConflict';box.className='cloud-blocker';
 box.innerHTML='<div class="cloud-card"><h2>共享数据已被另一端修改</h2><p>你的修改已保留在本机，自动上传已暂停。先导出本机副本，再载入云端版本进行核对。</p><button id="cloudExport">导出本机副本</button> <button id="cloudReload">载入云端版本</button><p id="cloudConflictMessage"></p></div>';
 document.body.appendChild(box);
 $('#cloudExport').onclick=exportBackup;
 $('#cloudReload').onclick=async function(){
  if(!confirm('将放弃当前本机待同步修改并载入云端；请先导出需要保留的副本。继续？'))return;
  try{await sharedSync.discard();location.reload();}catch(e){$('#cloudConflictMessage').textContent='无法读取云端，请检查网络或重新登录后重试。';}
 };
}
async function startSharedWorkspace(){
 const labels={
  dataStorageGuide:'学生档案、计划、动作池与 RPE 记录保存在共享云端工作空间。同步状态与备份结果可在此统一查看。',
  localCopyGuide:'仅在同步异常或需要维护时下载。副本包含当前页面的学生档案、计划、RPE、动作池与设置，可能含未同步修改；下载不会更新云端，也不包含数据库审计记录。在线版不提供全量导入，恢复时请联系维护者。',
  loginIntro:'填写用于计划与导出署名的教练信息。当前版本两人共用这份资料。',
  loginTip:'网站访问权限由邮箱登录控制；这里填写的是训练资料署名。训练数据会保存到共享云端工作空间。'
 };Object.keys(labels).forEach(function(id){const el=$('#'+id);if(el)el.textContent=labels[id];});
 $('#cloudSyncCard').hidden=false;$('#cloudBackupCard').hidden=false;
 const blocker=document.createElement('div');blocker.className='cloud-blocker';blocker.id='cloudLoading';
 blocker.innerHTML='<div class="cloud-card"><h2>正在打开共享训练数据</h2><p id="cloudLoadingMessage">正在连接云端…</p><button id="cloudRetry" hidden>重试连接</button></div>';
 document.body.appendChild(blocker);
 if(!navigator.locks){$('#cloudLoadingMessage').textContent='当前浏览器缺少安全同步支持，请升级浏览器后重试。';return;}
 navigator.locks.request('physical-training-shared-writer',{ifAvailable:true},async function(lock){
  if(!lock){$('#cloudLoadingMessage').textContent='这个浏览器已有训练工作台标签页，请切换到已打开的页面，或关闭它后刷新。';return;}
  let ready=false;
  const boot=async function(){
   if(ready)return;
   try{
    if(!sharedSync){
     const cache=await TrainingIndexedDB.open(indexedDB,localStorage,'physical_training_cloud_v1');
     sharedSync=new TrainingSync(cache,'physical_training_cloud_v1',async function(method,body){
     // Full plan documents can take longer to upload over a slow connection.
     const response=await fetch('/api/state',{method,credentials:'same-origin',headers:method==='PUT'?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,redirect:'error',signal:AbortSignal.timeout(method==='PUT'?120000:30000)});
     if(response.status===409)return {conflict:true};
     if(!response.ok)throw new Error('cloud_unavailable');return response.json();
    },function(){return crypto.randomUUID();});
    }
    if(sharedSync.storageError)await sharedSync.save({...sharedSync.record});
    await sharedSync.read();
    // UI edits must never mutate the acknowledged snapshot or a pending request.
    state=sharedSync.record.draft?validateState(JSON.parse(JSON.stringify(sharedSync.record.draft))):defaultState();
    ready=true;blocker.remove();init();fillHRCal();
    $('#cloudSyncAction').onclick=async function(){
      const button=this;button.disabled=true;
      try{
        if(!await saveStateNow())return;
        await flushShared();if(sharedSync.record.conflict)return;
        if(_saveTimer || sharedSync.record.pending || sharedSync.storageError)return;
        if(!confirm('载入云端最新数据？尚未保存的表单输入会丢失。'))return;
        if(await sharedSync.read())location.reload();
      }catch(e){updateSyncStatus('连接失败 · 请重试同步');}
      finally{button.disabled=false;}
    };
    updateSyncStatus();if(sharedSync.record.conflict)showSyncConflict();
    void showBackupControl();
    window.addEventListener('online',flushShared);
    setInterval(async function(){
     if(sharedSync.record.pending){await flushShared();return;}
     try{const r=await fetch('/api/state',{redirect:'error',signal:AbortSignal.timeout(15000)});if(!r.ok)throw new Error('cloud_unavailable');if((await r.json()).revision!==sharedSync.record.revision)updateSyncStatus('云端有新版本 · 请载入最新数据');}catch(e){updateSyncStatus('网络或登录不可用 · 请重试同步');}
    },30000);
   }catch(e){
    const localError=e.name==='QuotaExceededError'||/indexeddb|cached_revision/i.test(e.message)||sharedSync&&sharedSync.storageError;
    $('#cloudLoadingMessage').textContent=localError?'无法打开或写入本机缓存。请检查浏览器可用空间与网站存储权限后重试；已有待同步记录仍保留。':'暂时无法连接云端。请检查网络及 Cloudflare 登录，再点击重试。本机未同步修改会保留。';
    $('#cloudRetry').hidden=false;$('#cloudRetry').onclick=boot;
   }
  };
  await boot();await new Promise(function(){});
 }).catch(function(){ $('#cloudLoadingMessage').textContent='无法锁定本机同步队列，请关闭其他标签页后刷新。'; });
}
if(ONLINE_SHARED)void startSharedWorkspace();

async function showBackupControl(){
 const button=$('#cloudBackupNow'),refresh=$('#cloudBackupRefresh'),status=$('#cloudBackupStatus'),lastSuccess=$('#cloudBackupLastSuccess');
 refresh.hidden=false;refresh.onclick=showBackupControl;
 refresh.disabled=true;
 try{
  const response=await fetch('/api/me',{redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw new Error('身份确认失败');
  const me=await response.json();
  if(me.role!=='owner'){
   button.hidden=true;refresh.hidden=true;
   status.textContent='自动备份由服务端执行；最近备份结果和手动备份仅维护者可查看。';return;
  }
  button.hidden=false;
  button.onclick=async function(){
   button.disabled=true;refresh.disabled=true;button.textContent='正在备份并校验…';
   try{
    if(!await saveStateNow())throw new Error('本机保存失败，请先下载应急副本');
    await flushShared();
    if(_saveTimer||sharedSync.storageError||sharedSync.record.pending||sharedSync.record.conflict)throw new Error('请先处理待同步修改');
    const r=await fetch('/api/backups',{method:'POST',redirect:'error',signal:AbortSignal.timeout(180000)});
    const result=await r.json();if(!r.ok)throw new Error(result.error||'backup_failed');
    status.textContent='备份已上传到坚果云，并通过完整性校验。';
    lastSuccess.textContent='最近成功备份：'+new Date(result.exported_at||Date.now()).toLocaleString();
    toast('坚果云备份已上传，完整性校验通过','ok');
   }catch(e){status.textContent='本次手动备份未完成：'+e.message;toast('备份未完成：'+e.message,'err');}
   finally{button.disabled=false;refresh.disabled=false;button.textContent='立即备份到坚果云';}
  };
  const historyResponse=await fetch('/api/backups',{redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!historyResponse.ok)throw new Error('无法读取备份记录');
  const history=await historyResponse.json();
  if(!Array.isArray(history))throw new Error('备份记录格式异常');
  const last=history.find(function(x){return x.success;});
  lastSuccess.textContent=last?'最近成功备份：'+new Date(last.created_at).toLocaleString():'尚无成功备份记录。';
  status.textContent=history.length?(history[0].success?'最近一次备份成功，已通过完整性校验。':'最近一次备份失败，可由维护者手动重试。'):'尚无备份记录，可等待自动备份或立即备份。';
 }catch(e){status.textContent='备份状态暂时不可用，请刷新重试。无法据此确认最近备份是否成功。';}
 finally{refresh.disabled=false;}
}
