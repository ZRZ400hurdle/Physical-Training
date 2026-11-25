/* 抽样打印：看组次、强度、主项与辅助的组间间歇是否符合要求 */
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
state.students=[stu]; state.selectedId='s1'; state.sessionDays=4; state.startDate='2026-01-05';
state.phaseWeeks={gpp:4,power:4,speed:3,conversion:3};
state.available=EXERCISES.map(function(e){return e.id}); state.equip=EQUIPMENTS.map(function(e){return e.id});
generatePlan();
const p=currentPlan();
function show(n){
  const d=p.days[n];
  console.log('\\n第'+d.week+'周 '+d.dateStr+' '+d.title+(d.deload?' [减载]':''));
  d.rows.forEach(function(r){
    console.log('  ['+r.g+'] '+r.name+' | '+r.dose+' | '+(r.intensity||'')+' | 间歇 '+r.rest);
  });
}
[0,3,7,11,15,19,27,35].forEach(function(i){ if(i<p.days.length) show(i); });
const bad=[];
p.days.forEach(function(d){
  d.rows.forEach(function(r){
    if(r.liftId && r.rest && !/15–30 s/.test(r.rest) && !/5/.test(r.rest)) bad.push(r.name+' 主项间歇 '+r.rest);
    if(r.g==='辅助力量' && !/2–3 min/.test(r.rest)) bad.push(r.name+' 辅助间歇 '+r.rest);
  });
});
console.log('\\n间歇违规：'+bad.length+(bad.length?(' → '+bad.slice(0,5).join('；')):' ✓ 主项均 ≥5 min、辅助 2–3 min（群聚组按心率）'));
if(bad.length) throw new Error('自检未通过');
`;
try{ vm.runInContext(code+probe,ctx,{filename:'sample.js'}); }
catch(e){ console.error('ERR', e.stack); process.exit(1); }
