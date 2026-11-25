/* 自检：群聚组心率按运动员实际心率个体化 */
const fs=require('fs'),vm=require('vm'),path=require('path');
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
ctx.globalThis=ctx;vm.createContext(ctx);
const code=fs.readFileSync(path.join(dir,'data.js'),'utf8')+'\n'+fs.readFileSync(path.join(dir,'app.js'),'utf8');
const probe=`
const bad=[];
function eq(a,b,label){ if(a!==b) bad.push(label+'：得到 '+a+'，期望 '+b); }
/* ① 三个人：默认 150 / 我 165 / 朋友 180 */
const base={id:'s1',name:'样例',gender:'male',age:22,height:190,weight:85,bodyfat:12,squat:140,deadlift:180,bench:100,clean:100,pushpress:80,jerk:110,vj:60,broad:240,sprint30:4.1,agility:11.5,pullup:12,plank:150,hr:60,specialty:'篮球',position:'前锋',schedule:[]};
const most=Object.assign({},base,{clustermode:'default'});
const me=Object.assign({},base,{clustermode:'peak',hrpeak:185,clusterpct:0.89,hrmax:200});
const friend=Object.assign({},base,{clustermode:'peak',hrpeak:202,clusterpct:0.89,hrmax:205});
eq(clusterHRInfo(most).target,150,'默认大多数人');
eq(clusterHRInfo(me).target,165,'我：峰值185×0.89');
eq(clusterHRInfo(friend).target,180,'朋友：峰值202×0.89');
/* 手动绝对上限 */
eq(clusterHRInfo(Object.assign({},base,{clustermode:'manual',clusterhr:165})).target,165,'手动165');
eq(clusterHRInfo(Object.assign({},base,{clustermode:'manual',clusterhr:180})).target,180,'手动180');
/* HRmax 推算 */
eq(clusterHRInfo(Object.assign({},base,{clustermode:'hrmax',hrmax:200})).target,156,'HRmax×0.78');
/* %HRmax / %HRR 与适宜区间 */
const i1=clusterHRInfo(most), i2=clusterHRInfo(me), i3=clusterHRInfo(friend);
console.log('默认：'+i1.target+' bpm / '+i1.pctMax+'% HRmax / '+i1.pctHRR+'% HRR → '+i1.zone.split('：')[0]);
console.log('我：  '+i2.target+' bpm / '+i2.pctMax+'% HRmax / '+i2.pctHRR+'% HRR → '+i2.zone.split('：')[0]);
console.log('朋友：'+i3.target+' bpm / '+i3.pctMax+'% HRmax / '+i3.pctHRR+'% HRR → '+i3.zone.split('：')[0]);
if(i1.pctMax===i3.pctMax) bad.push('不同个体 %HRmax 竟然相同，未体现个体化');
/* ② 文案不含固定 120–130 */
const allPhrases=[clusterHRPhrase(most),clusterHRPhrase(me),clusterHRPhrase(friend),clusterRestText(most),clusterRestText(friend)];
if(allPhrases.join('').indexOf('120–130')>=0) bad.push('仍残留固定 120–130 bpm');
eq(doseText(olyClusterStruct(),most).indexOf('150')>=0,true,'剂量列含个体上限');
eq(doseText(olyClusterStruct(),friend).indexOf('180')>=0,true,'剂量列含朋友上限');
/* ③ 生成计划：不同学生的群聚组行按各自心率 */
function gen(stu){
  state.students=[stu];state.selectedId=stu.id;state.sessionDays=4;state.startDate='2026-01-05';
  state.phaseWeeks={gpp:1,power:2,speed:1,conversion:1};
  state.available=EXERCISES.map(function(e){return e.id});state.equip=EQUIPMENTS.map(function(e){return e.id});
  generatePlan();
  const p=currentPlan();
  const rows=[];
  p.days.forEach(function(d){ d.rows.forEach(function(r){ if(r.olySwitch&&r.struct&&r.struct.type==='cluster') rows.push(r); }); });
  return {p:p,rows:rows};
}
/* 强制某天切到群聚组 */
function forceCluster(p){
  const d=p.days.find(function(x){return x.rows.some(function(r){return r.olySwitch})});
  if(!d) return null;
  const ri=d.rows.findIndex(function(r){return r.olySwitch});
  setOlyPreset(p.days.indexOf(d),ri,'cluster15');
  return currentPlan().days[p.days.indexOf(d)].rows[ri];
}
const g1=gen(most); const r1=forceCluster(g1.p);
const g2=gen(friend); const r2=forceCluster(g2.p);
if(r1&&r2){
  if(r1.rest.indexOf('150')<0) bad.push('默认运动员计划休息列未写 150');
  if(r2.rest.indexOf('180')<0) bad.push('朋友计划休息列未写 180');
  if(r1.note.indexOf('120–130')>=0||r2.note.indexOf('120–130')>=0) bad.push('计划要点残留 120–130');
  console.log('\\n默认计划：'+r1.dose+' | '+r1.rest);
  console.log('朋友计划：'+r2.dose+' | '+r2.rest);
}
/* ④ 已生成计划改心率参数后立即刷新（不重新生成） */
const p1=currentPlan();
const stu=state.students[0];
stu.clustermode='manual';stu.clusterhr=165;
syncClusterHR(p1.days.find(function(d){return d.rows.some(function(r){return r.olySwitch&&r.struct&&r.struct.type==='cluster'})}),stu);
const rr=p1.days.flatMap(function(d){return d.rows}).find(function(r){return r.olySwitch&&r.struct&&r.struct.type==='cluster'});
if(rr&&rr.rest.indexOf('165')<0) bad.push('改心率后已生成计划未实时刷新');
/* ⑤ 文献数量 ≥5 篇心率/群聚组前沿 */
const hrRefs=REFERENCES.filter(function(r){return /Buskard|Polar Work-Rest|Latella|Tufano|Jukic|Davies|Hardee|Karvonen|Cui|Harris|Hultman|Sahlin/.test(r.t)});
console.log('\\n群聚组/心率调控相关文献：'+hrRefs.length+' 篇');
if(hrRefs.length<5) bad.push('文献不足 5 篇');
/* ⑥ Excel 总览写入个体心率 */
const sheets=planSheets(p1);
const flat=JSON.stringify(sheets.find(function(s){return /总览/.test(s.name)}).rows);
if(flat.indexOf('群聚组心率调控')<0) bad.push('Excel 总览缺心率调控行');
if(flat.indexOf('165')<0) bad.push('Excel 总览未写入当前上限');
/* ⑦ 心率校准面板：填实测峰值 → 保存 → 已生成计划实时刷新 */
const stu7=state.students[0];
document.querySelector('#hrCalPeak').value='185';
document.querySelector('#hrCalMax').value='200';
document.querySelector('#hrCalRest').value='60';
document.querySelector('#hrCalMode').value='peak';
document.querySelector('#hrCalManual').value='150';
document.querySelector('#hrCalRatio').value='0.89';
calcHRCal();
if(document.querySelector('#hrCalOut').innerHTML.indexOf('165')<0) bad.push('校准面板未算出 165');
applyHRCal();
if(clusterHRInfo(stu7).target!==165) bad.push('保存到运动员后上限不是 165');
const rr7=currentPlan().days.flatMap(function(d){return d.rows}).find(function(r){return r.olySwitch&&r.struct&&r.struct.type==='cluster'});
if(rr7 && rr7.rest.indexOf('165')<0) bad.push('面板保存后计划间歇列未刷新为 165');
console.log('校准面板输出片段：'+document.querySelector('#hrCalOut').innerHTML.slice(0,90).replace(/<[^>]*>/g,' '));

console.log('\\n违规条数：'+bad.length);
bad.forEach(function(b){console.log(' ✗ '+b)});
if(bad.length) process.exit(1);
console.log('✅ 群聚组心率个体化自检通过');
`;
try{vm.runInContext(code+probe,ctx,{filename:'b.js'});}catch(e){console.error(e.stack);process.exit(1);}
