/* 奥举三形态「重量强度各不相同 + 各自有增幅 + 切换不串」专项自检
   验证用户核心诉求：
   ① 群聚 1×15（低强度保速度）/ 传统 3×5（中强度）/ 传统 3×3（高强度）三档强度明确不同；
   ② 每档都有自己的渐进轨迹（开把减5%、每次+2.5%、触顶停），运动员能看到提升；
   ③ 同一 lift 三档渐进状态独立，某档 RPE 调节不会带跑另一档；
   ④ 形态切换后重量立刻落到新档位（不沿用旧档的序号）；
   ⑤ 可执行性：群聚低强度掉速可控、3×3/3×5 组间歇充足。 */
const fs=require('fs'),vm=require('vm'),path=require('path');
const dir=path.join(__dirname,'..');
function stubEl(id){const el={id:id||'',style:{},dataset:{},classList:{add(){},remove(){},toggle(){},contains(){return false}},children:[],_html:'',textContent:'',value:'',className:'',disabled:false,addEventListener(){},appendChild(){},remove(){},querySelector(){return stubEl()},querySelectorAll(){return[]},setAttribute(){},getAttribute(){return null},focus(){},click(){}};Object.defineProperty(el,'innerHTML',{get(){return this._html},set(v){this._html=String(v)}});return el;}
const byId={};function get(s){const k=String(s);if(!byId[k])byId[k]=stubEl(k);return byId[k];}
const store={_d:{},getItem(k){return this._d[k]===undefined?null:this._d[k]},setItem(k,v){this._d[k]=String(v)},removeItem(k){delete this._d[k]}};
const document={querySelector:get,querySelectorAll(){return[]},createElement(){return stubEl()},addEventListener(){},body:stubEl(),documentElement:{style:{},scrollTop:0}};
const window={addEventListener(){},scrollY:0,scrollTo(){},localStorage:store};
const ctx={console,document,window,localStorage:store,setTimeout,clearTimeout,Date,Math,JSON,parseFloat,parseInt,isNaN,Array,Object,String,Number,Boolean,RegExp,Error};ctx.globalThis=ctx;vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(dir,'data.js'),'utf8')+'\n'+fs.readFileSync(path.join(dir,'app.js'),'utf8'),ctx);

const probe=`
const bad=[], log=[];
const s={id:'p1',name:'P',regState:{},hr:180,hrmax:200,hrpeak:185};
state.students=[s]; state.selectedId='p1';
const C=olyClusterStruct(), T5=olyTraditionalStruct(5), T3=olyTraditionalStruct(3);
const P=[['群聚1×15',C],['传统3×5',T5],['传统3×3',T3]];

/* ① 三档上限按教练要求：群聚 85%、3×5 82.5%、3×3 92.5%，三档互不相同 */
log.push('① 三档强度上限：');
P.forEach(function(x){ log.push('   '+x[0]+' → '+prilepinInfo(x[1],true).max+'%'); });
const mx=P.map(function(x){return prilepinInfo(x[1],true).max;});
const expMx=[85,82.5,92.5];
if(mx.some(function(v,i){return Math.abs(v-expMx[i])>0.01;})) bad.push('三档上限不符要求：'+mx.join('/')+' 期望 85/82.5/92.5');
else log.push('   ✓ 群聚 '+mx[0]+'% · 3×5 '+mx[1]+'% · 3×3 '+mx[2]+'%');

/* ② 每档独立渐进轨迹（同学生同动作，各自从 1 起） */
log.push('② 三档各自渐进（同一学生同一动作 高翻）：');
const seqs={};
P.forEach(function(x){
  const seq=[1,2,3,4].map(function(i){return progressionPct(s,'power_clean',x[1],false,true,i).pct;});
  seqs[x[0]]=seq;
  log.push('   '+x[0]+'：'+seq.join(' → ')+'%');
  /* 开把减5% */
  const open=Math.max(55,Math.round((prilepinInfo(x[1],true).max-5)/2.5)*2.5);
  if(Math.abs(seq[0]-open)>0.01) bad.push(x[0]+' 开把='+seq[0]+' 期望='+open);
  /* 至少要有 2 次递增空间（运动员能看到提升） */
  let rises=0; for(let i=1;i<seq.length;i++) if(seq[i]>seq[i-1]) rises++;
  if(rises<2) bad.push(x[0]+' 递增次数不足：仅 '+rises+' 次');
});

/* ③ 档位间互不干扰：给群聚输入 RPE=9（退档），另两档轨迹必须原样 */
log.push('③ 档位独立：群聚第1次后录入 RPE=9 → 只调群聚档');
recordProgressionRPE(s,'power_clean',1,9,80,-2.5,C,true);
P.forEach(function(x){
  const seq=[1,2,3].map(function(i){return progressionPct(s,'power_clean',x[1],false,true,i).pct;});
  log.push('   '+x[0]+'：'+seq.join(' → ')+'%');
});
const afterC=[1,2].map(function(i){return progressionPct(s,'power_clean',C,false,true,i).pct;});
if(!(afterC[1]<afterC[0])) bad.push('群聚 RPE=9 后未退档：'+afterC.join('→'));
const afterT5=[1,2].map(function(i){return progressionPct(s,'power_clean',T5,false,true,i).pct;});
const afterT3=[1,2].map(function(i){return progressionPct(s,'power_clean',T3,false,true,i).pct;});
if(Math.abs(afterT5[1]-afterT5[0]-2.5)>0.01) bad.push('3×5 被群聚 RPE 带跑：'+afterT5.join('→'));
if(Math.abs(afterT3[1]-afterT3[0]-2.5)>0.01) bad.push('3×3 被群聚 RPE 带跑：'+afterT3.join('→'));
if(afterC[0]===afterT5[0]||afterT5[0]===afterT3[0]||afterC[0]===afterT3[0]) bad.push('三档开把重量仍有相同值');

/* ④ 切换形态后重量立刻落到新档位 */
log.push('④ 形态切换：同一行由群聚切 3×3，重量应立刻从 80% 档跳到 87.5% 档');
const mkRow=function(struct,pk,session){
  return { liftId:'power_clean', olySwitch:true, struct:struct, progKey:pk, progSession:session,
    name:'高翻', note:'', rest:'', dose:'', pct:0, basePct:0, est1RM:100, deload:false,
    reg:{block:0,step:1,of:6} };
};
const r1=mkRow(olyPresetStruct('cluster15'),'power_clean|cluster15',1);
refreshMainLoad(r1);
const before=r1.pct;
const fakePlan={studentId:'p1',days:[{rows:[r1]}]};
applyOlyStructToRow(r1,'trad3',s,true);
reindexProgSessions(fakePlan,'power_clean');
log.push('   切换前 '+before+'% → 切换后 '+r1.pct+'%（progKey='+r1.progKey+'，第'+r1.progSession+'次）');
if(Math.abs(before-80)>0.01) bad.push('切换前群聚开把异常：'+before);
if(Math.abs(r1.pct-87.5)>0.01) bad.push('切 3×3 后重量未落新档：'+r1.pct+'% 期望 87.5%');
if(r1.progSession!==1) bad.push('切换后渐进序号未从 1 起：'+r1.progSession);

/* ⑤ 可执行性：群聚低强度 + 组间歇；3×3/3×5 组间歇 5–6 min */
log.push('⑤ 可执行性：');
P.forEach(function(x){
  const st=x[1];
  const rest=mainRestText(st,prilepinInfo(st,true).max,s);
  const ok = st.type==='cluster' ? /15–30|心率/.test(rest) : /5–6/.test(rest);
  log.push('   '+x[0]+' 间歇：'+rest+(ok?' ✓':' ✗'));
  if(!ok) bad.push(x[0]+' 间歇文案异常：'+rest);
});

console.log(log.join('\\n'));
if(bad.length===0){ console.log('\\n★ 奥举三形态重量分档自检全部通过 ✓'); }
else { console.log('\\n✗ 发现 '+bad.length+' 个问题：'); bad.forEach(function(b){console.log('  - '+b);}); }
if(bad.length) throw new Error('自检未通过');
`;
vm.runInContext(probe,ctx);
