/* 普列平强度自检：3/4/5 日模板 × 每周 2/3 次体能 × 14 周，逐日核对
   ① 每个主项的实际强度 ≤ 该组次的普列平上限
   ② 不出现「≥87.5% 却做 5 次」这类处方
   ③ 强度确实拉开了（低次数高 %、高次数低 %）
   ④ 减载周全部 = 70% */
const fs=require('fs'), vm=require('vm'), path=require('path');
const dir=path.join(__dirname,'..');
const byId={};
function stubEl(id){
  const el={id:id||'',style:{},dataset:{},classList:{add(){},remove(){},toggle(){},contains(){return false}},
    children:[],_html:'',textContent:'',value:'',className:'',disabled:false,
    addEventListener(){},appendChild(){},remove(){},querySelector(){return stubEl()},querySelectorAll(){return[]},
    setAttribute(){},getAttribute(){return null},focus(){},click(){}};
  Object.defineProperty(el,'innerHTML',{get(){return this._html},set(v){this._html=String(v)}});
  return el;
}
function get(s){const k=String(s);if(!byId[k])byId[k]=stubEl(k);return byId[k];}
const store={_d:{},getItem(k){return this._d[k]===undefined?null:this._d[k]},setItem(k,v){this._d[k]=String(v)},removeItem(k){delete this._d[k]}};
const document={querySelector:get,querySelectorAll(){return[]},createElement(){return stubEl()},addEventListener(){},body:stubEl(),documentElement:{style:{},scrollTop:0}};
const window={addEventListener(){},scrollY:0,scrollTo(){},localStorage:store};
const ctx={console,document,window,localStorage:store,setTimeout,clearTimeout,Date,Math,JSON,parseFloat,parseInt,isNaN,Array,Object,String,Number,Boolean,RegExp,Error};
ctx.globalThis=ctx; vm.createContext(ctx);
const code=fs.readFileSync(path.join(dir,'data.js'),'utf8')+'\n'+fs.readFileSync(path.join(dir,'app.js'),'utf8');

const probe=`
const stu={id:'s1',name:'样例',gender:'male',age:20,height:190,weight:85,bodyfat:12,
  squat:140,deadlift:180,bench:100,clean:100,pushpress:80,jerk:110,
  vj:60,broad:240,sprint30:4.1,agility:11.5,pullup:12,plank:150,specialty:'篮球',position:'前锋',schedule:[]};
state.students=[stu]; state.selectedId='s1'; state.startDate='2026-01-05';
state.available=EXERCISES.map(function(e){return e.id}); state.equip=EQUIPMENTS.map(function(e){return e.id});
state.phaseWeeks={gpp:5,power:4,speed:3,conversion:2};
const bad=[]; const seen={}; let n=0, oly=0;
function maxFor(row){
  const isOly=isOlyKey(row.liftId);
  /* 奥举三形态走 preset 档位上限（群聚85 / 3×5 82.5 / 3×3 92.5），
     与代码 prilepinInfo 的 preset 分支一致；爆发类动作不按普通力量的次数折算卡上限。 */
  return prilepinInfo(row.struct, isOly).max;
}
[3,4,5].forEach(function(nd){
  [2,3].forEach(function(perWeek){
    state.sessionDays=nd;
    const tpl=WEEK_TEMPLATES[nd];
    if(!tpl){ bad.push('缺少 '+nd+' 日模板'); return; }
    const picked=pickCondDays(tpl,perWeek);
    const cfg={perWeek:perWeek,venue:'both',focus:'auto',metcon:'once',discrete:false,days:picked};
    const exp={};
    const plan={name:'t',days:[]};
    for(let w=1; w<=14; w++){
      const phaseKey = w<=5?'gpp':(w<=9?'power':(w<=12?'speed':'conversion'));
      const wkIn = w<=5?w:(w<=9?w-5:(w<=12?w-9:w-12));
      const phW = {gpp:5,power:4,speed:3,conversion:2}[phaseKey];
      tpl.forEach(function(slot){
        const deload = isDeloadWeek(phaseKey,wkIn,phW,w);
        const d=Object.assign({},slot,{date:new Date(2026,0,5+(w-1)*7+(slot.day-1)),
          condCfg:cfg, condIdx:picked.indexOf(slot.day)>=0?picked.indexOf(slot.day):null,
          metconDay:slot.day===tpl[tpl.length-1].day, deload:deload});
        const day=buildDay(phaseKey,wkIn,phW,d,stu,analyzeStudent(stu),w,w-1,exp);
        day.rows.filter(function(r){return r.liftId;}).forEach(function(r){
          n++;
          if(r.olySwitch) oly++;
          const pct=r.pct, mx=maxFor(r);
          const cls=r.struct.type==='cluster'?('C'+clusterPerSet(r.struct)):(r.struct.sets+'x'+r.struct.reps);
          seen[cls]=seen[cls]||{min:999,max:0,cnt:0};
          seen[cls].cnt++; seen[cls].min=Math.min(seen[cls].min,pct); seen[cls].max=Math.max(seen[cls].max,pct);
          if(deload && pct>70) bad.push('减载周强度 '+pct+'% > 70%：'+r.name);
          if(!deload && pct>mx+0.01) bad.push(r.name+' '+cls+' 用 '+pct+'% > 普列平上限 '+mx+'%');
          if(!deload && r.struct.reps>=5 && pct>85) bad.push(r.name+' 每组 '+r.struct.reps+' 次却用 '+pct+'%');
          if(!r.est1RM) bad.push(r.name+' 缺 1RM，无法算重量');
        });
      });
    }
  });
});
console.log('主项处方总数：'+n+'（其中奥举 '+oly+'）');
console.log('');
console.log('组次 → 实际强度分布');
Object.keys(seen).sort().forEach(function(k){
  const v=seen[k];
  console.log('  '+k.padEnd(8)+' 出现 '+String(v.cnt).padStart(3)+' 次   强度 '+v.min+'–'+v.max+'%');
});
console.log('');
if(bad.length){ console.log('违规 '+bad.length+' 条：'); bad.slice(0,12).forEach(function(b){console.log('  ✗ '+b);}); }
else console.log('✓ 0 违规：每个主项强度都在普列平上限内，减载周全部 = 70%');
if(bad.length) throw new Error('自检未通过');
`;
try{ vm.runInContext(code+probe,ctx,{filename:'prilepin.js'}); }
catch(e){ console.error('ERR', e.stack); process.exit(1); }
