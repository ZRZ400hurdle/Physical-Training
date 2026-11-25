/* 自检：三大必练奥举（高翻 / 颈后急推 / 杠铃分腿挺举）—— 按能力调配版
   node check_oly3.js
   规则：① 整个周期三个奥举都覆盖
        ② 每周功率（奥举）动作次数 ≥2（力量课 <2 时允许 =1，会显示红色警告；但不允许 0）
        ③ 每个奥举行都带 olySwitch（群聚 1×15 / 传统 3×3 / 传统 3×5 三选一）
        ④ 三种形态切换后强度都落在普列平上限内
        ⑤ 单日奥举主项 = 1 个；体能日不排主项
        ⑥ 按能力画像分配：弱项（ratio 低）次数 ≥ 强项（排序一致）
        ⑦ 教练指定侧重后，该动作占比最高
        ⑧ 被误取消勾选时自动补回可用池 */
const fs=require('fs'), vm=require('vm'), path=require('path');
const dir=path.join(__dirname,'..');
function stubEl(){
  return { style:{}, dataset:{}, classList:{add(){},remove(){},toggle(){},contains(){return false}},
    children:[], innerHTML:'', textContent:'', value:'', className:'', disabled:false,
    addEventListener(){}, removeEventListener(){}, appendChild(){}, removeChild(){}, remove(){},
    querySelector(){ return stubEl(); }, querySelectorAll(){ return []; },
    setAttribute(){}, getAttribute(){ return null; }, focus(){}, click(){}, insertBefore(){} };
}
const store={ _d:{}, getItem(k){ return this._d[k]===undefined?null:this._d[k]; },
  setItem(k,v){ this._d[k]=String(v); }, removeItem(k){ delete this._d[k]; } };
const document={ querySelector(){ return stubEl(); }, querySelectorAll(){ return []; },
  createElement(){ return stubEl(); }, addEventListener(){}, body:stubEl(),
  documentElement:{style:{},scrollTop:0}, getElementById(){ return stubEl(); } };
const window={ addEventListener(){}, scrollY:0, scrollTo(){}, localStorage:store, document:document,
  matchMedia(){ return {matches:false, addEventListener(){}}; }, setTimeout:setTimeout };
const ctx={ console, document, window, localStorage:store, setTimeout, clearTimeout,
  Date, Math, JSON, parseFloat, parseInt, isNaN, Array, Object, String, Number, Boolean, RegExp, Error };
ctx.globalThis=ctx;
vm.createContext(ctx);

const code = fs.readFileSync(path.join(dir,'data.js'),'utf8')+'\n'+
             fs.readFileSync(path.join(dir,'app.js'),'utf8');

const checker = `
const bad=[];
/* 能力画像测试学生：高翻弱(100/140=0.71)、颈后中(80/100=0.80)、挺举强(110/80=1.38) */
const stu={ id:'s1', name:'自检', gender:'male', height:190, weight:85, bodyfat:12,
  squat:140, deadlift:180, bench:100, clean:100, pushpress:80, jerk:110,
  vj:60, broad:240, sprint30:4.1, agility:11.5, pullup:12, plank:150,
  specialty:'篮球', position:'前锋', level:'中级', olyFocus:'auto',
  schedule:[{day:'周二',content:'球队训练',minutes:120,level:'中'}] };
state.students=[stu]; state.selectedId='s1';
state.available=EXERCISES.map(function(e){ return e.id; });
state.equip=EQUIPMENTS.map(function(e){ return e.id; });
const analysis=analyzeStudent(stu);

/* ===== ①②③⑤ 全模板扫描 ===== */
const cnt={ power_clean:0, push_press_behind_neck:0, split_jerk:0 };
let olyRowCount=0, switchOk=0, switchBad=0, multiOlyDay=0, condMainRow=0;
const weeklyOly={};
[3,4,5].forEach(function(sd){
  const tpl=WEEK_TEMPLATES[sd];
  [1,2].forEach(function(perWeek){
    const picked=pickCondDays(tpl,perWeek);
    const cfg={perWeek:perWeek,venue:'both',focus:'auto',metcon:'once',discrete:false,days:picked};
    const exposure={};
    let weekNo=1;
    PHASE_ORDER.forEach(function(pk){
      const n=state.phaseWeeks[pk];
      for(let w=1;w<=n;w++){
        const dl=isDeloadWeek(pk,w,n,weekNo);
        const wkKey=sd+'x'+perWeek+'-w'+weekNo;
        weeklyOly[wkKey]=0;
        tpl.forEach(function(slot){
          const d=Object.assign({},slot,{
            date:new Date(2026,0,5+(weekNo-1)*7+(slot.day-1)),
            condCfg:cfg, condIdx:picked.indexOf(slot.day)>=0?picked.indexOf(slot.day):null,
            metconDay:slot.day===tpl[tpl.length-1].day, deload:dl });
          const day=buildDay(pk,w,n,d,stu,analysis,weekNo,w-1,exposure);
          const mains=day.rows.filter(function(r){ return r.liftId; });
          const olys=mains.filter(function(r){ return r.liftId && isOlyKey(r.liftId); });
          if(day.cond){ if(mains.length) condMainRow++; }
          if(olys.length>1) multiOlyDay++;
          if(olys.length) weeklyOly[wkKey]++;
          olys.forEach(function(r){
            cnt[r.liftId]=(cnt[r.liftId]||0)+1;
            olyRowCount++;
            if(r.olySwitch) switchOk++; else switchBad++;
          });
        });
        weekNo++;
      }
    });
  });
});
console.log('① 奥举主项总行数：'+olyRowCount);
OLY_CORE.forEach(function(k){
  console.log('   '+(cnt[k]?'✓':'✗')+' '+OLY_CORE_LABEL[k]+'：'+cnt[k]+' 次');
  if(!cnt[k]) bad.push(OLY_CORE_LABEL[k]+' 全程未出现');
});
console.log('③ 带组次选择按钮：'+switchOk+' / '+olyRowCount+(switchBad?(' ✗ 缺 '+switchBad):' ✓'));
if(switchBad) bad.push(switchBad+' 个奥举行缺少组次按钮');
console.log('⑤ 单日多奥举：'+multiOlyDay+(multiOlyDay?' ✗':' ✓')+'；体能日排主项：'+condMainRow+(condMainRow?' ✗':' ✓'));
if(multiOlyDay) bad.push(multiOlyDay+' 天出现多个奥举主项');
if(condMainRow) bad.push(condMainRow+' 个体能日仍排主项');

/* ===== ② 每周功率动作 ≥2 次（力量课 <2 时允许 =1，但不允许 0） ===== */
const zeroWeeks=Object.keys(weeklyOly).filter(function(k){ return weeklyOly[k]===0; });
const lowWeeks=Object.keys(weeklyOly).filter(function(k){ return weeklyOly[k]<2; });
console.log('② 每周功率 <2 次的周：'+lowWeeks.length+' 个（其中 0 次：'+zeroWeeks.length+' 个）');
if(zeroWeeks.length) bad.push(zeroWeeks.length+' 周完全没有奥举（'+zeroWeeks.slice(0,3).join(',')+'）');

/* ===== ④ 三种形态切换 + 强度合规 ===== */
const probe={ olySwitch:true, liftId:'power_clean', struct:olyClusterStruct(),
  name:'高翻', note:'', rest:'', pct:75, basePct:75, est1RM:100, reg:{block:0,step:1,of:6} };
['cluster15','trad3','trad5'].forEach(function(k){
  const r=JSON.parse(JSON.stringify(probe));
  applyOlyStructToRow(r, k, stu);
  const info=prilepinInfo(r.struct, true);
  const okDose = /1 组 × 15|3 组 × (3|5) 次/.test(String(r.dose||''));
  const okPct = r.pct<=info.max;
  console.log('④ '+olyPresetLabel(k)+'：'+r.dose+' @ '+r.pct+'%（上限 '+info.max+'%）'+(okDose&&okPct?' ✓':' ✗'));
  if(!okDose) bad.push(olyPresetLabel(k)+' 剂量文案异常：'+r.dose);
  if(!okPct) bad.push(olyPresetLabel(k)+' 强度 '+r.pct+'% 超上限 '+info.max+'%');
});

/* ===== ⑥ 按能力画像分配：弱项多排、强项少排（排序一致） ===== */
const prof=olyProfile(stu);
console.log('⑥ 能力画像：比率 '+OLY_CORE.map(function(k){return OLY_CORE_LABEL[k]+' '+prof.ratios[k].toFixed(2);}).join(' / '));
console.log('   权重     '+OLY_CORE.map(function(k){return OLY_CORE_LABEL[k]+' '+Math.round(prof.weights[k]*100)+'%';}).join(' / '));
console.log('   实际次数 '+OLY_CORE.map(function(k){return OLY_CORE_LABEL[k]+' '+cnt[k];}).join(' / '));
const orderByWeight = OLY_CORE.slice().sort(function(a,b){ return prof.weights[b]-prof.weights[a]; });
const orderByCount  = OLY_CORE.slice().sort(function(a,b){ return cnt[b]-cnt[a]; });
const sameOrder = orderByWeight.join(',')===orderByCount.join(',');
console.log('   权重序：'+orderByWeight.map(function(k){return OLY_CORE_LABEL[k];}).join('>')+' ｜ 次数序：'+orderByCount.map(function(k){return OLY_CORE_LABEL[k];}).join('>')+(sameOrder?' ✓':' ✗'));
if(!sameOrder) bad.push('实际次数排序与能力权重排序不一致（应弱项多排）');
const jerkMin = cnt.split_jerk <= cnt.power_clean && cnt.split_jerk <= cnt.push_press_behind_neck;
console.log('   挺举（强项，ratio 1.38）次数最少：'+(jerkMin?'✓':'✗'));
if(!jerkMin) bad.push('挺举是强项但次数不是最少，能力调配失效');

/* ===== ⑦ 教练指定侧重：该动作占比最高 ===== */
const stu2=JSON.parse(JSON.stringify(stu)); stu2.id='s2'; stu2.olyFocus='jerk';
state.students=[stu2]; state.selectedId='s2';
const cnt2={ power_clean:0, push_press_behind_neck:0, split_jerk:0 };
const tpl=WEEK_TEMPLATES[5];
const picked=pickCondDays(tpl,1);
const cfg={perWeek:1,venue:'both',focus:'auto',metcon:'once',discrete:false,days:picked};
const exposure={}; let weekNo=1;
PHASE_ORDER.forEach(function(pk){
  const n=state.phaseWeeks[pk];
  for(let w=1;w<=n;w++){
    const dl=isDeloadWeek(pk,w,n,weekNo);
    tpl.forEach(function(slot){
      const d=Object.assign({},slot,{date:new Date(2026,0,5+(weekNo-1)*7+(slot.day-1)),condCfg:cfg,condIdx:picked.indexOf(slot.day)>=0?picked.indexOf(slot.day):null,metconDay:false,deload:dl});
      const day=buildDay(pk,w,n,d,stu2,analyzeStudent(stu2),weekNo,w-1,exposure);
      day.rows.forEach(function(r){ if(r.liftId && isOlyKey(r.liftId)) cnt2[r.liftId]++; });
    });
    weekNo++;
  }
});
const topAction=OLY_CORE.slice().sort(function(a,b){ return cnt2[b]-cnt2[a]; })[0];
console.log('⑦ 指定侧重挺举：'+OLY_CORE.map(function(k){return OLY_CORE_LABEL[k]+' '+cnt2[k];}).join(' / ')+' → 最多='+OLY_CORE_LABEL[topAction]+(topAction==='split_jerk'?' ✓':' ✗'));
if(topAction!=='split_jerk') bad.push('指定侧重挺举后，最多的不是分腿挺举');

/* ===== ⑧ 误取消勾选 → 自动补回 ===== */
state.students=[stu]; state.selectedId='s1';
state.available=EXERCISES.map(function(e){ return e.id; }).filter(function(id){ return OLY_CORE.indexOf(id)<0; });
const added=ensureOlyCoreAvailable();
const afterOk = OLY_CORE.every(function(k){ return isAvail(k); });
console.log('⑧ 取消勾选后自动补回：补 '+added.length+' 个 → 池内齐全 '+(afterOk?'✓':'✗'));
if(!afterOk) bad.push('取消勾选三大奥举后未能自动补回');

console.log('');
if(!bad.length){ console.log('★ 三大必练奥举（按能力调配）自检全部通过 ✓'); }
else { console.log('✗ 发现 '+bad.length+' 个问题：'); bad.forEach(function(b){ console.log('  - '+b); }); }
if(bad.length) throw new Error('自检未通过');
`;
try{ vm.runInContext(code+checker, ctx, {filename:'bundle.js'}); }
catch(e){ console.error('运行失败：', e && e.stack || e); process.exit(1); }
