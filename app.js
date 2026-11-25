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
    cond: { perWeek:2, venue:'both', focus:'auto', metcon:'once', discrete:false },
    deload: { mode:'phase', drop:40 },
    libCat: '全部',
    libKeyword: '',
    libOnlyActive: false,
    equip: EQUIPMENTS.map(function(e){ return e.id; }),
    available: EXERCISES.map(function(e){ return e.id; })
  };
}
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
  unique(out.students,'学生');
  out.students.forEach(function(s){
    text(s.name,'学生姓名');
    strings(s,['gender','level','position','specialty','planText','notes','clustermode','olyFocus'],'学生');
    numbers(s,['age','years','height','weight','squat','clean','bench','deadlift','pushpress','jerk','vj','broad','sprint30','agility','pullup','plank','bodyfat','hr','hrmax','hrpeak','clusterhr','clusterpct'],'学生');
    if(s.level && !['自动','初级','中级','精英'].includes(s.level)) fail('训练水平');
    if(s.schedule!=null){
      array(s.schedule,'专项安排',1000);
      s.schedule.forEach(function(x){ object(x,'专项安排'); strings(x,['day','content','level'],'专项安排'); numbers(x,['minutes'],'专项安排'); });
    }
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
    if(legacy){
      merged.available = EXERCISES.map(function(e){ return e.id; });
      merged.equip = EQUIPMENTS.map(function(e){ return e.id; });
    }
    return merged;
  } catch(e){ return defaultState(); }
}
var _saveTimer=null;
function saveState(){
  if(_saveTimer) return;   /* 已有定时器在等待，不重复设置 */
  _saveTimer=setTimeout(function(){
    _saveTimer=null;
    try{ localStorage.setItem(STORE_KEY,JSON.stringify(state)); }catch(e){ toast('本地存储写入失败：'+e.message,'err'); }
  },300);
}
function saveStateNow(){   /* 重要操作用：立即写入，不等防抖 */
  if(_saveTimer){ clearTimeout(_saveTimer); _saveTimer=null; }
  try{ localStorage.setItem(STORE_KEY,JSON.stringify(state)); }catch(e){ toast('本地存储写入失败：'+e.message,'err'); }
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
function mainKeysFor(slotType){
  const set=availableSet();
  let keys=(MAIN_BY_DAYTYPE[slotType]||[]).filter(function(k){ return set.has(k); });
  if(!keys.length) keys=MAIN_IDS.filter(function(k){ return set.has(k); }).slice(0,2);
  return keys;
}

/* ★ 三大必练奥举：高翻 / 颈后急推 / 杠铃分腿挺举
   —— 整个周期必须都覆盖到，每周至少 2~3 次功率类（奥举）动作。
   具体排哪个根据运动员已有能力调配：每个动作相对其「基础力量位」的比率低 = 弱项 → 权重高 → 多排；
   教练也可在学生档案里指定「功率动作侧重」覆盖自动计算。 */

/* 各奥举动作相对的基础力量参照位 + 篮球运动员的常规比率（用于缺数据时兜底 & 评估强弱） */
const OLY_BASE_REF = {
  power_clean:'squat',              /* 高翻/深蹲，常规 0.60–0.75 */
  push_press_behind_neck:'bench',   /* 颈后急推/卧推，常规 0.70–0.85 */
  split_jerk:'pushpress'            /* 挺举/推举，常规 1.00–1.20 */
};
const OLY_RATIO_NORM = {
  power_clean:0.68,
  push_press_behind_neck:0.78,
  split_jerk:1.10
};
/* 能力画像：返回三个动作的归一化权重（和=1）、比率、侧重原因 */
function olyProfile(s){
  s = s || {};
  const focus = s.olyFocus || 'auto';
  const refs = {
    power_clean: (num(s.clean)&&num(s.squat)) ? num(s.clean)/num(s.squat) : OLY_RATIO_NORM.power_clean,
    push_press_behind_neck: (num(s.pushpress)&&num(s.bench)) ? num(s.pushpress)/num(s.bench) : OLY_RATIO_NORM.push_press_behind_neck,
    split_jerk: (num(s.jerk)&&num(s.pushpress)) ? num(s.jerk)/num(s.pushpress) : OLY_RATIO_NORM.split_jerk
  };
  /* 权重 = 1/ratio：弱项（比率低）权重高 → 多排；强项权重低 → 少占课次但仍覆盖。
     下限 0.4 防止强项权重过低导致不出现。 */
  let w = {};
  OLY_CORE.forEach(function(k){ w[k] = 1 / Math.max(0.4, refs[k]); });
  /* 教练指定侧重：该动作权重 ×2.5 */
  if(focus!=='auto'){
    const fk = (focus==='clean')?'power_clean':(focus==='push')?'push_press_behind_neck':'split_jerk';
    w[fk] *= 2.5;
  }
  const sum = OLY_CORE.reduce(function(a,k){ return a + w[k]; }, 0);
  const norm = {};
  OLY_CORE.forEach(function(k){ norm[k] = w[k] / sum; });
  const ratiosText = OLY_CORE.map(function(k){ return OLY_CORE_LABEL[k]+' '+refs[k].toFixed(2); }).join(' / ');
  return {
    weights: norm, ratios: refs, focus: focus,
    reason: (focus==='auto')
      ? '自动按能力比率分配（' + ratiosText + '，比率低=弱项多排）'
      : '教练指定侧重：' + OLY_CORE_LABEL[(focus==='clean')?'power_clean':(focus==='push')?'push_press_behind_neck':'split_jerk']
  };
}
/* 按能力权重 + exposure 选当日奥举：
   score = exposure / weight（权重大的弱项 exposure 增长慢 → 优先选），
   tie-break 用槽位匹配惩罚。整个周期三个动作都会覆盖。 */
function pickOlyByAbility(s, slotType, exposure){
  const set = availableSet();
  const prof = olyProfile(s);
  const pref = OLY_SLOT_PREF[slotType] || OLY_SLOT_PREF.lower;
  let best=null, bestScore=Infinity, bestPen=Infinity;
  OLY_CORE.forEach(function(k){
    if(!set.has(k)) return;
    const exp = (exposure && exposure[k]) || 0;
    const w = prof.weights[k] || 0.33;
    const sc = exp / Math.max(0.05, w);   /* 权重大 → score 增长慢 → 优先 */
    const pen = (k===pref.primary ? 0 : (k===pref.secondary ? 1 : 2));
    if(sc < bestScore || (sc === bestScore && pen < bestPen)){
      bestScore = sc; bestPen = pen; best = k;
    }
  });
  return best;
}
/* 兼容旧调用名 */
function pickOlyRotating(slotType, exposure){ return pickOlyByAbility(selectedStudent(), slotType, exposure); }
/* 三大必练奥举里哪些没在可用池（用于提醒教练去动作库勾选） */
function missingOlyCore(){
  const set = availableSet();
  return OLY_CORE.filter(function(k){ return !set.has(k); });
}
/* 生成计划前：三大必练奥举若被误取消勾选，但器械具备（有杠铃即可，举重台非必需）→ 自动补回 */
function ensureOlyCoreAvailable(){
  const eq = new Set(state.equip||[]);
  const added = [];
  OLY_CORE.forEach(function(k){
    const e = getEx(k); if(!e) return;
    if((state.available||[]).indexOf(k)>=0) return;
    const ok = (e.equip||[]).every(function(q){
      if(q==='platform') return eq.has('barbell');   /* 高翻/挺举有杠铃就能做，不强制举重台 */
      return eq.has(q);
    });
    if(ok){ state.available.push(k); added.push(e.name); }
  });
  return added;
}

/* ---------------- 导航 ---------------- */
const VIEW_META = {
  overview:['工作台概览','从档案到逐日计划，一套流程完成'],
  students:['学生档案','录入专项、专项训练安排与体能测试数据'],
  builder:['周期与计划生成','四阶段周期 + 优缺点诊断 + 逐日计划'],
  rpe:['RPE 与自动调节','按“5+”阶梯与心率动态修正主项负荷'],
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
  return deriveLevel(s);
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
    (regLifts.length?'<h4 class="small" style="margin:15px 0 7px">自动调节阶梯状态</h4><div class="flex-wrap">'+regLifts.map(function(k){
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
  olyFocus:'f_olyFocus'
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
  $('#f_olyFocus').value = (s&&s.olyFocus)?s.olyFocus:'auto';
  $('#schedBody').innerHTML='';
  if(s && s.schedule && s.schedule.length) s.schedule.forEach(addSchedRow);
  else { addSchedRow(); addSchedRow({day:'周三',minutes:90,content:'',level:'中等'}); }
  state.editingStudentId = id||null;
  $('#studentMask').classList.add('on');
}
function closeStudentModal(){ $('#studentMask').classList.remove('on'); }
function saveStudent(){
  const name = $('#f_name').value.trim();
  if(!name){ toast('请填写学生姓名','err'); return; }
  const obj = { id: state.editingStudentId || uid(), loadOverrides:{}, regState:{} };
  Object.keys(STUDENT_FIELDS).forEach(function(k){ obj[k] = $('#'+STUDENT_FIELDS[k]).value.trim(); });
  ['age','years','height','weight','squat','clean','bench','deadlift','pushpress','jerk','vj','broad','sprint30','agility','pullup','plank','bodyfat','hr','hrmax','hrpeak','clusterhr','clusterpct'].forEach(function(k){ obj[k] = num(obj[k]); });
  obj.level = $('#f_level').value;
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
  saveState(); renderStudents(); renderOverview(); fillRpeStudents(); closeStudentModal();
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
    const p=PHASES[k];
    return '<div class="phase-box" style="border-top-color:'+p.color+'">'+
      '<h5><span style="width:8px;height:8px;border-radius:50%;background:'+p.color+'"></span>'+p.name+'</h5>'+
      '<div class="desc">'+p.desc+'</div>'+
      '<div class="small muted">主项 '+p.intensity[0]+'–'+p.intensity[1]+'% · 组次 '+p.reps+' · RPE '+p.rpe+'</div>'+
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
  const n = NORMS[s.gender]||NORMS.male;
  const bw = num(s.weight);
  const weak=[], strong=[];
  function cmp(key,label,val,lowerBetter,unit){
    if(val===null||val===undefined||isNaN(val)) return;
    const good=n[key][0], ok=n[key][1];
    if((lowerBetter && val<=good) || (!lowerBetter && val>=good)) strong.push(label+' '+(Math.round(val*10)/10)+unit+'（达到较高水平）');
    else if((lowerBetter && val>ok) || (!lowerBetter && val<ok)) weak.push({key:key, text:label+' '+(Math.round(val*10)/10)+unit+'，低于篮球运动员参考值（'+(lowerBetter?'≤':'≥')+good+unit+'）'});
  }
  const ratio = function(v){ return (bw&&bw>0&&v)?v/bw:null; };
  cmp('squatBW','深蹲相对力量',ratio(num(s.squat)),false,' 倍体重');
  cmp('deadliftBW','硬拉相对力量',ratio(num(s.deadlift)),false,' 倍体重');
  cmp('benchBW','卧推相对力量',ratio(num(s.bench)),false,' 倍体重');
  cmp('cleanBW','高翻相对力量',ratio(num(s.clean)),false,' 倍体重');
  cmp('vj','纵跳',num(s.vj),false,' cm');
  cmp('broad','立定跳远',num(s.broad),false,' cm');
  cmp('sprint30','30米冲刺',num(s.sprint30),true,' s');
  cmp('agility505','5-10-5折返',num(s.agility),true,' s');
  cmp('pullup','引体向上',num(s.pullup),false,' 次');
  cmp('plank','平板支撑',num(s.plank),false,' s');

  const sq=num(s.squat), bp=num(s.bench), cl=num(s.clean);
  if(sq&&bp){
    const r=bp/sq;
    if(r<0.55) weak.push({key:'upper',text:'上肢/下肢力量比 '+r.toFixed(2)+'，上肢相对偏弱，需增加卧推与推拉辅助容量'});
    else if(r>0.9) weak.push({key:'lower',text:'上肢/下肢力量比 '+r.toFixed(2)+'，下肢相对偏弱，需增加蹲与髋链容量'});
    else strong.push('上下肢力量比例均衡（卧推/深蹲 '+r.toFixed(2)+'）');
  }
  if(sq&&cl){
    const r=cl/sq;
    if(r<0.6) weak.push({key:'power',text:'高翻/深蹲比 '+r.toFixed(2)+'，最大力量向爆发力转换不足，需增加奥举与增强式训练'});
    else if(r>=0.8) strong.push('力量向爆发力转换效率较好（高翻/深蹲 '+r.toFixed(2)+'）');
  }
  const note=s.notes||'';
  if(/伤|痛|受限|活动度|旧伤/.test(note)) weak.push({key:'mobility',text:'存在伤病或活动度限制（'+note.slice(0,40)+'），计划已加入激活与活动度模块并规避高风险动作'});
  const bf=num(s.bodyfat);
  if(bf!==null && ((s.gender==='female'&&bf>26)||(s.gender!=='female'&&bf>18))) weak.push({key:'cond',text:'体脂 '+bf+'% 偏高，需增加无氧间歇与体能循环'});
  else if(bf!==null && ((s.gender==='female'&&bf<=20)||(s.gender!=='female'&&bf<=13))) strong.push('体脂控制良好（'+bf+'%）');

  if(!weak.length) weak.push({key:'power',text:'现有测试数据未出现明显短板，按篮球专项需求重点发展爆发力与速度力量'});
  if(!strong.length) strong.push('已完成基础数据建档，后续通过周期训练建立优势项目');
  return { weak:weak, strong:strong };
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
    '<div class="hint" style="margin-top:13px;line-height:1.8">诊断基于体重归一化力量、弹跳、速度、灵敏、引体、核心与体脂的常模对比，并结合上下肢力量比与高翻/深蹲比。主项负荷由「5+」自动调节阶梯给出，辅助动作只从你勾选的可用动作池中选取。</div>';
  return a;
}

/* ---------------- 主项 1RM 与阶梯 ---------------- */
function lift1RM(s,key){
  const m = { back_squat:'squat', power_clean:'clean', bench_press:'bench', deadlift:'deadlift' };
  if(m[key]) return num(s[m[key]]);
  if(key==='push_press_behind_neck'){
    if(num(s.pushpress)) return num(s.pushpress);
    if(num(s.bench)) return Math.round(num(s.bench)*0.72);
    if(num(s.clean)) return Math.round(num(s.clean)*0.85);
    return null;
  }
  if(key==='split_jerk'){
    if(num(s.jerk)) return num(s.jerk);
    if(num(s.clean)) return Math.round(num(s.clean)*1.25);
    if(num(s.squat)) return Math.round(num(s.squat)*0.9);
    return null;
  }
  if(key==='ohp') return num(s.bench)?Math.round(num(s.bench)*0.58):null;
  if(key==='rdl') return num(s.deadlift)?Math.round(num(s.deadlift)*0.75):(num(s.squat)?Math.round(num(s.squat)*0.7):null);
  /* 衍生蹲类：1/4 蹲可超载至全蹲的 115% */
  if(key==='quarter_squat') return num(s.squat)?Math.round(num(s.squat)*1.15):null;
  if(key==='front_squat') return num(s.squat)?Math.round(num(s.squat)*0.85):null;
  if(key==='pause_squat') return num(s.squat)?Math.round(num(s.squat)*0.88):null;
  if(key==='box_squat') return num(s.squat)?Math.round(num(s.squat)*0.93):null;
  return null;
}
function getReg(s,key){
  s.regState = s.regState || {};
  if(!s.regState[key]) s.regState[key] = { block:0, step:0, est1RM:null, lastWeight:null, updated:null };
  return s.regState[key];
}
function liftEst(s,key){
  const rs = s.regState && s.regState[key];
  return (rs && rs.est1RM) ? rs.est1RM : lift1RM(s,key);
}
/* 某次主项处方：返回阶梯档位、百分比、重量 */
function mainPrescription(s,key,phaseKey,weekInPhase,phaseWeeks,exposureNo){
  const blockIdx = regBlockIndex(phaseKey, weekInPhase, phaseWeeks);
  const block = AUTO_REG_BLOCKS[blockIdx];
  const rs = (s.regState && s.regState[key]) || { block:blockIdx, step:0, est1RM:null };
  const startStep = (rs.block===blockIdx) ? clamp(rs.step||0,0,5) : 0;
  const step = clamp(startStep + (exposureNo-1), 0, block.pcts.length-1);
  const est = rs.est1RM || lift1RM(s,key);
  const pct = block.pcts[step];
  return {
    blockIdx:blockIdx, block:block, step:step, pct:pct,
    weight: est ? round25(est*pct/100) : null,
    est: est, sets:block.sets, minReps:block.minReps, extra:block.extra
  };
}
/* ========== 普列平表（Prilepin's Chart）：强度由组次结构反推 ==========
   经典表：55–65% 每组 3–6 次 / 最优总量 24；70–75% 3–6 次 / 18；
           80–85% 2–4 次 / 15；90%+ 1–2 次 / 4。
   做法：先按「每组次数」定位强度带（lo–hi）与该带的最优总量区间（optLo–optHi），
        再看这次课的总次数落在带内什么位置——总量越靠近下限，取的强度越靠带的上沿；
        总量越大越往带的下沿走；总量超出最优区间 15% 以上，再降 2.5%。
   于是同一天里 3×5（15 次）只能到 82.5%，3×3（9 次）可到 87.5%，3×2（6 次）可到 90%，
   强度随组次真正拉开，不会出现 90% 做 5 次这种事。 */
/* ===== 奥举三形态的强度上限（按教练要求设定，各自有渐进空间）=====
   群聚 1×15：1 组 15 个单次、每个之间歇 15–30 s，间歇充分、每次都是单次爆发，
     故按高强度执行——开把 80%（上限 85%，80→82.5→85）。
   传统 3×5：15 次中等量——上限 82.5%（开把 77.5%，77.5→80→82.5）。
   传统 3×3：9 次高强度，专项最大力量/爆发——上限 92.5%（开把 87.5%，87.5→90→92.5）。
   ★ 开把 = 上限 −5%（PROG_START_DROP），每次 +2.5%，触顶封顶。
     三档 preset 直接取档位上限，不按总次数折算（折算会让群聚错落到低强度）。 */
const OLY_PRESET_MAX = { cluster15:85, trad5:82.5, trad3:92.5 };
const PRILEPIN_ZONES = [
  { reps:1,  lo:90,   hi:95,   optLo:2,  optHi:6  },
  { reps:2,  lo:87.5, hi:92.5, optLo:4,  optHi:10 },
  { reps:3,  lo:85,   hi:90,   optLo:8,  optHi:12 },
  { reps:4,  lo:82.5, hi:87.5, optLo:10, optHi:16 },
  { reps:5,  lo:80,   hi:85,   optLo:12, optHi:20 },
  { reps:6,  lo:77.5, hi:82.5, optLo:12, optHi:24 },
  { reps:8,  lo:72.5, hi:77.5, optLo:16, optHi:30 },
  { reps:10, lo:70,   hi:75,   optLo:20, optHi:45 }
];
function prilepinZone(reps){
  const r = Math.max(1, reps||1);
  let best = PRILEPIN_ZONES[0], gap = Infinity;
  PRILEPIN_ZONES.forEach(function(z){
    const g = Math.abs(z.reps - r);
    if(g < gap){ gap = g; best = z; }
  });
  return best;
}
/* 组次结构 → 每组次数 / 总次数 / 强度上限 */
function prilepinInfo(st, isOly){
  if(!st) return { repsEff:5, total:15, max:82.5, zone:prilepinZone(5) };
  const perSet = st.type==='cluster' ? clusterPerSet(st) : (st.reps||1)+(st.plus||0);
  const total = st.type==='cluster' ? (st.sets||1)*perSet : (st.sets||1)*perSet;
  /* ★ 奥举三形态分档：强度直接取 preset 档位上限，不按总次数折算。
     群聚 1×15 间歇充分、每次单次爆发，按 85% 高强度执行（zone 用 5 次档 80–85）。 */
  if(isOly && st.preset && OLY_PRESET_MAX[st.preset]!=null){
    const eff = st.type==='cluster' ? 5 : perSet;
    const z0 = prilepinZone(eff);
    return { repsEff:eff, total:total, max:OLY_PRESET_MAX[st.preset], zone:z0, olyPreset:st.preset };
  }
  /* 奥举群聚（无 preset 的旧数据兼容）：1 组 15 个单次，每个之间歇 15–30 s */
  const repsEff = (isOly && st.type==='cluster') ? Math.max(1, Math.round(total/3)) : perSet;
  const z = prilepinZone(repsEff);
  const t = clamp((total - z.optLo) / Math.max(1, z.optHi - z.optLo), 0, 1);
  let max = z.hi - t * (z.hi - z.lo);
  if(total > z.optHi * 1.15) max -= 2.5;
  max = Math.max(60, Math.min(95, Math.floor(max/2.5)*2.5));
  return { repsEff:repsEff, total:total, max:max, zone:z };
}
/* ========== 主项组次阶梯：以最大力量为主，3×3 与 5×5 之间为主力区间 ==========
   高容量 5×5(77.5) → 4×5(80) → 4×4(82.5) → 4×3(85) → 3×3(87.5) → 3×2(90)
   同一 block 内每练一次往下走一格：组数减、强度升；跨 block 再从头递增。
   容量课（5×10 / 3×10，约 70%）只在容量日、每 3 周补一次，用来维持肌肉耐力。 */
const MAIN_STRUCT_LADDER = [
  { sets:5, reps:5 },   /* 77.5% · 25 次 */
  { sets:4, reps:5 },   /* 80%   · 20 次 */
  { sets:4, reps:4 },   /* 82.5% · 16 次 */
  { sets:4, reps:3 },   /* 85%   · 12 次 */
  { sets:3, reps:3 },   /* 87.5% ·  9 次 */
  { sets:3, reps:2 }    /* 90%   ·  6 次 */
];
/* block × 阶梯档位(0–5) → 结构索引 */
const MAIN_LADDER_MAP = [
  [0,0,1,1,2,2],   /* 一般储备期：5×5 起步，逐步收到 4×4 */
  [2,2,3,3,3,4],   /* 储备后段：4×4 → 4×3 → 3×3 */
  [4,4,4,4,4,5],   /* 最大功率 / 速度力量：3×3 为主，末段 3×2 */
  [4,4,5,5,5,5]    /* 专项转化：3×3 → 3×2 */
];
function mainStructFor(blockIdx, step, emphasis){
  const row = MAIN_LADDER_MAP[clamp(blockIdx,0,3)] || MAIN_LADDER_MAP[3];
  let i = row[clamp(step,0,5)];
  if(emphasis==='volume') i = Math.max(0, i-1);      /* 容量日多一次、强度降一档 */
  const s = MAIN_STRUCT_LADDER[i];
  return { type:'traditional', sets:s.sets, reps:s.reps, plus:0, segments:1, intraRest:0 };
}
/* ★ 渐进超负荷驱动的组次结构：同一组次下线性递增（每次+2.5%），
   触顶（达到该组次普列平上限）连续 2 次后自动升级组次（5×5→4×5→4×4→4×3→3×3→3×2）。
   这才是力量举式的"看到提升"：同组次加重 → 触顶 → 升级组次 → 新组次重新加重。
   不再用 exposureNo 驱动组次变化（那是周期化层面的，由 blockIdx 跨阶段切换）。 */
function mainStructForProgressive(s, key, blockIdx, emphasis){
  const baseRow = MAIN_LADDER_MAP[clamp(blockIdx,0,3)] || MAIN_LADDER_MAP[3];
  const baseStart = baseRow[0];        /* 该 block 的起始档位 */
  const maxForBlock = baseRow[baseRow.length-1];  /* 该 block 的最大档位 */
  const rs = s.regState && s.regState[key];
  const prog = rs && rs.progression;
  let ladderIdx;
  if(prog && prog.ladderIdx!=null){
    /* 已有档位记录 → 触顶连续 2 次就升级一档 */
    if(prog.topHits>=PROG_TOUCH_TOP){
      ladderIdx = Math.min(prog.ladderIdx+1, maxForBlock);
    } else {
      ladderIdx = prog.ladderIdx;      /* 未触顶 → 保持当前档位继续加重 */
    }
  } else {
    ladderIdx = baseStart;             /* 首次 → 用 block 起始档位 */
  }
  if(prog) prog.ladderIdx = ladderIdx; /* 记录本次档位 */
  if(emphasis==='volume') ladderIdx = Math.max(0, ladderIdx-1);
  const st = MAIN_STRUCT_LADDER[clamp(ladderIdx,0,MAIN_STRUCT_LADDER.length-1)];
  return { type:'traditional', sets:st.sets, reps:st.reps, plus:0, segments:1, intraRest:0 };
}
/* 纯容量课：5×10（有体能课时 3×10），约 70% */
function volumeStruct(hasCond){
  return { type:'traditional', sets:(hasCond?3:5), reps:10, plus:0, segments:1, intraRest:0 };
}
/* 主项组间间歇：除群聚组外一律 ≥5 分钟 */
function mainRestText(st, pct, s){
  if(st && st.oly){
    return st.type==='cluster' ? clusterRestText(s||selectedStudent()) : '组间 5–6 min（充分恢复）';
  }
  if(st && st.type==='cluster') return '组内 '+st.intraRest+'s / 组间 3–5 min';
  return pct>=87.5 ? '组间 5–6 min（充分恢复）' : '组间 5 min';
}
/* 主项最终强度：以该组次的普列平推荐值为准（5×5→77.5、4×5→80、4×4→82.5、4×3→85、3×3→87.5、3×2→90）
   不再从低档慢慢爬——开把重量就按组次给足；阶梯档位只在 RPE 记录页保留作参考。 */
function prilepinClamp(basePct, st, isOly, isDeload){
  const info = prilepinInfo(st,isOly);
  if(isDeload) return { pct:Math.min(info.max, 70), info:info, capped:true, base:basePct };
  return { pct:info.max, info:info, capped:true, base:basePct };
}
/* 组次一变，强度与重量跟着重算（运动员自选传统/群聚、改组数次数都会走这里）
   力量日（row.progSession!=null）走渐进超负荷；容量日/减载日走固定强度 */
function refreshMainLoad(row, student){
  if(!row || !row.liftId) return;
  const isOly = isOlyKey(row.liftId);
  const base = (row.basePct!=null) ? row.basePct : ((row.reg&&row.reg.pct)||82.5);
  /* 减载启发式只用于普通力量组；奥举群聚 1×15 也是 sets=1/reps=1，不能误判成减载 */
  const deload = !!row.deload || (!isOly && row.struct && row.struct.sets<=2 && row.struct.reps<=3 && base<=78);
  const isVolStruct = row.struct && row.struct.reps>=8;
  const planP = currentPlan();
  const st = student || ((planP && planP.studentId) ? getStudent(planP.studentId) : selectedStudent());
  const est = row.est1RM || (st ? lift1RM(st, row.liftId) : null);
  if(est && !row.est1RM) row.est1RM = est;

  /* 力量日（有渐进序号、非容量课、非减载）→ 走渐进超负荷重算 */
  let r, head;
  if(row.progSession!=null && !deload && !isVolStruct && st){
    const pg = progressionPct(st, row.liftId, row.struct, false, isOly, row.progSession);
    let pct = pg.pct;
    /* strength emphasis 微调（不破坏渐进轨迹） */
    const emphasis = row.reg && row.reg.emphasis;
    if(emphasis==='strength') pct = Math.min(pct+2.5, pg.info.max);
    r = { pct:pct, info:pg.info, capped:true, base:pct };
    row.progression = pg.phrase;
    head = '最大力量：'+row.struct.sets+'×'+row.struct.reps+' @ '+pct+'%（总量 '+pg.info.total+' 次），组间 5 分钟起；'+pg.phrase+
      (pct>=87.5?'，≥87.5% 组间 5–6 min 保证每次都是全力':'');
  } else {
    /* 容量日/减载日/无学生 → 原逻辑（普列平固定强度） */
    r = prilepinClamp(base, row.struct, isOly, deload);
    head = deload
      ? ('减载周：强度 '+r.pct+'%、'+row.struct.sets+'×'+row.struct.reps+'，只保技术不追负荷')
      : (isVolStruct
        ? ('容量课：'+row.struct.sets+'×'+row.struct.reps+'（总量 '+r.info.total+' 次），不追强度')
        : ('按普列平表：'+row.struct.sets+'×'+row.struct.reps+'（总量 '+r.info.total+' 次）→ '+
           r.pct+'%'+(r.pct>=87.5?'，组间 5–6 min 保证每次都是全力':'，组间 5 min')));
  }

  row.pct = r.pct;
  row.prilepin = { total:r.info.total, max:r.info.max, capped:r.capped, base:base };
  row.intensity = est ? (r.pct+'% · '+round25(est*r.pct/100)+' kg') : (r.pct+'% · 按 1RM 换算');
  row.reg = Object.assign({}, row.reg, { pct:r.pct, weight: est?round25(est*r.pct/100):null });
  const old = String(row.note||'')
    .replace(/；?普列平表：[^；]*/g,'')
    .replace(/；?减载周：强度[^；]*/g,'')
    .replace(/；?最大力量：[^；]*/g,'')
    .replace(/；?容量课：[^；]*/g,'')
    .replace(/；?渐进开把[^；]*/g,'')
    .replace(/；?渐进第[^；]*/g,'')
    .replace(/^；+/,'');
  row.note = head + (old?('；'+old):'');
}

/* ========== 渐进超负荷（Progressive Overload）==========
   像力量举计划一样有明确的重量递增过程，让运动员"看到提升"：
   ① 开把：在该组次普列平推荐强度基础上减 5%（留出递增空间）；
   ② 每次训练默认 +2.5%（线性渐进）；
   ③ RPE 调节递增幅度：RPE ≤ 7（轻松）→ 继续 +2.5%；RPE = 8（适中）→ 维持；
      RPE ≥ 9（吃力）→ 退 2.5%；RPE ≥ 9.5 且非常吃力 → 退 2.5% 并预警减载；
   ④ 上限不超过该组次的普列平推荐值（安全上限）；触顶连续 2 次 → 提示升级组次结构；
   ⑤ RPE 输入后向前传播：从该日起后续所有同主项训练日的递增轨迹实时重算。
   依据：Rippetoe & Kilgore 2005 Starting Strength 线性渐进模型；
        Zourdos 2016 RPE-based autoregulation；Helms 2018 RIR-based progression；
        Suchomel 2018 力量储备与渐进超负荷对运动表现的影响。 */
const PROG_START_DROP = 5;      /* 开把在推荐值基础上减 5% */
const PROG_STEP = 2.5;          /* 每次默认递增 2.5% */
const PROG_MIN_PCT = 55;        /* 强度下限 */
const PROG_TOUCH_TOP = 2;       /* 触顶多少次后提示升级组次 */

/* ★ 渐进状态键：奥举按「形态」分开存，三档各自独立开把 / 递增 / RPE 调节；
   普通力量主项仍按 liftId。这样群聚 1×15 和传统 3×3 的重量互不干扰，
   运动员在某档上输入 RPE 只影响该档后续，不会把另一档的重量带跑。 */
function progKeyFor(key, struct, isOly){
  if(isOly && struct){
    const pk = olyPresetKey(struct);
    if(pk) return key+'|'+pk;
  }
  return key;
}

/* 取/初始化某学生在某主项上的渐进状态 */
function progressionState(s, key){
  const rs = getReg(s, key);
  if(!rs.progression) rs.progression = {
    startPct:null, currentPct:null, sessionCount:0, lastRPE:null, lastDelta:0,
    prilepinMax:null, deltas:[], topHits:0, history:[], ladderIdx:null
  };
  return rs.progression;
}

/* 根据上次 RPE 决定"下一次训练"的递增幅度（仅用于无 deltas 记录时的默认补全） */
function progressionDelta(lastRPE){
  if(lastRPE==null) return PROG_STEP;   /* 无 RPE 记录 → 默认递增 */
  if(lastRPE <= 7) return PROG_STEP;     /* 轻松 → +2.5% */
  if(lastRPE <= 8) return 0;              /* 适中 → 维持 */
  if(lastRPE < 9.5) return -PROG_STEP;   /* 吃力 → -2.5% */
  return -PROG_STEP;                      /* 极限 → -2.5% */
}

/* 核心：根据 sessionIdx（该主项在计划中第几次力量训练）返回当前渐进强度百分比
   - 首次（状态为空）：初始化 startPct = prilepinMax - 5%
   - 之后：按 deltas 数组累加；deltas[i] = 第 i+2 次训练的递增幅度（由第 i+1 次训练的 RPE 决定）
   - 渐进轨迹跨组次延续：组次变了只更新 prilepinMax（上限），不清空 deltas（让运动员持续"看到提升"）
   - 触顶（达到当前组次上限）连续 2 次 → topHits≥2 → mainStructForProgressive 升级组次 */
function progressionPct(s, key, struct, isDeload, isOly, sessionIdx){
  const info = prilepinInfo(struct, isOly);
  const prilepinMax = info.max;
  if(isDeload) return { pct:Math.min(prilepinMax,70), info:info, prog:null, phrase:'减载周 · 强度降至 '+Math.min(prilepinMax,70)+'%，只保技术' };
  const pk = progKeyFor(key, struct, isOly);
  const prog = progressionState(s, pk);
  const idx = Math.max(1, sessionIdx||1);
  /* 仅首次初始化；之后组次变了只更新 prilepinMax，渐进轨迹延续 */
  if(prog.startPct==null || prog.currentPct==null){
    prog.prilepinMax = prilepinMax;
    prog.startPct = Math.max(PROG_MIN_PCT, round25(prilepinMax - PROG_START_DROP));
    prog.currentPct = prog.startPct;
    prog.deltas = [];
    prog.sessionCount = 1;
    prog.lastDelta = 0;
    prog.topHits = 0;
  } else {
    /* 组次变了只更新上限，不清空 deltas（跨组次延续递增） */
    prog.prilepinMax = prilepinMax;
  }
  /* 按 sessionIdx 累加 deltas（每次训练的递增幅度）
     deltas[i] = 第 i+2 次训练的递增（由第 i+1 次训练的 RPE 决定）
     已录入 RPE 的 → 用实际 delta；未录入的 → 默认 +2.5% */
  let pct = prog.startPct;
  for(let i=0; i<idx-1; i++){
    const d = Number.isFinite(prog.deltas[i]) ? prog.deltas[i] : PROG_STEP;
    pct += d;
  }
  /* cap 在当前组次的 prilepinMax（安全上限） */
  pct = round25(Math.min(prilepinMax, Math.max(PROG_MIN_PCT, pct)));
  prog.currentPct = pct;
  prog.sessionCount = idx;
  /* 触顶判断（基于当前组次的上限） */
  if(pct>=prilepinMax){ prog.topHits=(prog.topHits||0)+1; } else { prog.topHits=0; }
  return { pct:pct, info:info, prog:prog, phrase:progressionPhrase(prog, prilepinMax, idx) };
}

/* 渐进描述文案（显示在训练日里） */
function progressionPhrase(prog, prilepinMax, idx){
  if(!prog) return '';
  const atTop = prog.currentPct!=null && prilepinMax!=null && prog.currentPct>=prilepinMax;
  const touchNote = (prog.topHits>=PROG_TOUCH_TOP) ? ' · 已连续触顶，下次升级组次结构（如 5×5→4×5）' : (atTop ? ' · 已达该组次上限' : '');
  if(idx<=1 || prog.deltas.length===0){
    return '渐进开把 · '+prog.startPct+'%（= 推荐 '+prilepinMax+'% − '+PROG_START_DROP+'%），之后每次 +'+PROG_STEP+'%，RPE 调节递增'+touchNote;
  }
  const lastD = prog.deltas[prog.deltas.length-1];
  const dText = lastD>0 ? ('+'+lastD+'%') : (lastD<0 ? (lastD+'%') : '维持');
  const rpeText = prog.lastRPE!=null ? ('上次 RPE '+prog.lastRPE+' → '+dText) : ('默认 +'+PROG_STEP+'%');
  return '渐进第 '+idx+' 次 · '+prog.startPct+'%→'+prog.currentPct+'%（'+rpeText+'）'+touchNote;
}

/* RPE 调节后，把"下次训练的递增幅度"写入 deltas，使下一次训练的重量跟着 RPE 走
   - sessionIdx = 本次训练是第几次（1-based）
   - delta = 由本次 RPE 决定的下次递增（+2.5 / 0 / -2.5）
   - 写入 deltas[sessionIdx-1]，对应"第 sessionIdx+1 次训练"的递增 */
function recordProgressionRPE(st, key, sessionIdx, rpe, weight, delta, struct, isOly){
  /* 奥举按形态独立记账：某档的 RPE 只调该档的递增，不带跑另一档 */
  const prog = progressionState(st, progKeyFor(key, struct, isOly));
  prog.lastRPE = rpe;
  const di = Math.max(0, (sessionIdx||1) - 1);
  while(prog.deltas.length<di) prog.deltas.push(PROG_STEP);
  prog.deltas[di] = Number.isFinite(delta) ? delta : PROG_STEP;
  prog.lastDelta = delta||0;
  prog.history.push({ session:sessionIdx, pct:prog.currentPct, weight:weight, rpe:rpe, delta:delta||0 });
  if(prog.history.length>30) prog.history.shift();
}

/* 辅助动作参考 1RM（主项衍生） */
const AUX_RM = {
  front_squat:['back_squat',0.82], pause_squat:['back_squat',0.85], box_squat:['back_squat',0.9], quarter_squat:['back_squat',1.15],
  zercher_squat:['back_squat',0.7], bulgarian_split_squat:['back_squat',0.45], split_squat:['back_squat',0.4],
  rdl:['deadlift',0.75], rack_pull:['deadlift',1.05], pause_deadlift:['deadlift',0.9], snatch_deadlift:['deadlift',0.9],
  clean_pull:['power_clean',1.05], snatch_pull:['power_clean',0.9], hang_power_clean:['power_clean',0.9],
  power_snatch:['power_clean',0.75], snatch:['power_clean',0.8], hang_snatch:['power_clean',0.7],
  overhead_squat:['back_squat',0.55], push_press:['push_press_behind_neck',1.0], ohp:['bench_press',0.58],
  incline_bench:['bench_press',0.87], pause_bench:['bench_press',0.92],
  hip_thrust:['back_squat',1.0], good_morning:['back_squat',0.5], rocket_push:['push_press_behind_neck',0.8],
  thruster:['push_press_behind_neck',0.75]
};
function auxWeight(s,ex,phaseKey,isDeload){
  const m = AUX_RM[ex.id];
  if(!m) return null;
  const base = lift1RM(s,m[0]);
  if(!base) return null;
  let pct = phaseKey==='gpp'?67:(phaseKey==='power'?80:(phaseKey==='speed'?67:77));
  if(isDeload) pct -= 10;
  return { pct:pct, w:round25(base*m[1]*pct/100) };
}
/* 传统组 / 群聚组 */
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
let usageGlobal = {};

/* 与主项同模式的辅助动作不再重复安排 */
const PATTERN_BLOCK = {
  back_squat:['front_squat','pause_squat','box_squat','quarter_squat','zercher_squat','overhead_squat','barbell_lunge','bulgarian_split_squat','split_squat','leg_press','air_squat','goblet_squat','split_squat_db'],
  deadlift:['rdl','rack_pull','pause_deadlift','snatch_deadlift','good_morning','hip_thrust','single_leg_rdl'],
  power_clean:['clean_pull','hang_power_clean','power_snatch','hang_snatch','snatch_pull','snatch'],
  split_jerk:['push_press','push_press_behind_neck','thruster','rocket_push','ohp'],
  bench_press:['incline_bench','pause_bench','db_bench','floor_press'],
  push_press_behind_neck:['ohp','push_press','thruster','rocket_push'],
  ohp:['push_press','push_press_behind_neck','thruster']
};
function pickAccessories(analysis,phaseKey,slotType,usedIds,count,seed,blocked){
  const desired=[].concat(PHASE_TAGS[phaseKey]||[], SLOT_TAGS[slotType]||[]);
  (analysis.weak||[]).forEach(function(w){ desired.push.apply(desired, WEAKNESS_TAGS[w.key]||[]); });
  const pool = activeExercises().filter(function(e){
    /* 奥举动作只能做主项，绝不进辅助池 */
    return !e.main && !isOlyEx(e) && ['活动恢复','体能代谢','弹跳速度','速度灵敏','核心'].indexOf(e.cat)<0 &&
      usedIds.indexOf(e.id)<0 && (!blocked || blocked.indexOf(e.id)<0);
  });
  const scored = pool.map(function(e,i){
    let score=0;
    e.tags.forEach(function(t){ if(desired.indexOf(t)>=0) score += 1; });
    score -= (usageGlobal[e.id]||0)*0.9;
    score += ((i*7+seed*13)%11)/40;
    return { e:e, score:score };
  });
  scored.sort(function(a,b){ return b.score-a.score; });
  const picked=[];
  scored.forEach(function(x){
    if(picked.length>=count) return;
    const e=x.e;
    const rel=picked.some(function(p){
      return (p.down||[]).indexOf(e.id)>=0 || (p.up||[]).indexOf(e.id)>=0 ||
             (e.down||[]).indexOf(p.id)>=0 || (e.up||[]).indexOf(p.id)>=0;
    });
    if(!rel) picked.push(e);
  });
  return picked;
}
function pickFromCat(cats,usedIds,seed,n,tagFilter){
  let pool = activeExercises().filter(function(e){
    return cats.indexOf(e.cat)>=0 && usedIds.indexOf(e.id)<0 && (!tagFilter || e.tags.indexOf(tagFilter)>=0);
  });
  if(!pool.length) pool = activeExercises().filter(function(e){ return cats.indexOf(e.cat)>=0 && usedIds.indexOf(e.id)<0; });
  if(!pool.length) return [];
  return pool.map(function(e,i){ return { e:e, s:((i*5+seed*17)%23)/23-(usageGlobal[e.id]||0)*0.5 }; })
    .sort(function(a,b){ return b.s-a.s; }).slice(0,n||1).map(function(x){ return x.e; });
}
function pickSpeed(usedIds,seed){
  let pool = activeExercises().filter(function(e){ return e.cat==='速度灵敏' && usedIds.indexOf(e.id)<0; });
  if(!pool.length) return [];
  const pref = ['加速','变向','反应','最高速度','减速','专项'];
  return pool.map(function(e,i){
    const hit = e.tags.filter(function(t){ return pref.indexOf(t)>=0; }).length;
    return { e:e, s:hit*2 + ((i*5+seed*17)%23)/23 - (usageGlobal[e.id]||0)*0.5 };
  }).sort(function(a,b){ return b.s-a.s; }).slice(0,1).map(function(x){ return x.e; });
}
function auxDose(ex,phaseKey){
  const pad = ex.cat==='核心';
  if(pad) return { dose:' 3 组 × 30–45s / 12 次', intensity:'RPE 6–7', rest:'45–60s' };
  if(phaseKey==='gpp') return { dose:' 3 组 × 10–12 次', intensity:'RPE 7', rest:'2–3 min' };
  if(phaseKey==='power') return { dose:' 3–4 组 × 5–6 次', intensity:'RPE 8', rest:'2–3 min' };
  if(phaseKey==='speed') return { dose:' 3 组 × 5 次（快速）', intensity:'速度优先', rest:'2–3 min' };
  return { dose:' 3 组 × 8–10 次', intensity:'RPE 8', rest:'2–3 min' };
}
function altInfo(ex, noOly){
  const pick = function(id){
    if(noOly && isOlyEx(getEx(id))) return null;   /* 辅助/核心行不拿奥举做升降阶 */
    return exName(id);
  };
  return {
    down: (ex.down||[]).map(pick).filter(Boolean),
    up: (ex.up||[]).map(pick).filter(Boolean)
  };
}
const COND_VENUE_LABEL = { track:'田径场', indoor:'室内馆', both:'田径场（雨天改室内）' };
const COND_GROUP = '专项体能（田径场 / 能量代谢）';
const CONFIG_COND_GROUP = COND_GROUP;

function condConfig(){
  const c = state.cond || {};
  return {
    perWeek: c.perWeek==null?2:Math.max(0,Math.min(3,c.perWeek)),
    venue: c.venue||'both',
    focus: c.focus||'auto',
    metcon: c.metcon||'once',
    discrete: !!c.discrete
  };
}
/* 把每周体能课分配到具体训练日：速度日优先，其余尽量拉开间隔 */
function pickCondDays(tpl,n){
  const PRI=['speed','lower2','upper2','upper','lower'];
  const noHeavy=tpl.filter(function(x){ return x.type!=='lower'; });
  const pool=(noHeavy.length>=n?noHeavy:tpl);
  const picked=[];
  while(picked.length<n && picked.length<pool.length){
    let best=null,bestScore=-1e9;
    pool.forEach(function(sl){
      if(picked.indexOf(sl.day)>=0) return;
      const gap = picked.length ? picked.reduce(function(a,p){
        const d=Math.abs(p-sl.day); return a+Math.min(d,7-d);
      },0) : 9;
      const score = gap*6 - PRI.indexOf(sl.type)*5;
      if(score>bestScore){ bestScore=score; best=sl; }
    });
    if(!best) break;
    picked.push(best.day);
  }
  return picked;
}
/* 按阶段 + 教练侧重 + 场地条件选能量系统课 */
function condIds(phaseKey, cfg){
  const base = {
    gpp:['aerobic_base','aerobic_mixed','alactic'],
    power:['max_speed','alactic','aerobic_mixed'],
    speed:['alactic','glycolytic','max_speed'],
    conversion:['se','lse','glycolytic','competition','lle']
  };
  let ids = (base[phaseKey]||base.gpp).slice();
  if(cfg.focus==='aerobic') ids=['aerobic_base','aerobic_mixed'];
  else if(cfg.focus==='speed') ids=['max_speed','alactic'];
  else if(cfg.focus==='lactate') ids=['glycolytic','se','lse','lle'];
  if(cfg.venue==='indoor'){
    ids = ids.map(function(x){
      if(x==='max_speed') return 'alactic';
      if(x==='lse'||x==='lle') return 'glycolytic';
      return x;
    });
  }
  return ids;
}
/* 一次完整的专项体能课：热身 + 主课 + 整理，直接落进当日计划 */
function condSession(s, phaseKey, seed, cfg, level){
  const ids = condIds(phaseKey,cfg);
  const row = ENERGY_TABLE.find(function(r){ return r.id===ids[seed%ids.length]; }) || ENERGY_TABLE[0];
  const lv = level || studentLevel(s);
  const venueText = cfg.venue==='track' ? '田径场直道' :
                    (cfg.venue==='indoor' ? '室内馆（折返 / 单车间歇替代）' : '田径场直道（雨天改室内折返）');
  const isLong = row.id==='aerobic_base';
  const rows=[];
  rows.push({
    g:COND_GROUP, name:'专项体能 · 热身与激活',
    dose: isLong ? ' 慢跑 5 min + 动态热身 8 min' : ' 慢跑 400 m + 动态热身 8 min + 3×20 m 逐步加速',
    intensity:'HR 60–70% · 不产生疲劳', rest:'—',
    note:'场地：'+venueText+'；踝/髋/胸椎活动度各 1 组，最后 2 组加速到 85%。',
    kind:'cond', alt:{down:[],up:[]}
  });
  rows.push({
    g:COND_GROUP, name:'专项体能 · '+row.goal,
    dose:' '+row.dose[lv]+(row.work.indexOf('持续')===0?'':'（工作 '+row.work+'）'),
    intensity: row.zone+' · RPE '+row.rpe,
    rest:'次 '+row.rest,
    note:'场地：'+venueText+'；手段 '+row.means+'。'+row.note+' 记录完成组数、最好/最差成绩与掉速%。',
    kind:'cond', condId:row.id, condGoal:row.goal, alt:{down:[],up:[]}
  });
  return rows;
}
/* 代谢 / 循环 / 离散训练 */
function conditioningRow(phaseKey, seed, cfg){
  const eq = new Set(state.equip||[]);
  const build = function(list){
    if(!list.length) return null;
    const c = list[seed%list.length];
    return c;
  };
  let pool = CONDITIONING.filter(function(c){ return c.phases.indexOf(phaseKey)>=0 && c.equip.every(function(x){ return eq.has(x); }); });
  let c = null;
  if(cfg && cfg.discrete){
    c = build(pool.filter(function(x){ return x.id==='discrete'; })) ||
        build(CONDITIONING.filter(function(x){ return x.id==='discrete'; }));
  }
  if(!c) c = build(pool);
  if(!c) c = build(CONDITIONING.filter(function(x){ return c===null && x.equip.every(function(q){ return eq.has(q); }); }));
  if(!c) return null;
  return {
    g:'代谢调节', name:'代谢调节 · '+c.name,
    dose:' '+c.scheme, intensity:c.load, rest:'按方案',
    note:'目标：'+c.target+'；如出现动作变形或心率过高，立即降档或改为离散训练。',
    kind:'metcon', alt:{down:[],up:[]}
  };
}
const EMPHASIS_BY_TYPE = { lower:'strength', upper:'strength', speed:'power', lower2:'volume', upper2:'volume' };
const EMPHASIS_LABEL = { strength:'高强度日', power:'爆发 / 体能日', volume:'容量日', conditioning:'专项体能日', taper:'赛前减量日' };
/* 奥举 = 功率类：杠铃抓举/挺举/高翻及其变式（标签含「奥举」）。
   铁律：① 只能进「功率」板块，排在速度/增强式之后、绝对力量之前；
        ② 只能做主项，绝不进辅助池；
        ③ 单次训练课二选一，由运动员/教练自行决定：
           · 群聚组 1×15：一次 1 个，共 15 个，每个之间歇 15–30 s
             —— 起下一次的时机按【该运动员个体化的心率上限】判定（见 clusterHRInfo）
           · 传统组 3×3 或 3×5：每组不超过 5 个 */
const OLY_TAG = '奥举';
const OLY_MAX_REPS = 5;          /* 传统组每组上限 */
const OLY_CLUSTER_TOTAL = 15;    /* 群聚组总量：1 组 15 个单次 */
const OLY_CLUSTER_REST = '15–30 s';
const POWER_MAINS = ['power_clean','split_jerk','push_press_behind_neck','snatch','power_snatch','hang_snatch','hang_power_clean','clean_pull','snatch_pull','snatch_deadlift','overhead_squat'];
const STRENGTH_MAINS = ['back_squat','deadlift','bench_press','front_squat','ohp'];
function isOlyEx(e){ return !!(e && e.tags && e.tags.indexOf(OLY_TAG)>=0); }
function isOlyKey(k){ return isOlyEx(getEx(k)); }

/* ============ 群聚组心率调控：按运动员「实际心率」个体化（HR-determined rest） ============
   文献依据（详见 data.js 文献库）：
     · Buskard A, et al. Heart Rate Determined Rest Intervals in Hypertrophy-Type Resistance
       Training. JEPonline, 2017;20(1):13-22 —— 以个体自身心率标记决定间歇，显著优于固定 60 s。
     · Piirainen JM, et al. / Polar Work-Rest Guide Whitepaper, 2023 —— 逐组识别峰值心率，
       由峰值推导个体化恢复心率目标，而非固定绝对值。
     · Latella C, et al. Sports Medicine, 2019（25 篇急性研究 meta）；
       Tufano JJ, Brown LE, Haff GG. JSCR, 2017；Jukic I & Tufano JJ. J Hum Kinet, 2019；
       Davies TB, et al. Sports Medicine, 2021；Jukic I, et al. Sports Medicine, 2021 ——
       群聚组 15–45 s 组内间歇维持杠速/功率，目标是「掉速 ≤10%」，不是等心率回到安静水平。
     · Hardee JP, et al. JSCR, 2012；Harris RC, et al. 1976 / Sahlin & Ren 1989 ——
       PCr 20–30 s 恢复约 50%、60 s 约 75%，等降到 120–130 bpm 需数分钟，会错过恢复窗口。
   结论：绝对心率阈值不可跨个体套用（HRmax、静息心率、心率恢复速率个体差异极大）。
   本工作台用「实测峰值心率 × 回落系数」或「%HRmax / %HRR」推导每人自己的恢复上限；
   大多数人约 150 bpm，实测峰值 185 → 165，峰值 200 → 178/180。 */
const CLUSTER_HR = {
  defaultTarget:150,   /* 大多数人默认约 150 bpm */
  peakRatio:0.89,      /* 恢复目标 = 实测峰值 × 0.89（约回落 20–25 bpm） */
  maxPct:0.78,         /* 无实测峰值、按最大心率推算时：HRmax × 0.78 */
  safeLo:0.72, safeHi:0.90   /* 适宜恢复区间（%HRmax） */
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
  s = s || selectedStudent() || {};
  const hm=hrMaxOf(s), rest=hrRestOf(s);
  const mode=s.clustermode||'default';
  const ratio=clamp(num(s.clusterpct)||CLUSTER_HR.peakRatio,0.75,0.97);
  const peak=num(s.hrpeak), manual=num(s.clusterhr);
  let target,basis;
  if(mode==='manual' && manual!==null && manual>=100 && manual<=210){ target=Math.round(manual); basis='教练/运动员手动设定'; }
  else if(mode==='peak' && peak!==null && peak>=120 && peak<=225){ target=Math.round(peak*ratio); basis='实测峰值 '+peak+' bpm × '+ratio.toFixed(2); }
  else if(mode==='hrmax'){ target=Math.round(hm*CLUSTER_HR.maxPct); basis='最大心率 '+hm+' bpm × '+CLUSTER_HR.maxPct; }
  else if(peak!==null && peak>=120 && peak<=225){ target=Math.round(peak*ratio); basis='实测峰值 '+peak+' bpm × '+ratio.toFixed(2); }
  else { target=CLUSTER_HR.defaultTarget; basis='默认：大多数运动员约 '+CLUSTER_HR.defaultTarget+' bpm'; }
  target=clamp(Math.round(target),110,205);
  const pctMax=Math.round(target/hm*100);
  const pctHRR=Math.round((target-rest)/Math.max(1,hm-rest)*100);
  const hi=Math.round(CLUSTER_HR.safeHi*100), lo=Math.round(CLUSTER_HR.safeLo*100);
  const zone = pctMax>hi ? '偏高：接近极限强度，警惕掉速与恢复不足'
             : pctMax<lo ? '偏低：等待过久，会错过 20–30 s 的 PCr 再合成窗口'
             : '适宜：落在 '+lo+'–'+hi+'% HRmax 的爆发力训练恢复区间';
  return { target:target, basis:basis, pctMax:pctMax, pctHRR:pctHRR, zone:zone,
           hrMax:hm, rest:rest, estimated:hrMaxEstimated(s), mode:mode, ratio:ratio, peak:peak };
}
function clusterHRPhrase(s){
  const i=clusterHRInfo(s);
  /* 句内不用「；」，保证渲染/切换时的整段替换可靠 */
  return '心率回落至 ≤'+i.target+' bpm（'+i.basis+' · 约 '+i.pctMax+'% HRmax / '+i.pctHRR+'% HRR · '+i.zone.split('：')[0]+'）或呼吸基本平复再做下一个';
}
function clusterRestText(s){
  return '每个 15–30 s · 心率 ≤'+clusterHRInfo(s).target+' bpm（按心率调）';
}
function hrTargetNow(){ return clusterHRInfo(selectedStudent()).target; }
/* 已生成计划也随心率参数实时刷新（不必重新生成） */
function syncClusterHR(day,s){
  if(!day||!day.rows) return;
  const st=s||selectedStudent();
  const phrase=clusterHRPhrase(st), rest=clusterRestText(st);
  day.rows.forEach(function(r){
    if(!r.olySwitch || !r.struct || r.struct.type!=='cluster') return;
    r.rest=rest;
    r.dose=doseText(r.struct, st);
    const n=String(r.note||'');
    if(/心率[^；]*bpm/.test(n)) r.note=n.replace(/心率[^；]*bpm[^；]*/g,phrase);
    else r.note=n+';'+phrase;
  });
}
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
/* ===== 赛前减量（Tapering）：参照高水平运动队「最晚力量训练在赛前 10 天以外」 ===== */
/* 若设置了比赛日期，则赛前 10 天内不再安排大强度力量主项，只做速度/技术/核心 */
function daysToCompetition(dayDate){
  if(!state.competitionDate) return null;
  const comp = new Date(state.competitionDate+'T00:00:00');
  const d = dayDate instanceof Date ? dayDate : new Date(dayDate+'T00:00:00');
  return Math.round((comp - d) / 86400000);
}
function isTaperDay(dayDate){
  const d = daysToCompetition(dayDate);
  return d!==null && d>=0 && d<=10;
}
/* 动作节奏标注：参照图片中的 301 / 30X 节奏代码
   301 = 离心 3s · 底部不停 · 向心 1s（控制型，储备期用）
   30X = 离心 3s · 底部不停 · 向心爆发（功率/速度/转化期用）
   20X = 离心 2s · 向心爆发（转化期后半段，更专项化） */
function tempoFor(phaseKey, isOly){
  if(isOly) return '10X';  /* 奥举：快速下放、爆发上拉 */
  if(phaseKey==='gpp') return '301';
  if(phaseKey==='power' || phaseKey==='speed') return '30X';
  return '20X';  /* conversion */
}
function tempoDesc(t){
  const map = { '301':'离心 3s · 向心 1s（控制型）', '30X':'离心 3s · 向心爆发', '20X':'离心 2s · 向心爆发（专项化）', '10X':'快速下放 · 爆发上拉' };
  return map[t] || '';
}
/* 专项转化期动作幅度渐进：参照图片「全幅度 → 半幅度 → 1/4」
   转化期后半段把全蹲改为 1/4 蹲或半蹲，更接近篮球专项发力角度 */
function conversionSquatVariant(key, weekInPhase, phaseWeeks){
  if(key!=='back_squat') return key;
  if(weekInPhase > phaseWeeks/2){
    /* 转化后半段：用 1/4 蹲（高负荷、短行程、专项化） */
    const q = getEx('quarter_squat');
    return q && isAvail(q.id) && q.equip.every(function(id){ return state.equip.includes(id); }) ? q.id : key;
  }
  return key;
}
/* 法式对比组 / PAP 复合组 */
function contrastRow(mainKey, phaseKey, s, emphasis){
  const e = getEx(mainKey); if(!e) return null;
  const rm = lift1RM(s, mainKey);
  const isOly = isOlyKey(mainKey);
  const isLower = ['back_squat','deadlift','rdl','front_squat','bulgarian_split_squat'].indexOf(mainKey)>=0;
  const pct = emphasis==='power' ? 80 : 85;
  const w = rm ? round25(rm*pct/100) : null;
  const upper = ['push_press_behind_neck','split_jerk','ohp','bench_press'].indexOf(mainKey)>=0;
  if(isOly){
    const b = upper ? '药球胸前推 / 增强式俯卧撑 ×3' : '立定跳远 / 连续纵跳 ×3';
    const bg = upper ? '药球或自重' : '轻、快';
    return {
      g:'对比组（激活后增强 PAP）', name:'复合式对比组 · '+e.name+' + '+(upper?'爆发推':'跳跃'),
      dose:' 3 轮 × ('+e.name+' 2 次 + 3 次爆发'+(upper?'推':'跳')+')',
      intensity: w ? (pct+'% · '+w+' kg') : (pct+'% · 按 1RM 换算'),
      rest:'组内 15–20s · 轮间 3–4 min',
      note:'A1 '+e.name+' ×2（'+pct+'%，重）→ 组内休息 15–20s → A2 '+b+'（'+bg+'）；靠激活后增强效应把力量转成爆发功率，速度一旦下降即结束。',
      alt:{down:['去掉 A1，只做 A2 爆发动作'],up:['A2 改负重（10–15% 体重）']}, kind:'contrast'
    };
  }
  const a2 = isLower ? '跳深 / 跳箱（40–50 cm）' : '增强式俯卧撑';
  const a3 = isLower ? '负重跳（约 20% 体重）' : '药球胸前推（3–5 kg）';
  const a4 = isLower ? '加速跳 / 连续纵跳' : '快速伸缩俯卧撑';
  return {
    g:'对比组（激活后增强 PAP）', name:'法式对比组（French Contrast）· '+e.name,
    dose:' 3 轮 × (3 + 5 + 6 + 8)',
    intensity: w ? ('A1 '+pct+'% · '+w+' kg') : ('A1 '+pct+'% · 按 1RM 换算'),
    rest:'动作间 15–20s · 轮间 3–4 min',
    note:'A1 '+e.name+' ×3（'+pct+'%）→ A2 '+a2+' ×5 → A3 '+a3+' ×6 → A4 '+a4+' ×8；重—轻—重—轻交替，靠激活后增强效应（PAP）把力量转成功率。每组质量优先，掉速即停。',
    alt:{down:['只做 A1+A2（两段对比）'],up:['A3 负重加到 30% 体重']}, kind:'contrast'
  };
}

function buildDay(phaseKey,weekInPhase,phaseWeeks,slot,s,analysis,weekNo,weekIdx,exposure){
  const p=PHASES[phaseKey];
  const used=[]; const rows=[];
  const ramp = phaseWeeks>1 ? (weekInPhase-1)/(phaseWeeks-1) : 0.5;
  const level = studentLevel(s);
  const emphasis = EMPHASIS_BY_TYPE[slot.type]||'strength';
  const cfg = slot.condCfg || condConfig();
  const hasCond = slot.condIdx!=null;
  const isDeload = slot.deload!=null ? !!slot.deload : isDeloadWeek(phaseKey,weekInPhase,phaseWeeks,weekNo);
  let condHigh=false, condGoal='';
  if(hasCond){
    const ids=condIds(phaseKey,cfg);
    const er=ENERGY_TABLE.find(function(r){ return r.id===ids[(weekIdx*2+slot.condIdx)%ids.length]; });
    if(er){ condHigh = ['aerobic_base','aerobic_mixed'].indexOf(er.id)<0; condGoal=er.goal; }
  }

  /* ===== 赛前减量日（Tapering）：赛前 10 天内不安排大强度力量，只做速度/技术/核心 =====
     参照高水平运动队「最晚的力量训练在赛前 10 天以外」（图片 Macro1 周期表）：
     赛前 10 天力量训练停止，保留短冲/增强式（低量、高质量）+ 核心 + 专项技术，
     让神经肌肉系统充分恢复、峰值功率在比赛日表达。 */
  const taperDay = isTaperDay(slot.date);
  if(taperDay){
    const dToComp = daysToCompetition(slot.date);
    pickFromCat(['弹跳速度'],used,weekIdx,1).forEach(function(e){
      used.push(e.id); usageGlobal[e.id]=(usageGlobal[e.id]||0)+1;
      rows.push({
        g:'速度 / 增强式（赛前激活）', name:e.name, dose:' 2 组 × 3 次', intensity:'高质量 · 不追量',
        rest:'120s', note:e.cues+'；赛前减量：只做 2 组、每组全力，掉速即停', alt:altInfo(e), kind:'plyo'
      });
    });
    /* 赛前短冲激活（不追极限） */
    if(dToComp<=5){
      rows.push({ g:'速度 / 增强式（赛前激活）', name:'短距离激活冲刺', dose:' 3 组 × 15 m', intensity:'85–90% 全速',
        rest:'每趟走回', note:'赛前 5 天内：短冲激活神经肌肉，每趟全力但不追极限，组间充分恢复', kind:'speed' });
    } else {
      pickSpeed(used,weekIdx+3).forEach(function(e){
        used.push(e.id); usageGlobal[e.id]=(usageGlobal[e.id]||0)+1;
        rows.push({ g:'速度 / 增强式（赛前激活）', name:e.name, dose:' 4 组 × 20 m', intensity:'全速 · 组间充分恢复',
          rest:'120s', note:e.cues+'；赛前减量期：保留速度训练，低量高质量', alt:altInfo(e), kind:'speed' });
      });
    }
    /* 核心 1–2 个 */
    pickFromCat(['核心'],used,weekIdx+5,2).forEach(function(e){
      used.push(e.id); usageGlobal[e.id]=(usageGlobal[e.id]||0)+1;
      rows.push({
        g:'核心与恢复', name:e.name, dose:' 2 组 × 12 次', intensity:'RPE 6–7', rest:'45–60s',
        note:e.cues+'；赛前核心：低量维持，不求进步', alt:altInfo(e,true), kind:'core'
      });
    });
    const orderT=[]; const CNT=['一','二'];
    rows.forEach(function(r){ if(r.g && orderT.indexOf(r.g)<0) orderT.push(r.g); });
    rows.forEach(function(r){ if(r.g) r.group=CNT[orderT.indexOf(r.g)]+'、'+r.g; });
    return {
      week:weekNo, phaseKey:phaseKey, phaseName:p.name+' · 赛前减量', weekInPhase:weekInPhase, level:level,
      dateStr:fmtDate(slot.date), weekday:WEEKDAYS[slot.date.getDay()],
      title:'赛前减量日（距比赛 '+dToComp+' 天）', emphasis:'taper', deload:false, taper:true,
      specialty:'', rows:rows, taperDay:true
    };
  }


  /* ========== 专项体能日：独立成课，绝不同日叠加力量/增强式 ==========
     依据：高低负荷日分离（high-low approach, Francis；Issurin 板块周期；Verkhoshansky 专项训练理论）——
     高 CNS 需求的田径场速度/耐力课与力量课必须分开，同日串联会互相稀释质量并显著抬升伤病风险。
     当天结构固定为：热身激活 → 体能主课（如 8×150 m）→ 核心 1–2 个 + 整理恢复。 */
  if(hasCond){
    condSession(s, phaseKey, weekIdx*2+slot.condIdx, cfg, level).forEach(function(r){ rows.push(r); });
    const condCore = isDeload ? 1 : 2;
    pickFromCat(['核心'],used,weekIdx+5,condCore).forEach(function(e){
      used.push(e.id); usageGlobal[e.id]=(usageGlobal[e.id]||0)+1;
      rows.push({
        g:'核心与恢复', name:e.name, dose:' 3 组 × 30–45s / 12 次', intensity:'RPE 6–7', rest:'45–60s',
        note:e.cues+'；体能课后补核心，课后 5 min 内心率降至 120 bpm 以下，静态拉伸 6–8 min、补水 400–600 ml',
        alt:altInfo(e,true), kind:'core'
      });
    });
    const condInfo = { venue:cfg.venue, goal:condGoal, high:condHigh, idx:slot.condIdx };
    let spec='';
    (s.schedule||[]).forEach(function(x){
      if(x.day===WEEKDAYS[slot.date.getDay()]) spec += (spec?'；':'')+x.content+'（'+x.minutes+'分钟，强度'+x.level+'）';
    });
    const CN0=['一','二','三'];
    const order0=[];
    rows.forEach(function(r){ if(r.g && order0.indexOf(r.g)<0) order0.push(r.g); });
    rows.forEach(function(r){ if(r.g) r.group=CN0[order0.indexOf(r.g)]+'、'+r.g; });
    return {
      week:weekNo, phaseKey:phaseKey, phaseName:p.name, weekInPhase:weekInPhase, level:level,
      dateStr:fmtDate(slot.date), weekday:WEEKDAYS[slot.date.getDay()],
      title:'专项体能日'+(condGoal?(' · '+condGoal):'')+(isDeload?' · 减载':''),
      emphasis:'conditioning', deload:isDeload, cond:condInfo, specialty:spec, rows:rows,
      condOnly:true
    };
  }

  /* ========== 一、速度 / 增强式（永远排第一：中枢神经最清醒、动作质量最高） ========== */
  pickFromCat(['弹跳速度'],used,weekIdx,1).forEach(function(e){
    used.push(e.id); usageGlobal[e.id]=(usageGlobal[e.id]||0)+1;
    let dose=' 3 组 × 3 次', it='激活用 · 落地质量优先', rest='90s';
    if(isDeload){ dose=' 2 组 × 3 次'; it='激活为主 · 不追强度'; rest='90s'; }
    else if(emphasis==='power'){ dose=' 4 组 × 3 次'; it='最大功率 · 每组质量优先'; rest='120s'; }
    else if(emphasis==='volume'){ dose=' 3 组 × 5 次'; it='节奏跳 · 不追高度'; rest='75–90s'; }
    const isDist = /冲刺|跨步跳|单足跳|蛙跳|高抬腿|A 字|跑/.test(e.name) && !/立定/.test(e.name);
    if(isDist){
      dose = isDeload ? ' 2 组 × 15 m' : (emphasis==='power' ? ' 4 组 × 20 m' : ' 3 组 × 20 m');
    }
    rows.push({ g:'速度 / 增强式', name:e.name, dose:dose, intensity:it, rest:rest, note:e.cues, alt:altInfo(e), kind:'plyo' });
  });
  let sprintAdded=false;
  if(emphasis==='power' && !hasCond && !isDeload){
    pickSpeed(used,weekIdx+3).forEach(function(e){
      used.push(e.id); usageGlobal[e.id]=(usageGlobal[e.id]||0)+1;
      const dose = phaseKey==='speed' ? ' 4–6 组 × 20–30 m' : (phaseKey==='conversion' ? ' 5 组 × 全场折返' : ' 6 组 × 10–20 m');
      rows.push({ g:'速度 / 增强式', name:e.name, dose:dose, intensity:'全速 · 组间充分恢复', rest:'60–120s', note:e.cues, alt:altInfo(e), kind:'speed' });
      sprintAdded=true;
    });
  }

  /* ========== 二、功率（奥举） → 三、绝对力量：奥举永远在绝对力量之前 ==========
     ★ 三大必练奥举（高翻 / 颈后急推 / 杠铃分腿挺举）：每次力量课必排 1 个，
     按 exposure 轮转 → 一个周期内三个动作都会被排到，每个都带「群聚 1×15 / 传统 3×3 / 传统 3×5」按钮。
     容量日、减载周同样保留 1 个奥举（低量保技术），不再被砍掉。 */
  const strengthPool = (MAIN_BY_DAYTYPE[slot.type]||[]).filter(function(k){ return !isOlyKey(k) && isAvail(k); });
  const fallbackStrength = MAIN_IDS.filter(function(k){ return !isOlyKey(k) && isAvail(k); });
  let chosen = [];
  const olyKey = pickOlyByAbility(s, slot.type, exposure);   /* 当日奥举主项（按能力调配，三选一） */
  if(olyKey) chosen.push(olyKey);
  const sp = strengthPool.length ? strengthPool : fallbackStrength;
  if(sp.length) chosen.push(sp[0]);                      /* 绝对力量主项 */
  /* 一天最多 1 个奥举主项（绝不超过 5 个奥举动作） */
  if(chosen.filter(function(k){ return isOlyKey(k); }).length>1){
    const firstOly = chosen.find(function(k){ return isOlyKey(k); });
    chosen = chosen.filter(function(k){ return !isOlyKey(k) || k===firstOly; });
  }
  /* 专项转化期后半段：全蹲 → 1/4 蹲（更接近篮球专项发力角度，参照图片 ROM 渐进） */
  chosen = chosen.map(function(k){ return phaseKey==='conversion' ? conversionSquatVariant(k, weekInPhase, phaseWeeks) : k; });
  chosen.forEach(function(key){
    const e=getEx(key); if(!e) return;
    const isOly = isOlyKey(key);
    const idx = exposure[key]=(exposure[key]||0)+1;
    const mp = mainPrescription(s,key,phaseKey,weekInPhase,phaseWeeks,idx);
    /* ① 先定组次：储备期以最大力量为主（5×5 → 4×5 → 4×4 → 3×3 递进），
         容量日每 3 周补一次 5×10（有体能课改 3×10） */
    let st;
    /* 奥举优先：按学生偏好（向前传播）生成；无偏好时储备期群聚 1×15、功率/转化期传统 3×3；
       减载周一律传统 3×3 @70%（保技术、不追负荷，仍满足「奥举传统组 3×3」规则） */
    if(isOly) st = olyStructForStudent(s, key, mp, isDeload);
    else if(isDeload) st={ type:'traditional', sets:2, reps:3, plus:0, segments:1, intraRest:0 };
    else if(emphasis==='volume' && weekIdx%3===0) st = volumeStruct(hasCond);
    else st = mainStructForProgressive(s, key, mp.blockIdx, emphasis);   /* ★ 渐进触顶驱动组次升级 */
    /* ★ 渐进序号按「形态」独立计数：奥举群聚/3×3/3×5 各自从 1 起递增，互不串档 */
    const pk = progKeyFor(key, st, isOly);
    const pidx = exposure['prog|'+pk] = (exposure['prog|'+pk]||0)+1;
    /* ② 强度：渐进超负荷（开把减5%，每次+2.5%，RPE调节递增）
       力量日走渐进轨迹让运动员"看到提升"；容量日/减载日用固定低强度不参与渐进 */
    const isVolStruct = st.reps>=8;   /* 5×10 / 3×10 容量课 */
    let pct, pl, progPhrase='';
    if(isDeload || isVolStruct){
      /* 容量课 / 减载周：固定强度，不参与渐进递增（维持工作容量、保技术） */
      const fi = prilepinInfo(st, isOly);
      const fixedPct = isDeload ? Math.min(fi.max, 70) : Math.min(fi.max, hasCond?72.5:70);
      pl = { pct:fixedPct, info:fi, capped:true, base:fixedPct };
      pct = fixedPct;
      progPhrase = isDeload ? '减载周 · 不参与渐进（只保技术）' : '容量课 · 不参与渐进（维持工作容量）';
    } else {
      /* 力量日：渐进超负荷 —— 开把 = 推荐−5%，每次 +2.5%，RPE 调节 */
      const pg = progressionPct(s, key, st, false, isOly, pidx);
      pct = pg.pct;
      pl = { pct:pg.pct, info:pg.info, capped:true, base:pg.pct };
      progPhrase = pg.phrase;
      /* strength emphasis 微调（只影响本次显示，不破坏渐进轨迹） */
      if(emphasis==='strength') pct = Math.min(pct+2.5, pg.info.max);
    }
    const est = mp.est;
    const weight = est ? round25(est*pct/100) : null;
    const rest = mainRestText(st, pct, s);

    const tags=[];
    const tempo = tempoFor(phaseKey, isOly);
    if(isOly){
      const _prof = olyProfile(s);
      const _w = Math.round((_prof.weights[key]||0)*100);
      tags.push('奥举=功率类，只做主项、不排进辅助；三大必练（高翻／颈后急推／杠铃分腿挺举）按运动员能力调配，今天排「'+e.name+'」（周期权重 '+_w+'%，'+_prof.reason+'）；今天二选一：群聚 1×15 或传统 3×3 / 3×5（在动作名下方点选）');
    }
    if(!isDeload){
      if(isVolStruct) tags.push('容量课：'+st.sets+'×'+st.reps+'（总量 '+pl.info.total+' 次），维持工作容量与肌肉耐力，不追强度');
      else { tags.push('最大力量：'+st.sets+'×'+st.reps+' @ '+pct+'%（总量 '+pl.info.total+' 次），组间 5 分钟起，最后一组仍要快');
             tags.push(progPhrase); }   /* ★ 渐进超负荷信息 */
      tags.push('动作节奏 '+tempo+'（'+tempoDesc(tempo)+'）');
    }
    if(isOly && st.type==='cluster') tags.push('群聚组：共 15 个单次，每个之间歇 15–30 s；'+clusterHRPhrase(s)+'，掉速/掉高度即停（文献：Buskard 2017 心率决定间歇／Latella 2019 杠速维持 ≤10% 掉速）');
    if(isOly && st.type==='traditional') tags.push('传统组：3 组 × '+st.reps+' 次，组间 5–6 min，每组最后 1 次仍要快、不硬拉');
    if(hasCond) tags.push('本节体能课前完成，田径课后只做核心');
    if(key==='quarter_squat') tags.push('专项转化期：1/4 蹲（短行程、高负荷），更接近篮球防守滑步与起跳发力角度');

    const row = {
      g: isOly ? '功率（奥举）' : '绝对力量',
      liftId:key, name:e.name, struct:st, dose:doseText(st),
      olySwitch:isOly||undefined,
      intensity: weight ? (pct+'% · '+weight+' kg') : (pct+'% · 按 1RM 换算'),
      rest:rest, note:tags.join('；')+'；'+e.cues, alt:altInfo(e),
      basePct:pct, est1RM:est, deload:!!isDeload, tempo:tempo,
      progSession:(isDeload||isVolStruct)?null:pidx,   /* 该形态第几次力量训练（渐进序号，奥举三档独立） */
      progKey:pk,                                       /* 渐进状态键（奥举按形态分开） */
      progression:progPhrase,                            /* 渐进描述文案 */
      reg:{ block:mp.block.id, step:mp.step+1, of:6, pct:pct, weight:weight }
    };
    refreshMainLoad(row, s);   /* 生成时显式使用本计划学生，不能读取尚未切换的旧计划 */
    rows.push(row);
    used.push(key); usageGlobal[key]=(usageGlobal[key]||0)+1;
  });

  /* ========== 四、对比组（法式对比 / PAP） ========== */
  let contrast=null;
  if(!isDeload && !hasCond && ['power','speed','conversion'].indexOf(phaseKey)>=0 && (weekIdx%2===0)){
    contrast = contrastRow(chosen[0], phaseKey, s, emphasis);
    if(contrast) rows.push(contrast);
  }

  /* ========== 五、辅助力量（2–3 个；田径课当天不做） ========== */
  let auxCount = emphasis==='volume' ? 3 : 2;
  if(isDeload) auxCount = 2;
  if(contrast) auxCount = Math.max(1, auxCount-1);
  if(sprintAdded) auxCount = Math.max(1, auxCount-1);
  if(hasCond) auxCount = 0;
  if(auxCount>0){
    const blocked=[];
    chosen.forEach(function(k){ (PATTERN_BLOCK[k]||[]).forEach(function(id){ blocked.push(id); }); });
    pickAccessories(analysis,phaseKey,slot.type,used,auxCount,weekIdx,blocked).forEach(function(e){
      used.push(e.id); usageGlobal[e.id]=(usageGlobal[e.id]||0)+1;
      let d = auxDose(e,phaseKey);
      if(isDeload) d = { dose:' 2 组 × 8–10 次', intensity:'RPE 6', rest:'2–3 min' };
      const w = auxWeight(s,e,phaseKey,isDeload);
      rows.push({
        g:'辅助力量', name:e.name, dose:d.dose,
        intensity: w ? (w.pct+'% · '+w.w+' kg') : d.intensity,
        rest:d.rest, note:e.cues, alt:altInfo(e,true), kind:'aux'
      });
    });
  }

  /* ========== 六、专项体能（田径场）：之后只做核心，不再上力量 ========== */
  let condInfo = null;
  if(hasCond){
    condSession(s, phaseKey, weekIdx*2+slot.condIdx, cfg, level).forEach(function(r){ rows.push(r); });
    condInfo = { venue:cfg.venue, goal:condGoal, high:condHigh, idx:slot.condIdx };
  }

  /* ========== 七、核心 / 代谢收尾（合计 1–2 个） ========== */
  let metconHere = false;
  if(!hasCond && !isDeload && cfg.metcon!=='none' && (slot.metconDay || cfg.metcon==='each')){
    const cr = conditioningRow(phaseKey, weekIdx, cfg);
    if(cr){ rows.push(cr); metconHere=true; }
  }
  const coreCount = hasCond ? 2 : 1;
  pickFromCat(['核心'],used,weekIdx+5,coreCount).forEach(function(e){
    used.push(e.id); usageGlobal[e.id]=(usageGlobal[e.id]||0)+1;
    const tail = hasCond
      ? '；课后 5 min 内心率降至 120 bpm 以下，静态拉伸 6–8 min、补水 400–600 ml'
      : '；训练后静态拉伸 6–8 min + 泡沫轴放松';
    rows.push({ g:'核心与恢复', name:e.name, dose:' 3 组 × 30–45s / 12 次', intensity:'RPE 6–7', rest:'45–60s', note:e.cues+tail, alt:altInfo(e,true), kind:'core' });
  });

  /* 专项训练叠加 */
  let spec='';
  (s.schedule||[]).forEach(function(x){
    if(x.day===WEEKDAYS[slot.date.getDay()]) spec += (spec?'；':'')+x.content+'（'+x.minutes+'分钟，强度'+x.level+'）';
  });

  /* 板块按当日出现顺序编号 */
  const CN=['一','二','三','四','五','六','七'];
  const order=[];
  rows.forEach(function(r){ if(r.g && order.indexOf(r.g)<0) order.push(r.g); });
  rows.forEach(function(r){ if(r.g) r.group=CN[order.indexOf(r.g)]+'、'+r.g; });

  return {
    week:weekNo, phaseKey:phaseKey, phaseName:p.name, weekInPhase:weekInPhase, level:level,
    dateStr:fmtDate(slot.date), weekday:WEEKDAYS[slot.date.getDay()],
    title:slot.title+(isDeload?' · 减载':'')+(ramp>0.75&&!isDeload?' · 巩固':''),
    emphasis:emphasis, deload:isDeload, cond:condInfo, specialty:spec, rows:rows
  };
}

function generatePlan(){
  const s=selectedStudent();
  if(!s){ toast('请先选择学生','err'); return; }
  const tw=totalWeeks();
  if(tw<=0){ toast('请至少设置一个阶段周数','err'); return; }
  if(!state.available.length){ toast('动作池为空，请先到「动作库与器械」勾选可用动作','err'); return; }
  /* ★ 三大必练奥举（高翻/颈后急推/分腿挺举）：被误取消勾选但器械具备 → 自动补回 */
  const olyAdded = ensureOlyCoreAvailable();
  if(olyAdded.length){
    saveState(); renderLibrary();
    toast('已自动补上必练奥举主项：'+olyAdded.join('、'),'ok');
  }
  const availMains=MAIN_IDS.filter(function(k){ return isAvail(k); });
  if(!availMains.length) toast('提示：未勾选任何主项，本次计划只含增强式/辅助/体能模块','err');
  else if(state.available.length<15) toast('提示：可用动作仅 '+state.available.length+' 个，辅助动作重复度会偏高','err');
  const days=[]; const tpl=WEEK_TEMPLATES[state.sessionDays]||WEEK_TEMPLATES[4];
  const cfg=condConfig();
  /* 体能课优先落在速度日，其余按「间隔最大化 + 类型优先级」分配 */
  const pickedDays=pickCondDays(tpl,cfg.perWeek);
  const orderIdx=pickedDays.map(function(d){ return tpl.findIndex(function(sl){ return sl.day===d; }); });
  /* 代谢课默认放在容量日（低中枢负荷），没有容量日就放最后一个体能日 */
  const volSlot=tpl.find(function(x){ return x.type==='lower2'||x.type==='upper2'; });
  const metconDayNo = volSlot ? volSlot.day : (pickedDays.length ? pickedDays[pickedDays.length-1] : null);
  const cfgWithDays=Object.assign({},cfg,{ days:orderIdx.map(function(i){ return tpl[i].day; }).sort(function(a,b){ return a-b; }) });
  usageGlobal={};
  const baseMonday=mondayOf(new Date(state.startDate+'T00:00:00'));
  const analysis=renderAnalysis();
  const exposure={};
  let weekNo=1;
  PHASE_ORDER.forEach(function(pk){
    const n=state.phaseWeeks[pk]||0;
    for(let w=1;w<=n;w++){
      const dl = isDeloadWeek(pk,w,n,weekNo);
      tpl.forEach(function(slot,si){
        const d=addDays(baseMonday,(weekNo-1)*7+(slot.day-1));
        const ci=orderIdx.indexOf(si);
        days.push(buildDay(pk,w,n,Object.assign({},slot,{date:d,condCfg:cfgWithDays,condIdx:ci>=0?ci:null,metconDay:slot.day===metconDayNo,deload:dl}),s,analysis,weekNo,w-1,exposure));
      });
      weekNo++;
    }
  });
  const plan={
    id:uid(), studentId:s.id, studentName:s.name, level:studentLevel(s),
    createdAt:new Date().toLocaleString('zh-CN'),
    config:{ phaseWeeks:JSON.parse(JSON.stringify(state.phaseWeeks)), sessionDays:state.sessionDays,
             startDate:state.startDate, specHours:state.specHours, specScheduleText:state.specScheduleText,
             cond:cfgWithDays, deload:deloadConfig(), availableCount:state.available.length },
    analysis:analysis, days:days
  };
  state.plans.unshift(plan);
  if(state.plans.length>20) state.plans.length=20;
  state.currentPlanId=plan.id;
  saveStateNow(); renderPlan(); renderOverview(); renderStudents(); fillRpeDays();
  toast('已生成 '+tw+' 周 / '+days.length+' 个训练日的计划','ok');
}
function currentPlan(){ return state.plans.find(function(p){ return p.id===state.currentPlanId; })||state.plans[0]||null; }
function renderPlan(){
  const p=currentPlan();
  if(!p){ $('#planPreview').innerHTML='<div class="empty"><div class="big">▤</div>尚未生成计划</div>'; $('#planMeta').textContent=''; return; }
  /* 群聚组心率上限按该计划所属运动员的实际心率参数实时刷新（仅在心率参数变化时才重算） */
  const hrStu=getStudent(p.studentId)||selectedStudent();
  var _hrKey=hrStu?(hrStu.id+'|'+(hrStu.clustermode||'')+'|'+(hrStu.clusterhr||'')+'|'+(hrStu.hrpeak||'')+'|'+(hrStu.hrmax||'')+'|'+(hrStu.clusterpct||'')):'null';
  if(!renderPlan._hrSync || renderPlan._hrSync.key!==_hrKey || renderPlan._hrSync.planId!==p.id){
    p.days.forEach(function(d){ syncClusterHR(d, hrStu); });
    renderPlan._hrSync={key:_hrKey,planId:p.id};
  }
  $('#planMeta').textContent=p.studentName+' · '+p.days.length+' 个训练日 · '+p.level+' · 生成于 '+p.createdAt;
  /* 按周分组（用 Map 代替 find，O(n)→O(1)） */
  const weekMap=new Map(), groups=[];
  p.days.forEach(function(d){
    var g=weekMap.get(d.week);
    if(!g){ g={week:d.week,days:[]}; weekMap.set(d.week,g); groups.push(g); }
    g.days.push(d);
  });
  /* 渐进文案缓存（同主项同 sessionIdx 的文案不重复拼接） */
  var _dayCounter=0;
  const html = groups.map(function(g){
    const ph=PHASES[g.days[0].phaseKey];
    const body=g.days.map(function(d){
      const di=_dayCounter++;   /* 用计数器代替 p.days.indexOf(d)，O(n)→O(1) */
      let lastGroup='';
      const parts=[];
      d.rows.forEach(function(r,ri){
        let head='';
        if(r.group && r.group!==lastGroup){ lastGroup=r.group; head='<div class="ex-group">'+esc(r.group)+'</div>'; }
        const alt = (r.alt&&(r.alt.down.length||r.alt.up.length))
          ? '<div class="alt-line">'+(r.alt.down.length?'<span class="down">↓ 降阶：'+esc(r.alt.down.join(' / '))+'</span>':'')+(r.alt.up.length?'<span class="up">↑ 升阶：'+esc(r.alt.up.join(' / '))+'</span>':'')+'</div>'
          : '';
        const olyBtn = r.olySwitch
          ? (function(){
              const cur=olyPresetKey(r.struct);
              return '<span class="oly-opts">'+
                [['cluster15','群聚 1×15'],['trad3','传统 3×3'],['trad5','传统 3×5']].map(function(x){
                  return '<button class="oly-chip'+(cur===x[0]?' on':'')+'" type="button" data-day="'+di+'" data-row="'+ri+'" data-set="'+x[0]+'" title="'+olyPresetLabel(x[0])+'：单次训练课自行选择">'+x[1]+'</button>';
                }).join('')+'</span>';
            })()
          : '';
        parts.push(head+'<div class="ex-row"><div class="nm">'+esc(r.name)+olyBtn+alt+'</div><div>'+esc(r.dose)+'</div><div>'+esc(r.intensity)+'</div><div>'+esc(r.rest)+'</div><div class="ex-cues">'+esc(r.note)+'</div></div>');
      });
      const rowHtml=parts.join('');
      /* emphasis 颜色预计算 */
      var emphBg='',emphCl='';
      if(d.emphasis){ const m={strength:['#fdecec','#c9383d'],power:['#f2ecff','#6b4fd8'],conditioning:['#e8f3ff','#1b6ec2'],taper:['#fff4e0','#b26a00'],volume:['#eaf7ef','#1e8a52']};var em=m[d.emphasis]||['',''];emphBg=em[0];emphCl=em[1]; }
      const hasStruct=d.rows.some(function(r){ return r.liftId; });
      return '<div class="day-card"><div class="day-head"><div class="t">'+esc(d.dateStr)+'（'+esc(d.weekday)+'） · '+esc(d.title)+'</div>'+
        '<div class="flex-wrap" style="justify-content:flex-end"><span class="tag" style="background:'+ph.color+'22;color:'+ph.color+'">第'+esc(d.week)+'周 · '+esc(d.phaseName)+'</span>'+
        (d.emphasis?'<span class="tag" style="background:'+emphBg+';color:'+emphCl+'">'+esc(EMPHASIS_LABEL[d.emphasis]||'')+'</span>':'')+
        (d.deload?'<span class="tag" style="background:#fff4e0;color:#b26a00">减载周</span>':'')+
        (d.cond?'<span class="tag orange">'+esc(d.cond.venue==='indoor'?'室内体能课':'田径场体能课')+(d.cond.high?' · 高强度':' · 有氧')+'</span>':'')+
        (d.specialty?'<span class="tag gray">专项：'+esc(d.specialty)+'</span>':'')+
        (hasStruct?'<button class="btn sm" data-struct="'+di+'">组次设置</button>':'')+'</div></div>'+
        '<div class="day-body"><div class="ex-row head"><div>动作 / 升降阶</div><div>组数 × 次数</div><div>强度 / 重量</div><div>间歇</div><div>要点</div></div>'+
        rowHtml+
        '</div></div>';
    }).join('');
    /* ★ 每周功率（奥举）次数统计：低于 2 次红色提示 */
    const weekOlyCount = g.days.filter(function(d){ return d.rows.some(function(r){ return r.liftId && isOlyKey(r.liftId); }); }).length;
    const olyWarn = weekOlyCount < 2 ? ' <span style="color:#c9383d;font-weight:500">· 本周功率动作仅 '+weekOlyCount+' 次（建议 ≥2，可减少体能课或增加训练日）</span>' : '';
    return '<div><h4 style="font-size:13px;margin:16px 0 9px;color:'+ph.color+'">第 '+esc(g.week)+' 周 · '+ph.name+'（阶段内第 '+esc(g.days[0].weekInPhase)+' 周 · 功率动作 '+weekOlyCount+' 次）'+olyWarn+'</h4>'+body+'</div>';
  }).join('');
  /* banner 缓存（仅在心率参数 / 奥举可用性 / 运动员能力画像变化时重新拼接） */
  const hiB=clusterHRInfo(hrStu);
  const missOly=missingOlyCore();
  const prof=olyProfile(hrStu);
  var _bk=hiB.target+'|'+hiB.basis+'|'+hiB.pctMax+'|'+hiB.pctHRR+'|'+hiB.zone+'|'+missOly.join(',')+'|'+(hrStu&&hrStu.id||'')+'|'+prof.focus+'|'+OLY_CORE.map(function(k){return prof.ratios[k].toFixed(3);}).join(',')+'|'+OLY_CORE.map(function(k){return Math.round(prof.weights[k]*100);}).join(',');
  if(!renderPlan._banner || renderPlan._banner.key!==_bk){
    const olyMissNote = missOly.length
      ? '<br><span style="color:#c9383d"><b>⚠ 有 '+missOly.length+' 个必练奥举没在动作库里勾选：'+
        missOly.map(function(k){ return OLY_CORE_LABEL[k]; }).join(' / ')+
        '——请到「动作库与器械」勾上（需要杠铃 / 奥举台），否则该动作不会排进计划。</b></span>'
      : '';
    const ratioText = OLY_CORE.map(function(k){ return OLY_CORE_LABEL[k]+' '+prof.ratios[k].toFixed(2); }).join(' / ');
    const weightText = OLY_CORE.map(function(k){ return OLY_CORE_LABEL[k]+' '+Math.round(prof.weights[k]*100)+'%'; }).join(' / ');
    renderPlan._banner={key:_bk,html:'<div class="rule-banner"><b>板块顺序：</b>速度 / 增强式 → <b>功率（奥举）</b> → 绝对力量 → 对比组（PAP）→ 辅助力量 → 专项体能 → 核心。'+
      '<br><b>★ 三大必练奥举：高翻 / 颈后急推 / 杠铃分腿挺举</b>——<b>整个周期必须都覆盖到</b>，<b>每周至少 2~3 次功率类（奥举）动作</b>，'+
      '每个都带「<b>群聚 1×15</b> / <b>传统 3×3</b> / <b>传统 3×5</b>」按钮当次课自选，选定后后续同主项默认沿用（向前传播）。'+
      '<b>奥举只做主项、不排辅助</b>。<b style="color:#c9383d">★ 三档重量强度绝不相同，各自独立渐进（开把−5%，每次+2.5%，RPE 调节只影响本档）：</b>'+
      '<b>群聚 1×15 = 高强度单次爆发 @ 上限 85%</b>（开把 80%，15 个单次、每个歇 15–30 s 充分恢复，掉速 >10% 即停）· '+
      '<b>传统 3×5 = 中强度 @ 上限 82.5%</b>（开把 77.5%）· <b>传统 3×3 = 最高强度 @ 上限 92.5%</b>（开把 87.5%，组间 5–6 min）。'+
      '储备期默认群聚 1×15，功率/转化期默认传统 3×3，减载周 3×3 @70%。'+
      '<br><b>按运动员能力调配</b>（'+prof.reason+'）：当前比率 '+ratioText+'（相对基础力量位：高翻/深蹲、颈后急推/卧推、挺举/推举；<b>低=弱项</b>）→ 排入权重 '+weightText+'。弱项多排、强项少占课次但仍覆盖；教练可在学生档案「功率动作侧重」里指定或改自动。'+olyMissNote+
      '<br><b>群聚组心率按运动员本人调（不再固定 120–130 bpm）：</b>当前 <b>≤'+hiB.target+' bpm</b>（'+hiB.basis+'，约 '+hiB.pctMax+'% HRmax / '+hiB.pctHRR+'% HRR；'+hiB.zone+'）。'+
      '在「心率校准」里输入训练中实测峰值心率即可重算：峰值 170 → 约 151、185 → 约 165、200 → 约 178 bpm。依据 Buskard 2017、Polar Work-Rest Guide、Latella 2019 等 8 篇文献。'+
      '<br><b>★ 渐进超负荷（Progressive Overload）——让运动员"看到提升"：</b>每个主项在该组次普列平推荐值基础上<b>开把减 5%</b>，之后<b>每次训练 +2.5%</b>（线性递增）。'+
      '运动员输入 RPE 后自动调节下一次递增幅度：<b>RPE ≤ 7 → 继续 +2.5%；RPE = 8 → 维持；RPE ≥ 9 → 退 2.5%</b>，并从该日起向前刷新后续所有主项重量。'+
      '达到该组次上限后提示升级组次结构（如 5×5→4×5）。依据 Rippetoe & Kilgore 2005、Zourdos 2016、Helms 2018、Suchomel 2018。'+
      '<br><b>主项以最大力量为主（3×3 与 5×5 之间）：</b>5×5 → 77.5%、4×5 → 80%、4×4 → 82.5%、4×3 → 85%、3×3 → 87.5%、3×2 → 90%；'+
      '容量日每 3 周补一次 5×10 / 3×10（约 70%）。<b>主项组间 5 分钟起（≥87.5% 用 5–6 分钟），辅助 2–3 分钟。</b>'+
      '<br><b>RPE 调整向前传播：</b>运动员对某次训练输入 RPE + 心率 + 实际重量后，从该日起该计划内<b>后续所有主项重量自动重算</b>——同族动作（深蹲→前蹲、高翻→挺举）跟着调，其余动作按整体进步系数微调（±5%）。'+
      '<br><b>动作节奏（参照高水平运动队周期表）：</b>储备期 301（离心 3s · 向心 1s 控制）→ 功率/速度期 30X（离心 3s · 向心爆发）→ 转化期 20X（离心 2s · 专项化）；转化后半段全蹲 → 1/4 蹲。'+
      '<br><b>专项体能日独立成课</b>（高低负荷日分离）：<b>赛前 10 天停大力量（Tapering）</b>——若设了比赛日期，赛前 10 天内只做速度激活 + 核心，不再安排力量主项。</div>'};
  }
  $('#planPreview').innerHTML=renderPlan._banner.html+html;
  /* 事件委托：只在首次绑定一次，之后 renderPlan 不再逐个绑事件 */
  if(!renderPlan._delegated){
    renderPlan._delegated=true;
    $('#planPreview').addEventListener('click',function(ev){
      var t=ev.target;
      if(!t||!t.closest) return;
      var sb=t.closest('[data-struct]');
      if(sb){ openStructModal(parseInt(sb.dataset.struct,10)); return; }
      var ob=t.closest('[data-set]');
      if(ob){ ev.stopPropagation(); setOlyPreset(parseInt(ob.dataset.day,10), parseInt(ob.dataset.row,10), ob.dataset.set); }
    });
  }
}
/* 奥举主项：单次训练课由运动员自己选 —— 群聚 1×15 / 传统 3×3 / 传统 3×5
   切换后写入该学生的偏好，并从当前日起向前传播到后续所有同主项训练日 */
function setOlyPreset(di,ri,key){
  const p=currentPlan(); if(!p||!p.days[di]) return;
  const row=p.days[di].rows[ri]; if(!row||!row.olySwitch) return;
  const s=getStudent(p.studentId);
  const liftId=row.liftId;
  const alreadyPref = !!(s && getOlyPref(s,liftId)===key);
  const alreadyStruct = !!(row.struct && olyPresetKey(row.struct)===key);
  /* 该日已是此形态、且偏好已写入学生档案 → 后续训练日生成时本就会沿用，无需重复处理 */
  if(alreadyPref && alreadyStruct) return;
  const y=window.scrollY||document.documentElement.scrollTop||0;
  /* ① 写入偏好（向前传播） */
  if(s) setOlyPref(s, liftId, key);
  /* ② 当前日立即切换 */
  applyOlyStructToRow(row, key, s, true);
  /* ③ 从当前日起，后续所有同主项的奥举行也同步刷新 */
  for(let i=di+1; i<p.days.length; i++){
    p.days[i].rows.forEach(function(r){
      if(r.olySwitch && r.liftId===liftId) applyOlyStructToRow(r, key, s, true);
    });
  }
  /* ④ ★ 形态切换后按新形态重编渐进序号（每档从 1 起独立递增），再统一重算重量 */
  reindexProgSessions(p, liftId);
  saveStateNow(); renderPlan();
  if(window.scrollTo) window.scrollTo(0,y);
  toast(row.name+'：本次及后续改为'+olyPresetLabel(key)+'，强度 '+row.pct+'%（该形态独立渐进，已向前传播）','ok');
}
/* 把指定 preset 应用到某一奥举行（改 struct/dose/rest/note 并重算强度） */
function applyOlyStructToRow(row, key, s, skipRefresh){
  if(!row || !row.olySwitch) return;
  row.struct=olyPresetStruct(key);
  row.struct.oly=true;
  row.dose=doseText(row.struct);
  row.rest = row.struct.type==='cluster' ? clusterRestText(s) : '组间 5–6 min（充分恢复）';
  let n=String(row.note||'')
    .replace(/；?群聚组：共 15 个单次[^；]*/g,'')
    .replace(/；?心率[^；]*bpm[^；]*/g,'')
    .replace(/；?群聚组 \d+×\([^)]*\)[^；]*/g,'')
    .replace(/；?传统组：3 组 × \d 次[^；]*/g,'')
    .replace(/；?每组先做 \d+ 次，再尽可能多做至 \+\d+ 次/g,'')
    .replace(/；?≥87\.5% 改为 3×3 直落组，不再追额外次数/g,'')
    .replace(/；?今天二选一：[^；]*/g,'；今天二选一：群聚 1×15 或传统 3×3 / 3×5（在动作名下方点选）');
  if(row.struct.type==='cluster') n += '；群聚组：共 15 个单次，每个之间歇 15–30 s；'+clusterHRPhrase(s)+'，掉速/掉高度即停';
  else n += '；传统组：3 组 × '+row.struct.reps+' 次，组间 5–6 min，每组最后 1 次仍要快、不硬拉';
  row.note=n;
  row.progKey = progKeyFor(row.liftId, row.struct, true);
  /* 批量切换时跳过重算：须先由 reindexProgSessions 重编渐进序号，
     否则会用「该主项旧形态的第 N 次」去算新形态，导致重量跳档。
     单独调用（如自检探针）默认仍会重算，保证独立使用场景安全。 */
  if(!skipRefresh) refreshMainLoad(row);
}
/* ★ 形态切换后按「形态」重编渐进序号并统一重算：
   每个形态（群聚/3×3/3×5）在计划里各自从 1 开始，保证三档重量独立、各自能线性递增。 */
function reindexProgSessions(p, liftId){
  const cnt={};
  for(let i=0; i<p.days.length; i++){
    p.days[i].rows.forEach(function(r){
      if(!r.liftId) return;
      if(liftId && r.liftId!==liftId) return;
      const pk = progKeyFor(r.liftId, r.struct, isOlyKey(r.liftId));
      r.progKey = pk;
      if(r.progSession!=null){
        cnt[pk] = (cnt[pk]||0)+1;
        r.progSession = cnt[pk];
      }
      refreshMainLoad(r);
    });
  }
}

/* ---- 单次训练主项组次设置 ---- */
let structDayIndex = null;
function openStructModal(di){
  const p=currentPlan(); if(!p||!p.days[di]) return;
  const day=p.days[di];
  structDayIndex=di;
  $('#structTitle').textContent='调整组次 — '+day.dateStr+'（'+day.weekday+'）';
  const mains=day.rows.filter(function(r){ return r.liftId; });
  $('#structBody').innerHTML=mains.map(function(r){
    const st=r.struct||{type:'traditional',sets:4,reps:5,plus:0,segments:1,intraRest:0};
    const oly=isOlyKey(r.liftId);
    if(oly){
      /* 奥举：单次训练课三选一，其余列只读展示 */
      const key=olyPresetKey(st);
      const pv=olyCols(key);
      return '<tr data-lift="'+esc(r.liftId)+'" data-oly="1"><td><b>'+esc(r.name)+'</b><div class="hint">'+esc(r.intensity)+' · 奥举：单次课自己选</div></td>'+
        '<td><select class="st-oly"><option value="cluster15"'+(key==='cluster15'?' selected':'')+'>群聚 1×15</option>'+
        '<option value="trad3"'+(key==='trad3'?' selected':'')+'>传统 3×3</option>'+
        '<option value="trad5"'+(key==='trad5'?' selected':'')+'>传统 3×5</option></select></td>'+
        '<td class="st-oly-sets">'+pv.sets+'</td><td class="st-oly-reps">'+pv.reps+'</td><td class="hint">—</td>'+
        '<td class="st-oly-seg">'+pv.seg+'</td><td class="st-oly-rest">'+pv.rest+'</td>'+
        '<td class="st-total"><b>'+pv.total+'</b></td></tr>';
    }
    return '<tr data-lift="'+esc(r.liftId)+'" data-oly="0"><td><b>'+esc(r.name)+'</b><div class="hint">'+esc(r.intensity)+' · 普列平上限 <b class="st-pl">'+prilepinInfo(st,false).max+'%</b></div></td>'+
      '<td><select class="st-type"><option value="traditional"'+(st.type==='traditional'?' selected':'')+'>传统组</option><option value="cluster"'+(st.type==='cluster'?' selected':'')+'>群聚组</option></select></td>'+
      '<td><input type="number" class="st-sets" min="1" max="12" value="'+esc(st.sets)+'"></td>'+
      '<td><input type="number" class="st-reps" min="1" max="30" value="'+esc(st.reps)+'"></td>'+
      '<td><input type="number" class="st-plus" min="0" max="15" value="'+esc((st.plus||0))+'"></td>'+
      '<td><input type="number" class="st-seg" min="1" max="8" value="'+esc((st.segments||1))+'"></td>'+
      '<td><input type="number" class="st-rest" min="0" max="120" step="5" value="'+esc((st.intraRest||0))+'"></td>'+
      '<td class="st-total"><b>'+structReps(st)+'</b></td></tr>';
  }).join('');
  $$('#structBody tr').forEach(function(tr){
    const oly = tr.dataset.oly==='1';
    if(oly){
      const sel=tr.querySelector('.st-oly');
      const syncOly=function(){
        const pv=olyCols(sel.value);
        tr.querySelector('.st-oly-sets').textContent=pv.sets;
        tr.querySelector('.st-oly-reps').textContent=pv.reps;
        tr.querySelector('.st-oly-seg').textContent=pv.seg;
        tr.querySelector('.st-oly-rest').textContent=pv.rest;
        tr.querySelector('.st-total').innerHTML='<b>'+pv.total+'</b>';
      };
      sel.addEventListener('change',syncOly); syncOly();
      return;
    }
    const sync=function(){
      const type=tr.querySelector('.st-type').value;
      const cluster=type==='cluster';
      tr.querySelector('.st-seg').disabled=!cluster;
      tr.querySelector('.st-rest').disabled=!cluster;
      tr.querySelector('.st-plus').disabled=cluster;
      const st={ type:type, sets:num(tr.querySelector('.st-sets').value)||1, reps:num(tr.querySelector('.st-reps').value)||1,
                 plus:cluster?0:(num(tr.querySelector('.st-plus').value)||0),
                 segments:cluster?(num(tr.querySelector('.st-seg').value)||1):1, intraRest:cluster?(num(tr.querySelector('.st-rest').value)||0):0 };
      tr.querySelector('.st-total').innerHTML='<b>'+structReps(st)+'</b>';
      const plEl=tr.querySelector('.st-pl');
      if(plEl) plEl.textContent=prilepinInfo(st,false).max+'%';
    };
    tr.querySelectorAll('select,input').forEach(function(el){ el.addEventListener('input',sync); el.addEventListener('change',sync); });
    sync();
  });
  $('#structMask').classList.add('on');
}
function saveStruct(){
  const p=currentPlan(); if(!p||structDayIndex===null) return;
  const day=p.days[structDayIndex];
  const s=getStudent(p.studentId);
  $$('#structBody tr').forEach(function(tr){
    const liftId=tr.dataset.lift;
    const oly = tr.dataset.oly==='1';
    let st, presetKey=null;
    if(oly){
      presetKey=tr.querySelector('.st-oly').value;
      st=olyPresetStruct(presetKey);
    }else{
      const type=tr.querySelector('.st-type').value;
      const cluster=type==='cluster';
      st={ type:type, sets:num(tr.querySelector('.st-sets').value)||1, reps:num(tr.querySelector('.st-reps').value)||1,
           plus:cluster?0:(num(tr.querySelector('.st-plus').value)||0),
           segments:cluster?(num(tr.querySelector('.st-seg').value)||1):1, intraRest:cluster?(num(tr.querySelector('.st-rest').value)||0):0 };
    }
    const row=day.rows.find(function(r){ return r.liftId===liftId; });
    if(row){
      row.struct=st; row.dose=doseText(st);
      if(oly){
        /* 弹窗里改了奥举形态 → 写入偏好并向前传播 */
        if(s && presetKey) setOlyPref(s, liftId, presetKey);
        row.rest = st.type==='cluster' ? clusterRestText(s) : '组间 5–6 min（充分恢复）';
        /* 从次日起同步后续同主项 */
        for(let i=structDayIndex+1; i<p.days.length; i++){
          p.days[i].rows.forEach(function(r2){
            if(r2.olySwitch && r2.liftId===liftId) applyOlyStructToRow(r2, presetKey, s, true);
          });
        }
        /* ★ 形态变了 → 按形态重编渐进序号（每档从 1 起独立递增），统一重算 */
        reindexProgSessions(p, liftId);
      } else {
        refreshMainLoad(row);   /* 普通主项：组次改了 → 强度按普列平重算 */
      }
    }
  });
  saveStateNow(); renderPlan(); $('#structMask').classList.remove('on'); structDayIndex=null;
  toast('已按新组次重算强度与重量（奥举形态已向前传播）','ok');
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
function fillRpeDays(){
  const sel=$('#rpeDay'); if(!sel) return;
  const p=currentPlan();
  if(!p || !p.days.length){ sel.innerHTML='<option value="">尚未生成计划</option>'; return; }
  const sid=$('#rpeStudent')?$('#rpeStudent').value:'';
  const studentDays = p.studentId===sid ? p.days : [];
  sel.innerHTML = studentDays.map(function(d,i){
    const mains = d.rows.filter(function(r){ return r.liftId; });
    if(!mains.length) return '';
    return '<option value="'+i+'">第'+esc(d.week)+'周 '+esc(d.dateStr)+'（'+esc(d.weekday)+'）· '+esc(d.title)+' — '+esc(mains.map(function(r){ return r.name; }).join(' / '))+'</option>';
  }).filter(Boolean).join('');
  if(!sel.value && sel.options && sel.options.length) sel.selectedIndex=0;
}
function buildRpeButtons(){
  $('#targetRpeBtns').innerHTML=[6,7,8,9,10].map(function(v){ return '<button class="rpe-btn'+(state.rpe.target===v?' on':'')+'" data-t="'+v+'"><b>'+v+'</b><small>RIR '+(10-v)+'</small></button>'; }).join('');
  $('#actualRpeBtns').innerHTML=[6,7,8,9,10].map(function(v){ return '<button class="rpe-btn'+(state.rpe.actual===v?' on':'')+'" data-a="'+v+'"><b>'+v+'</b><small>RIR '+(10-v)+'</small></button>'; }).join('');
  $('#feelBtns').innerHTML=['轻松','适中','吃力','非常吃力'].map(function(v){ return '<button class="feel-btn'+(state.rpe.feel===v?' on':'')+'" data-f="'+v+'">'+v+'</button>'; }).join('');
  $$('#targetRpeBtns button').forEach(function(b){ b.addEventListener('click',function(){ state.rpe.target=parseInt(b.dataset.t,10); buildRpeButtons(); }); });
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
    return '<tr><td>'+esc(h.time)+'</td><td>'+esc(h.studentName)+'</td><td>'+esc(MAIN_LABEL[h.lift]||h.lift)+'</td><td class="small">'+esc(h.struct||'—')+'</td><td>'+esc(h.planned)+' kg</td>'+
      '<td>'+esc(h.extra==null?'—':h.extra)+'</td><td>'+esc(h.target)+'</td><td>'+esc(h.actual)+'</td><td>'+esc(h.feel)+'</td>'+
      '<td>'+(h.peakHR?esc(h.peakHR)+(h.hrr?' <span class="small muted">('+esc(h.hrr)+'%)</span>':''):'—')+'</td>'+
      '<td class="small">'+esc(h.action||'—')+'</td>'+
      '<td><b>'+esc(h.next)+' kg</b></td><td><span class="delta '+cls+'">'+sign+esc(h.pct)+'%</span></td></tr>';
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
function syncExtraTarget(){
  const b=AUTO_REG_BLOCKS[parseInt($('#rpeBlock').value,10)||0];
  $('#rpeExtraTarget').value='目标 +'+b.extra+' 次';
  $('#rpeLiftHint').textContent=MAIN_LABEL[$('#rpeLift').value]+' · '+b.id+' '+b.name+' · 每组 '+b.minReps+'+（至多 '+b.extra+'）';
}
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
function renderRegTable(){
  const host=$('#regTable');
  if(!host) return;
  const s=getStudent($('#rpeStudent') ? $('#rpeStudent').value : '');
  const lift=$('#rpeLift') ? $('#rpeLift').value : 'back_squat';
  const rs=s&&s.regState?s.regState[lift]:null;
  const blockIdx=rs?(rs.block||0):0;
  const stepIdx=rs?(rs.step||0):0;
  const head='<thead><tr><th>阶梯</th>'+[1,2,3,4,5,6].map(function(n){ return '<th>第'+n+'次</th>'; }).join('')+'<th>组次</th><th>六次后 1RM</th></tr></thead>';
  const body=AUTO_REG_BLOCKS.map(function(b,i){
    const cells=b.pcts.map(function(p,j){
      const on=(i===blockIdx&&j===stepIdx)?' class="on"':'';
      return '<td'+on+'>'+p+'%</td>';
    }).join('');
    return '<tr class="'+(i===blockIdx?'cur':'')+'"><td><b>'+b.id+'</b><div class="hint">'+b.name+'</div></td>'+cells+
      '<td class="small">'+b.sets+'×'+b.minReps+'+'+b.extra+'</td><td class="small">+'+b.grow+'%</td></tr>';
  }).join('');
  host.innerHTML='<table class="ladder">'+head+'<tbody>'+body+'</tbody></table>'+
    '<div class="hint" style="margin-top:10px;line-height:1.85">'+
      (s?('当前：<b>'+esc(s.name)+'</b> · '+MAIN_LABEL[lift]+' · '+AUTO_REG_BLOCKS[blockIdx].id+' 第 '+(stepIdx+1)+'/6 档'+
        (liftEst(s,lift)?(' · 参考 1RM '+liftEst(s,lift)+' kg'):'')+' · 当前档位重量 '+(liftEst(s,lift)?round25(liftEst(s,lift)*AUTO_REG_BLOCKS[blockIdx].pcts[stepIdx]/100)+' kg':'—')):'选择学生后显示当前档位')+
      '<br>读表方式：每格是该次训练主项应使用的 %1RM；每组先完成前面的固定次数，再尽可能多做“+”后面的次数。达到目标 → 下次进一档；差 1 次 → 保持；差 3 次以上或心率提示疲劳 → 退一档。六次走完按最后一列重估 1RM（即表中的“此时新重量”）。'+
    '</div>';
}
function calcRPE(){
  const st=getStudent($('#rpeStudent').value);
  if(!st){ toast('请先建立并选择学生','err'); return; }
  const lift=$('#rpeLift').value;
  const planned=num($('#rpePlanned').value);
  if(planned===null||planned<=0){ toast('请填写本次计划重量','err'); return; }
  const target=state.rpe.target, actual=state.rpe.actual, feel=state.rpe.feel;
  const feelAdj=FEEL_ADJUST[feel]||0;
  const struct=rpeStructValue();
  const blockIdx=parseInt($('#rpeBlock').value,10)||0;
  const block=AUTO_REG_BLOCKS[blockIdx];
  const rs=getReg(st,lift);
  const step=clamp((rs.block===blockIdx?(rs.step||0):0),0,5);
  const est=rs.est1RM||lift1RM(st,lift);
  const reasons=[];

  /* 心率修正 */
  let hrCorr=0, hrr=null, hrmax=null, expected=null, recDrop=null;
  const peakHR=num($('#rpePeakHR').value), recHR=num($('#rpeRecHR').value);
  if(peakHR && peakHR>60){
    const age=num(st.age)||20, rest=num(st.hr)||60;
    hrmax=Math.round(208-0.7*age);
    if(peakHR>hrmax) hrmax=peakHR;
    hrr=clamp((peakHR-rest)/(hrmax-rest)*100,0,110);
    expected=expectedHRR(actual);
    const dev=hrr-expected;
    if(dev>=10) hrCorr+=1;
    else if(dev>=5) hrCorr+=0.5;
    else if(dev<=-10) hrCorr-=1;
    else if(dev<=-5) hrCorr-=0.5;
    reasons.push('峰值心率 '+peakHR+' bpm ≈ '+Math.round(hrr)+'% HRR（RPE '+actual+' 参考 '+expected+'%），'+
      (dev>=5?'生理负荷高于主观感受 → 不升档':dev<=-5?'生理负荷低于主观感受 → 允许升档':'与主观感受匹配'));
    if(recHR && recHR>40){
      recDrop=peakHR-recHR;
      if(recDrop<12){ hrCorr+=0.5; reasons.push('1 分钟恢复仅 '+recDrop+' bpm，恢复偏慢 → 额外保守'); }
      else if(recDrop>=30){ hrCorr-=0.5; reasons.push('1 分钟恢复 '+recDrop+' bpm，恢复良好 → 允许更积极'); }
    }
    hrCorr=clamp(hrCorr,-1,1);
  } else {
    reasons.push('未录入心率，按完成次数 + RPE + 体感判断档位');
  }

  /* 完成次数 → 档位动作 */
  const extra=num($('#rpeExtra').value);
  const targetExtra=block.extra;
  let resp=0;
  if(extra!==null){
    if(extra>=targetExtra) resp=1;
    else if(extra>=targetExtra-1) resp=0;
    else if(extra>=targetExtra-3) resp=-1;
    else resp=-2;
    reasons.push('本次 '+block.minReps+'+'+extra+'（目标 +'+targetExtra+'）→ '+(extra>=targetExtra?'达标，下次升一档':extra>=targetExtra-1?'基本达标，保持档位':extra>=targetExtra-3?'少 '+(targetExtra-extra)+' 次，退一档':'明显不足，退两档'));
    const diffRPE=actual-target+feelAdj;
    if(diffRPE>=1.5){ resp-=1; reasons.push('实际 RPE 高于目标 '+(Math.round(diffRPE*10)/10)+' 级，再降一档'); }
    else if(diffRPE<=-1.5){ resp+=1; reasons.push('实际 RPE 低于目标 '+Math.abs(Math.round(diffRPE*10)/10)+' 级，再升一档'); }
  } else {
    const diff=actual-target+feelAdj;
    resp = diff<=-1.5?1:(diff<0.5?0:(diff<1.5?-1:-2));
    reasons.push('未填额外次数，按 RPE 偏差 '+(Math.round(diff*10)/10)+' 级判断档位');
  }
  if(hrCorr>=1) resp=Math.min(resp,0);
  else if(hrCorr<=-1 && resp>=0) resp=Math.min(1,resp+1);
  if(feel==='非常吃力' && actual>=9) resp=Math.min(resp,-1);
  resp=clamp(resp,-2,1);

  /* 计算下一次档位与重量 */
  let nextStep=step+resp, nextBlock=blockIdx, estNew=est, blockDone=false;
  if(nextStep>5){
    if(step===5){
      estNew = est ? round25(est*(1+block.grow/100)) : null;
      nextStep=0; blockDone=true;
      reasons.push('已完成 '+block.id+' 六次阶梯 → 按表重估 1RM'+(estNew?('：'+est+' → '+estNew+' kg'):'')+'，下一轮从 62.5% 重新开始');
    } else nextStep=5;
  }
  if(nextStep<0) nextStep=0;
  const nextPct=AUTO_REG_BLOCKS[nextBlock].pcts[nextStep];
  const ladderWeight = est ? round25(est*block.pcts[step]/100) : null;
  let next;
  if(est) next = round25((estNew||est)*nextPct/100);
  else next = round25(planned*(1+(nextPct-block.pcts[step])/100));
  if(!next || next<=0) next=planned;
  if(ladderWeight && Math.abs(planned-ladderWeight)/ladderWeight>0.06){
    reasons.push('注：本次输入重量 '+planned+' kg 与阶梯第 '+(step+1)+' 档参考值 '+ladderWeight+' kg 差异较大，建议下次以阶梯重量 '+next+' kg 为准');
  }
  const pctDelta=planned?Math.round((next/planned-1)*1000)/10:0;
  const action = blockDone?'完成阶梯 · 重估 1RM':(resp>0?'升一档':resp===0?'保持档位':resp===-1?'退一档':'退两档');
  const danger=(actual>=9.5 && feel==='非常吃力') || (hrr!==null && hrr>=97 && recDrop!==null && recDrop<10) || resp===-2;

  const cls=pctDelta>0?'up':(pctDelta<0?'down':'same');
  const sign=pctDelta>0?'+':'';
  $('#rpeResult').innerHTML='<div class="result-card"><div class="flex spread"><div><div class="hint">下次训练建议 · '+esc(MAIN_LABEL[lift])+' · '+block.id+' 第 '+(nextStep+1)+'/6 档</div>'+
    '<div class="big">'+next+' <span style="font-size:14px;font-weight:600">kg</span></div>'+
    '<div class="hint">'+nextPct+'% · 原 '+planned+' kg → <span class="delta '+cls+'">'+sign+pctDelta+'%</span></div></div>'+
    '<div style="text-align:right"><div class="tag purple" style="font-size:12px">'+esc(action)+'</div><div style="font-size:30px;opacity:.22;margin-top:4px">'+(resp>0?'↗':resp<0?'↘':'→')+'</div></div></div>'+
    '<div class="grid g3" style="margin-top:14px">'+
      '<div class="analysis-box" style="padding:10px 12px"><div class="hint">本次组次</div><div style="font-weight:600;font-size:13px">'+esc(doseText(struct))+'</div><div class="hint">总次数上限 '+structReps(struct)+'</div></div>'+
      '<div class="analysis-box" style="padding:10px 12px"><div class="hint">心率修正</div><div style="font-weight:600;font-size:13px">'+(hrr!==null?Math.round(hrr)+'% HRR':'未录入')+'</div><div class="hint">'+(hrr!==null?('最大心率约 '+hrmax+' bpm · 修正 '+(hrCorr>0?'+':'')+hrCorr):'填写峰值心率可参与判断')+'</div></div>'+
      '<div class="analysis-box" style="padding:10px 12px"><div class="hint">阶梯进度</div><div style="font-weight:600;font-size:13px">'+block.id+' '+(step+1)+'/6 → '+(nextStep+1)+'/6</div><div class="hint">'+(est?('参考 1RM '+estNew+' kg'+(ladderWeight?(' · 本档 '+ladderWeight+' kg'):'')):'缺 1RM，按百分比推算')+'</div></div>'+
    '</div>'+
    '<div class="hint" style="margin-top:12px;line-height:1.9">'+reasons.map(function(r){ return '· '+esc(r); }).join('<br>')+'</div>'+
    (danger?'<div style="margin-top:12px;padding:9px 12px;background:#fdecec;border-radius:9px;color:#c9383d;font-size:12px"><b>⚠ 疲劳预警：</b>RPE/心率提示负荷过高或恢复不足，下一次建议退档并降低容量，必要时改为技术课或减量周。</div>':'')+
    '<div class="hint" style="margin-top:12px">✓ 已写入该学生的「自动调节阶梯」状态，并从关联训练日起向前刷新后续所有主项重量，让计划跟着运动员真实进步走。</div></div>';

  rs.block=blockIdx; rs.step=nextStep; rs.est1RM=estNew; rs.lastWeight=next;
  rs.updated=new Date().toLocaleString('zh-CN');
  /* 同步更新学生档案里的基础力量值，使衍生动作（前蹲、OHP 等）也能反映进步 */
  syncStudentBaseLift(st, lift, estNew);

  /* ★ 渐进超负荷：把本次 RPE 综合判断（RPE+心率+完成次数）写入渐进状态，
     使"下一次同主项训练"的递增幅度跟着 RPE 走：
     RPE≤7 → +2.5%；RPE=8 → 维持；RPE≥9 → 退 2.5% */
  const progDelta = resp>0 ? PROG_STEP : (resp===0 ? 0 : -PROG_STEP);
  let progSessionIdx = null, progRowStruct = null;
  const p0 = currentPlan();
  if(p0 && p0.studentId===st.id){
    const daySelect = $('#rpeDay');
    const di0 = daySelect ? parseInt(daySelect.value,10) : NaN;
    if(!isNaN(di0) && p0.days[di0]){
      const r0 = p0.days[di0].rows.find(function(r){ return r.liftId===lift; });
      if(r0){
        if(r0.progSession!=null) progSessionIdx = r0.progSession;
        if(r0.struct) progRowStruct = r0.struct;
      }
    }
  }
  if(progSessionIdx!=null){
    const rStruct = progRowStruct || struct;
    recordProgressionRPE(st, lift, progSessionIdx, actual, next, progDelta, rStruct, isOlyKey(lift));
    reasons.push('渐进超负荷：本次综合判断 → 下一次该形态训练递增 '+(progDelta>0?('+'+progDelta+'%'):(progDelta===0?'维持（0%）':(progDelta+'% 退档')))+'（开把减5%起，每次默认+2.5%，RPE 调节；奥举三档独立）');
  }

  state.rpeHistory.unshift({ time:new Date().toLocaleString('zh-CN'), studentId:st.id, studentName:st.name, lift:lift,
    planned:planned, extra:extra, target:target, actual:actual, feel:feel, next:next, pct:pctDelta, action:action,
    block:block.id, step:nextStep+1, struct:doseText(struct), peakHR:peakHR||null, hrr:hrr!==null?Math.round(hrr):null,
    hrCorr:hrCorr, reason:reasons.join('；') });
  if(state.rpeHistory.length>200) state.rpeHistory.length=200;
  /* ★ 向前传播：从关联训练日起，重算后续所有主项的强度与重量（含渐进轨迹） */
  const propCount = propagateRPEForward(st, lift);
  saveStateNow(); renderRpeHistory(); renderStudents(); renderRegTable(); fillRpeDays();
  toast('已保存：'+MAIN_LABEL[lift]+' '+next+' kg（'+action+'）'+(progSessionIdx!=null?('· 渐进 '+next+'%→下次 '+(progDelta>0?'+':progDelta===0?'维持':progDelta)+'%'):'')+(propCount>0?'，已向前刷新 '+propCount+' 个主项重量':''),'ok');
}

/* RPE → 学生基础力量值同步（让衍生动作也反映进步） */
const LIFT_TO_BASE = { back_squat:'squat', power_clean:'clean', deadlift:'deadlift', bench_press:'bench', push_press_behind_neck:'pushpress', split_jerk:'jerk' };
function syncStudentBaseLift(st, lift, estNew){
  if(!st || !estNew) return;
  const field = LIFT_TO_BASE[lift]; if(!field) return;
  const old = num(st[field]);
  if(!old || Math.abs(estNew-old)/old > 0.001){ st[field] = estNew; }
}

/* ★ RPE 向前传播：从「关联训练日」起，该学生当前计划里所有后续训练日的主项
   都按新的 est1RM / 阶梯档位重算强度与重量——让计划跟着运动员真实进步走 */
function propagateRPEForward(st, lift){
  const p=currentPlan(); if(!p || !p.days.length) return 0;
  if(p.studentId!==st.id) return 0;
  const sel=$('#rpeDay');
  let startIdx = sel ? parseInt(sel.value,10) : NaN;
  if(isNaN(startIdx) || startIdx<0 || startIdx>=p.days.length) startIdx=0;
  let count=0;
  /* 按主项关联度分两档：同动作/同族优先，其余按整体进步系数同步 */
  const newEst = liftEst(st, lift);
  const oldBase = num(st['__old_'+LIFT_TO_BASE[lift]]) || (st[LIFT_TO_BASE[lift]] ? num(st[LIFT_TO_BASE[lift]]) : null);
  const progressRatio = (newEst && oldBase && oldBase>0) ? (newEst/oldBase) : 1;
  for(let i=startIdx; i<p.days.length; i++){
    p.days[i].rows.forEach(function(r){
      if(!r.liftId) return;
      const est = liftEst(st, r.liftId);
      if(!est) return;
      r.est1RM = est;
      /* 同动作或同族（如深蹲→前蹲、高翻→挺举/急推）直接用新 est1RM；
         其余动作按整体进步系数微调（上限 ±5%，体现「全身协调进步」） */
      if(r.liftId===lift || isLiftRelated(r.liftId, lift)){
        /* 直接用新值，refreshMainLoad 里会重算 */
      } else if(Math.abs(progressRatio-1) > 0.001){
        /* 其他主项按进步比例微调（保守） */
        const adj = Math.max(0.95, Math.min(1.05, progressRatio));
        r.est1RM = Math.round(est*adj);
      }
      refreshMainLoad(r);
      count++;
    });
  }
  if(count>0) renderPlan();
  return count;
}
/* 判断两个主项是否同族（调一个另一个也该跟着变） */
const LIFT_FAMILIES = [
  ['back_squat','front_squat'],           /* 蹲类 */
  ['power_clean','split_jerk','push_press_behind_neck','hang_power_clean','snatch'],  /* 奥举族 */
  ['bench_press','ohp'],                  /* 上肢推类 */
  ['deadlift','rdl']                      /* 拉类 */
];
function isLiftRelated(a, b){
  if(a===b) return true;
  for(let i=0;i<LIFT_FAMILIES.length;i++){
    const f=LIFT_FAMILIES[i];
    if(f.indexOf(a)>=0 && f.indexOf(b)>=0) return true;
  }
  return false;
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
  state.available=EXERCISES.filter(function(e){ return e.equip.every(function(x){ return eq.has(x); }); }).map(function(e){ return e.id; });
  saveState(); renderLibrary(); renderOverview();
  toast('已按器械条件选出 '+state.available.length+' 个动作','ok');
}
function renderLibrary(){
  if(!$('#libCats')) return;
  const cats=['全部'].concat(Array.from(new Set(EXERCISES.map(function(e){ return e.cat; }))));
  $('#libCats').innerHTML=cats.map(function(c){ return '<button class="btn sm '+(state.libCat===c?'primary':'')+'" data-c="'+esc(c)+'">'+esc(c)+'</button>'; }).join('');
  $$('#libCats button').forEach(function(b){ b.addEventListener('click',function(){ state.libCat=b.dataset.c; renderLibrary(); }); });
  const kw=(state.libKeyword||'').trim().toLowerCase();
  const avail=new Set(state.available||[]);
  const list=EXERCISES.filter(function(e){
    const catOK=state.libCat==='全部'||e.cat===state.libCat;
    const kwOK=!kw||e.name.toLowerCase().indexOf(kw)>=0||e.tags.join(',').toLowerCase().indexOf(kw)>=0||e.cues.toLowerCase().indexOf(kw)>=0;
    const onlyOK=!state.libOnlyActive||avail.has(e.id);
    return catOK&&kwOK&&onlyOK;
  });
  $('#libCountHint').textContent='显示 '+list.length+' 个 · 已启用 '+state.available.length+' / '+EXERCISES.length;
  $('#libTable tbody').innerHTML=list.map(function(e){
    const on=avail.has(e.id);
    const must = OLY_CORE.indexOf(e.id)>=0;
    const down=e.down.map(function(id){ return '<span class="alt-tag down">'+esc(exName(id))+'</span>'; }).join('');
    const up=e.up.map(function(id){ return '<span class="alt-tag up">'+esc(exName(id))+'</span>'; }).join('');
    return '<tr class="'+(on?'':'off')+'"><td><label class="chk" style="gap:7px"><input type="checkbox" class="libchk" data-id="'+e.id+'"'+(on?' checked':'')+'><b>'+esc(e.name)+'</b></label>'+
      (must?'<span class="tag" style="background:#fff4e0;color:#b26a00;margin-left:5px">必练奥举</span>':'')+'</td>'+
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
        if(OLY_CORE.indexOf(id)>=0) toast(exName(id)+' 是必练奥举主项——取消后计划不会排它；若器械具备，生成计划时会自动补回','err');
      }
      saveState(); renderLibrary(); renderOverview(); renderStats();
    });
  });
  $('#navLibCount').textContent=EXERCISES.length;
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
if($('#selAllLib')) $('#selAllLib').addEventListener('click',function(){ state.available=EXERCISES.map(function(e){ return e.id; }); saveState(); renderLibrary(); renderOverview(); toast('已启用全部动作','ok'); });
if($('#selNoneLib')) $('#selNoneLib').addEventListener('click',function(){ if(!confirm('清空动作池后无法生成计划，确定？')) return; state.available=[]; saveState(); renderLibrary(); renderOverview(); });
if($('#applyEquip')) $('#applyEquip').addEventListener('click',applyEquipToAvailable);
if($('#equipAll')) $('#equipAll').addEventListener('click',function(){ state.equip=EQUIPMENTS.map(function(e){ return e.id; }); saveState(); renderEquip(); });
if($('#equipNone')) $('#equipNone').addEventListener('click',function(){ state.equip=['body','track']; saveState(); renderEquip(); });

/* ---------------- 体能课配置（已并入训练日） ---------------- */
function renderCondConfig(){
  const c=condConfig();
  if($("#condPerWeek")) $("#condPerWeek").value=String(c.perWeek);
  if($("#condVenue")) $("#condVenue").value=c.venue;
  if($("#condFocus")) $("#condFocus").value=c.focus;
  if($("#condMetcon")) $("#condMetcon").value=c.metcon;
  if($("#condDiscrete")) $("#condDiscrete").checked=!!c.discrete;
  const d=deloadConfig();
  if($("#deloadMode")) $("#deloadMode").value=d.mode;
  if($("#deloadDrop")) $("#deloadDrop").value=String(d.drop);
  const dh=$("#deloadHint");
  if(dh){
    const pw=state.phaseWeeks;
    const weeks=[];
    let no=0;
    PHASE_ORDER.forEach(function(k){
      const n=pw[k]||0;
      for(let w=1;w<=n;w++){
        no++;
        if(isDeloadWeek(k,w,n,no)) weeks.push(no);
      }
    });
    dh.innerHTML = '当前周期共 <b>'+(no)+'</b> 周，减载周：<b>'+(weeks.length?weeks.map(function(x){return '第'+x+'周';}).join('、'):'无')+'</b>'+
      '。减载周主项强度 −10%、组数降至 2 组、增强式减半，专项体能改有氧/技术，只保留核心收尾。';
  }
  const hint=$("#condHint");
  if(hint){
    const tpl=WEEK_TEMPLATES[state.sessionDays]||WEEK_TEMPLATES[4];
    const picked=pickCondDays(tpl,c.perWeek).sort(function(a,b){ return a-b; });
    const wd=picked.map(function(d){ return WEEKDAYS[d%7]; }).join('、');
    hint.innerHTML = c.perWeek
      ? '本期每周 <b>'+c.perWeek+'</b> 次体能课，落在 <b>'+(wd||'—')+'</b>'+(c.metcon==='none'?'，不加代谢课':(c.metcon==='each'?'，每次体能课后加 1 段代谢/循环':'，另加 1 次代谢课'))+(c.discrete?'（代谢课用离散训练）':'')+'；生成后直接写进对应训练日的板块四/五。'
      : '本期不排专项体能课；如需要请把「每周专项体能课」改为 1–3 次。';
  }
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
  $('#refList').innerHTML=REFERENCES.map(function(r,i){
    return '<div class="ref-item"><div class="t">'+(i+1)+'. '+esc(r.t)+'</div><div class="k">→ '+esc(r.k)+'</div></div>';
  }).join('')+'<div class="hint" style="margin-top:14px;line-height:1.9">说明：工作台把上述原则转成可执行规则——主项按 5+ 自动调节阶梯给负荷；训练日分<b>高强度日 / 爆发·体能日 / 容量日</b>三类，高低负荷日交替；顺序固定为速度/增强式 → 功率（奥举）→ 绝对力量 → 辅助 → 专项体能 → 核心，速度类永远在最前、爆发力在低疲劳状态下完成；每天总量 5–7 个动作，有田径场课的当天不排辅助力量、跑完只留核心；最大功率期起每两周插入法式对比组 / PAP 复合组；每阶段最后一周减载（−40% 量、−10% 强度）；辅助动作按弱点加权、避开与主项同模式，只从教练勾选的动作池里选，并标注升阶/降阶。计划为辅助决策工具，实际执行请结合临床评估与专项经验。</div>';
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
  const sheets=[];
  const s=getStudent(p.studentId)||{};
  /* 导出时也按该计划学生的心率参数刷新群聚组文案 */
  p.days.forEach(function(d){ syncClusterHR(d, s); });
  const hi=clusterHRInfo(s);
  const overviewRows=[
    [{__title:'篮球体能训练 · 周期化计划'}],
    ['学生',p.studentName,'专项',s.specialty||'篮球','位置',s.position||'—'],
    ['训练水平',p.level||studentLevel(s),'教练',state.coach.name||'—','机构',state.coach.org||'—'],
    ['生成时间',p.createdAt,'总周数',Object.values(p.config.phaseWeeks).reduce(function(a,b){return a+b;},0),'训练日数',p.days.length],
    ['每周体能课',p.config.sessionDays+' 次','每周专项时长',p.config.specHours+' 小时','起始日期',p.config.startDate],
    ['可用动作数',p.config.availableCount||state.available.length,'动作库总量',EXERCISES.length],
    [],
    ['阶段','周数','主项强度区间','目标 RPE','阶段说明']
  ];
  PHASE_ORDER.forEach(function(k){ const ph=PHASES[k]; overviewRows.push([ph.name,p.config.phaseWeeks[k],ph.intensity[0]+'–'+ph.intensity[1]+'%',ph.rpe,ph.desc]); });
  overviewRows.push([]);
  overviewRows.push(['主要弱点']);
  (p.analysis&&p.analysis.weak||[]).forEach(function(w){ overviewRows.push(['•',w.text]); });
  overviewRows.push(['现有优点']);
  (p.analysis&&p.analysis.strong||[]).forEach(function(t){ overviewRows.push(['•',t]); });
  overviewRows.push([]);
  overviewRows.push(['主项强度规则','以最大力量为主（3×3 与 5×5 之间），强度直接由组次按普列平表给出：5×5→77.5%、4×5→80%、4×4→82.5%、4×3→85%、3×3→87.5%、3×2→90%；容量日每 3 周补 5×10（70%）或 3×10（72.5%）。']);
  overviewRows.push(['组间间歇','主项传统组 5 分钟起，≥87.5% 用 5–6 分钟；辅助动作 2–3 分钟；奥举群聚组每个 15–30 s、按个体化心率上限起下一次；核心 45–60 秒。']);
  overviewRows.push(['群聚组心率调控（个体化）','不再用固定 120–130 bpm。按运动员自身心率推导：实测峰值心率 × '+hi.ratio.toFixed(2)+'（回落 20–25 bpm）或 %HRmax / %HRR；当前「'+(p.studentName||'该运动员')+'」恢复上限 = '+hi.target+' bpm（'+hi.basis+'，约 '+hi.pctMax+'% HRmax / '+hi.pctHRR+'% HRR；'+hi.zone+'）。HRmax='+hi.hrMax+(hi.estimated?'（220−年龄估算，建议实测）':'（实测）')+'，静息心率='+hi.rest+' bpm。']);
  overviewRows.push(['心率调控文献','Buskard 2017 JEPonline（心率决定间歇优于固定时间）；Piirainen/Polar Work-Rest Guide 2023（峰值心率推导个体恢复目标）；Latella 2019 Sports Med、Tufano 2017 JSCR、Jukic & Tufano 2019 J Hum Kinet、Davies 2021 Sports Med、Jukic 2021 Sports Med（群聚组 meta，15–45 s 组内间歇维持杠速/功率、掉速 ≤10%）；Hardee 2012 JSCR、Harris 1976 / Sahlin & Ren 1989（PCr 20–30 s 恢复约 50%）。']);
  overviewRows.push(['强度调整','RPE 反馈用于升降档与重估 1RM；每组次数变化后强度按普列平表重算，不会出现 90% 做 5 次这类处方。']);
  overviewRows.push(['专项训练计划',s.planText||'—']);
  overviewRows.push(['专项安排说明',p.config.specScheduleText||'—']);
  const cf=p.config.cond||{};
  if(cf.perWeek!=null){
    const wd=(cf.days||[]).map(function(d){ return WEEKDAYS[d%7]; }).join('、');
    const focusTxt = cf.focus==='auto' ? '按阶段自动' : ({aerobic:'有氧基础',speed:'磷酸原/最大速度',lactate:'糖酵解/乳酸耐受'}[cf.focus]||cf.focus);
    const metTxt2 = cf.metcon==='none' ? '不加' : (cf.metcon==='each' ? '每次体能课后' : '每周 1 次');
    const condLine = (cf.perWeek ? ('每周 '+cf.perWeek+' 次'+(wd?'（'+wd+'）':'')) : '本次未安排专项体能课')+
      ' · 场地 '+(COND_VENUE_LABEL[cf.venue]||'田径场')+' · 侧重 '+focusTxt+' · 代谢课 '+metTxt2+(cf.discrete?'（离散训练）':'');
    overviewRows.push(['专项体能课安排', condLine, '已直接写入对应训练日（板块四/五）']);
  }
  const dl=p.config.deload||{};
  if(dl.mode){
    const dlWeeks=[];
    p.days.forEach(function(d){ if(d.deload && dlWeeks.indexOf(d.week)<0) dlWeeks.push(d.week); });
    overviewRows.push(['减载安排', (dl.mode==='none'?'仅在专项转化期末减量':(dl.mode==='auto'?'每 4 周插入一次减载':'每阶段最后一周减载'))+
      ' · 减载幅度 −'+(dl.drop||40)+'%',
      dlWeeks.length?('减载周：'+dlWeeks.map(function(x){ return '第'+x+'周'; }).join('、')):'本次周期无减载周',
      '减载周主项 −10%、组数降至 2 组、增强式减半，保留核心收尾']);
  }
  if(s.notes) overviewRows.push(['备注 / 限制',s.notes]);
  sheets.push({name:'计划总览',rows:overviewRows,widths:[18,26,16,16,52]});

  const daily=[['阶段','周次','阶段内周次','日期','星期','日类型','训练主题','板块','动作','组次类型','组数×次数','强度/重量','间歇','动作要点','降阶选项','升阶选项','当日专项训练安排']];
  p.days.forEach(function(d){
    d.rows.forEach(function(r){ daily.push([d.phaseName,d.week,d.weekInPhase,d.dateStr,d.weekday,(EMPHASIS_LABEL[d.emphasis]||'')+(d.deload?' · 减载周':'')+' '+(d.cond?(d.cond.high?'· 高强度体能课':'· 有氧体能课'):''),d.title,r.group||'',r.name,
      r.struct?(r.struct.type==='cluster'?'群聚组':'传统组'):'—',
      String(r.dose).trim(),r.intensity,r.rest,r.note,
      (r.alt&&r.alt.down||[]).join(' / '),(r.alt&&r.alt.up||[]).join(' / '),d.specialty||'']); });
  });
  sheets.push({name:'逐日计划',rows:daily,widths:[13,7,11,12,8,24,25,20,22,10,26,18,16,54,26,26,34]});

  const weekly=[['周次','阶段','训练日','本周专项体能课','主项安排摘要','本周重点']];
  const byWeek={};
  p.days.forEach(function(d){ (byWeek[d.week]=byWeek[d.week]||[]).push(d); });
  Object.keys(byWeek).forEach(function(w){
    const ds=byWeek[w];
    const condTxt=ds.filter(function(d){ return d.cond; }).map(function(d){ return d.dateStr.slice(5)+' '+d.cond.goal; }).join('；')||'—';
    const metTxt=ds.reduce(function(a,d){ return a+d.rows.filter(function(r){ return r.kind==='metcon'; }).length; },0);
    const dlTag=ds[0].deload?' · 减载周':'';
    weekly.push([w+dlTag,ds[0].phaseName,ds.length,
      condTxt+(metTxt?'；代谢课 '+metTxt+' 次':''),
      ds.map(function(d){ return d.dateStr.slice(5)+' '+d.rows.filter(function(r){ return r.liftId; }).map(function(r){ return r.name; }).join('+'); }).join('；'),
      PHASES[ds[0].phaseKey].desc]);
  });
  sheets.push({name:'周计划摘要',rows:weekly,widths:[8,13,10,62,64,44]});

  const ladder=[['阶梯','第1次','第2次','第3次','第4次','第5次','第6次','组次结构','六次后 1RM','适用阶段']];
  AUTO_REG_BLOCKS.forEach(function(b){ ladder.push([b.id+' '+b.name].concat(b.pcts.map(function(x){ return x+'%'; })).concat([b.sets+'×'+b.minReps+'+'+b.extra,'+'+b.grow+'%',b.id==='B1'||b.id==='B2'?'一般储备期':(b.id==='B3'?'最大功率/速度力量期':'专项转化期')])); });
  sheets.push({name:'自动调节阶梯',rows:ladder,widths:[24,10,10,10,10,10,10,16,12,26]});

  const rpeRows=[['时间','学生','动作','组次结构','计划重量kg','额外次数','目标RPE','实际RPE','体感','峰值心率','HRR%','阶梯','档位动作','建议重量kg','变化%','调整理由']];
  state.rpeHistory.filter(function(h){ return h.studentId===p.studentId; }).forEach(function(h){
    rpeRows.push([h.time,h.studentName,MAIN_LABEL[h.lift]||h.lift,h.struct||'—',h.planned,h.extra==null?'—':h.extra,h.target,h.actual,h.feel,
      h.peakHR||'—',h.hrr!=null?h.hrr:'—',h.block||'—',h.action||'—',h.next,h.pct,h.reason||'']);
  });
  if(rpeRows.length===1) rpeRows.push(['暂无 RPE 调整记录']);
  sheets.push({name:'RPE调整记录',rows:rpeRows,widths:[20,12,10,26,13,10,10,10,10,12,10,10,16,13,10,64]});

  const lib=[['动作','类别','标签','所需器械','降阶选项','升阶选项','是否启用','动作要点']];
  EXERCISES.forEach(function(e){ lib.push([e.name,e.cat,e.tags.join(' / '),e.equip.map(function(q){ return EQUIP_LABEL[q]||q; }).join(' / '),
    e.down.map(exName).join(' / '),e.up.map(exName).join(' / '),(state.available||[]).indexOf(e.id)>=0?'是':'否',e.cues]); });
  sheets.push({name:'动作库',rows:lib,widths:[24,14,40,34,28,28,10,58]});

  const eq=[['器械条件','是否具备']];
  EQUIPMENTS.forEach(function(x){ eq.push([x.name,(state.equip||[]).indexOf(x.id)>=0?'有':'无']); });
  sheets.push({name:'器械清单',rows:eq,widths:[26,12]});

  const refs=[['文献 / 实践依据','核心要点']];
  REFERENCES.forEach(function(r){ refs.push([r.t,r.k]); });
  sheets.push({name:'文献依据',rows:refs,widths:[75,75]});
  return sheets;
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
  const data={ app:'basketball_snc_workbench', version:2, exportedAt:new Date().toISOString(), state:state };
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
      if(obj && obj.state && (obj.app!=='basketball_snc_workbench' || ![1,2].includes(obj.version))) throw new Error('不是支持的工作台备份版本');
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
  renderRegTable();
  if(!state.coach.name) showLogin();
  else if(!state.students.length) setTimeout(function(){ toast('先从「学生档案」新建学生开始'); },700);
}
window.addEventListener('beforeunload',function(){ if(_saveTimer){ clearTimeout(_saveTimer); _saveTimer=null; try{ localStorage.setItem(STORE_KEY,JSON.stringify(state)); }catch(e){} } });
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
  const st = includeContext===false ? null : selectedStudent();
  const active = currentPlan();
  const p = st ? ((active && active.studentId===st.id) ? active : state.plans.find(function(plan){ return plan.studentId===st.id; })) : null;
  const lines = [];
  lines.push('你是「篮球体能训练工作台」内置的 AI 体能教练，服务对象是篮球运动员与其教练。');
  lines.push('你的知识基准：普列平表（Prilepin Chart）、APRE 自动调节、session-RPE 负荷监控（Foster 2001）、高低负荷日分离（Charlie Francis High-Low）、板块周期（Issurin）、同期训练干扰效应（Hickson 1980 / Wilson 2012）、增强式与冲刺训练综述（Markovic 2007 / Rumpf 2016）、中国篮球体能训练实践（王卫星等）。');
  lines.push('本工作台的硬规则（不可违背）：');
  lines.push('1) 主项强度由组次按普列平表决定：5×5→77.5%、4×5→80%、4×4→82.5%、4×3→85%、3×3→87.5%、3×2→90%；容量课 5×10→70%、3×10→72.5%。');
  const hs=clusterHRInfo(st||{});
  lines.push('2) 板块顺序：速度/增强式 → 功率（奥举）→ 绝对力量 → 对比组(PAP) → 辅助 → 核心。');
  const _pf=olyProfile(st);
  const _rt=OLY_CORE.map(function(k){ return OLY_CORE_LABEL[k]+' '+_pf.ratios[k].toFixed(2); }).join(' / ');
  const _wt=OLY_CORE.map(function(k){ return OLY_CORE_LABEL[k]+' '+Math.round(_pf.weights[k]*100)+'%'; }).join(' / ');
  lines.push('2.1) 三大必练奥举：高翻、颈后急推、杠铃分腿挺举——整个周期必须都覆盖到，每周至少 2~3 次功率类（奥举）动作。具体排哪个按运动员能力调配：'+_pf.reason+'；当前比率 '+_rt+'（相对基础力量位，低=弱项）→ 排入权重 '+_wt+'。每个都可以在「群聚 1×15（每个之间 15–30 s）」与「传统 3×3 / 3×5」之间当次自选，选定后向前传播。奥举只做主项，不排进辅助/核心，传统组每组 ≤5 次。');
  lines.push('2.1.1) ★ 三种形态的重量强度必须明显不同，且各有独立渐进轨迹（开把 = 该档上限 −5%，每次 +2.5%，触顶封顶）：群聚 1×15 是高强度单次爆发，上限 85%（开把 80%），15 个单次每个歇 15–30 s 充分恢复、掉速 >10% 即停；传统 3×5 上限 82.5%（开把 77.5%）；传统 3×3 上限 92.5%（开把 87.5%，组间 5–6 min）。三档渐进状态彼此独立——运动员只在自己练的那一档上递增，输入 RPE 也只调该档后续重量，切换形态时重量立即落到新档位并从头递增，保证能实际执行且持续看到提升。');
  lines.push('2.2) 奥举群聚组的起下一次心率上限是个体化的，绝不能用固定 120–130 bpm：当前该运动员为 ≤'+hs.target+' bpm（'+hs.basis+'，约 '+hs.pctMax+'% HRmax / '+hs.pctHRR+'% HRR），依据 Buskard 2017（心率决定间歇）、Polar Work-Rest Guide（峰值心率推导恢复目标）、Latella 2019 / Tufano 2017 / Jukic & Tufano 2019 / Davies 2021 / Jukic 2021 / Hardee 2012（群聚组 15–45 s 组内间歇维持杠速，掉速 ≤10%）、Harris 1976 / Sahlin & Ren 1989（PCr 20–30 s 恢复约 50%）。');
  lines.push('3) 专项体能日独立成课（高低负荷分离）：当天只有 热身激活 → 体能主课（田径场/能量代谢）→ 核心，绝不叠加力量与增强式。');
  lines.push('4) 间歇：主项组间 ≥5 min（≥87.5% 用 5–6 min），辅助 2–3 min，核心 45–60 s。');
  lines.push('5) 每个阶段最后一周减载：主项 70%、2×3，只保技术。');
  if(st){
    lines.push('当前运动员档案：'+(st.gender==='female'?'女':'男')+'，'+st.height+'cm/'+st.weight+'kg，体脂 '+(st.bodyfat||'—')+'%，位置 '+(st.position||'—')+'。');
    lines.push('体测：深蹲 '+st.squat+'kg / 硬拉 '+st.deadlift+'kg / 卧推 '+st.bench+'kg / 高翻 '+st.clean+'kg / 颈后急推 '+st.pushpress+'kg / 分腿挺举 '+st.jerk+'kg；纵跳 '+st.vj+'cm，立定跳远 '+st.broad+'cm，30m '+st.sprint30+'s，变向 '+st.agility+'s。');
    const hs2=clusterHRInfo(st);
    lines.push('心率参数：最大心率 '+hs2.hrMax+' bpm'+(hs2.estimated?'（220−年龄估算）':'（实测）')+'，静息心率 '+hs2.rest+' bpm，实测群聚组峰值心率 '+(hs2.peak||'未录入')+'；据此推导的群聚组恢复心率上限 = '+hs2.target+' bpm（'+hs2.basis+'，'+hs2.zone+'）。若运动员说「我今天心率到 175 还没降下来」，请结合这个上限判断要不要延长组内间歇或改传统组。');
  }
  if(p && p.days && p.days.length){
    const today = toDateInput(new Date());
    const ordered=p.days.slice().sort(function(a,b){return a.dateStr.localeCompare(b.dateStr);});
    const upcoming = ordered.filter(function(d){ return d.dateStr>=today; }).slice(0,3);
    const list = upcoming.length ? upcoming : ordered.slice(-3);
    lines.push('当前计划（当前运动员的训练计划，共 '+p.days.length+' 天）。'+(upcoming.length?'接下来的课程：':'最近已结束的课程：'));
    list.forEach(function(d){
      lines.push('· '+d.dateStr+' '+d.weekday+' '+d.title+'：'+d.rows.map(function(r){ return r.name+' '+String(r.dose||'').trim()+(r.intensity?(' @ '+r.intensity):''); }).join('；'));
    });
  }
  const rh = st ? (state.rpeHistory||[]).filter(function(h){ return h.studentId===st.id; }).slice(0,5) : [];
  if(rh.length){
    lines.push('最近 RPE 记录：'+rh.map(function(h){ return h.time.slice(0,10)+' '+(MAIN_LABEL[h.lift]||h.lift)+' 计划重量 '+h.planned+'kg，目标RPE '+h.target+'/实际 '+h.actual+'，处理：'+h.action+'，下次 '+h.next+'kg'+(h.hrr?('，HRR '+h.hrr):''); }).join('；'));
  }
  lines.push('回答要求：中文、简洁、可执行（组数/次数/百分比/间歇写具体）；涉及降阶替代时用动作库中该动作的升降阶选项；不要编造文献；如运动员描述疼痛或异常疲劳，优先建议降量/休息并提示就医。调整建议要落到本工作台的操作入口（生成计划 / 组次设置 / RPE 调整 / 动作库勾选）。');
  return lines.join('\n');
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
  if(!$('#hrCalOut')) return;
  const i=clusterHRInfo(hrCalObj());
  const lo=Math.round(CLUSTER_HR.safeLo*100), hi=Math.round(CLUSTER_HR.safeHi*100);
  const ok = i.pctMax>=lo && i.pctMax<=hi;
  $('#hrCalOut').innerHTML =
    '<div class="hr-cal-num">'+i.target+'<small>bpm</small></div>'+
    '<div class="hr-cal-meta"><b>该运动员群聚组恢复心率上限</b>：做完一个单次，心率降到这个数以下再做下一个。<br>'+
    '推算依据：'+esc(i.basis)+' · 约 <b>'+i.pctMax+'% HRmax</b> / '+i.pctHRR+'% HRR（HRmax '+i.hrMax+(i.estimated?' bpm，220−年龄估算，建议实测':' bpm，实测')+'；静息 '+i.rest+' bpm）<br>'+
    '<span class="hr-cal-zone '+(ok?'ok':'warn')+'">'+esc(i.zone)+'</span> '+
    '<span class="hint">组内间歇 15–30 s；同时以掉速 ≤10% 或呼吸基本平复为准，掉速/掉高度立即停。</span></div>'+
    '<div class="hr-cal-badge">文献：Buskard 2017 JEPonline · Polar Work-Rest Guide 2023 · Latella 2019 · Tufano 2017 · Jukic &amp; Tufano 2019 · Davies 2021 · Jukic 2021 · Hardee 2012</div>';
}
function applyHRCal(){
  const s=selectedStudent();
  if(!s){ toast('请先在「学生档案」选择或新建运动员','err'); return; }
  const o=hrCalObj();
  ['hrpeak','hrmax','hr','clustermode','clusterhr','clusterpct'].forEach(function(k){ s[k]=o[k]; });
  saveState(); calcHRCal(); renderStudents(); renderPlan();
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
