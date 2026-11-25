const fs=require('fs'),vm=require('vm'),path=require('path');
const dir=path.join(__dirname,'..');
const byId={};
function stubEl(id){const el={id:id||'',style:{},dataset:{},classList:{add(){},remove(){},toggle(){},contains(){return false}},children:[],_html:'',textContent:'',value:'',className:'',disabled:false,addEventListener(){},appendChild(){},remove(){},querySelector(){return stubEl()},querySelectorAll(){return[]},setAttribute(){},getAttribute(){return null},focus(){},click(){}};Object.defineProperty(el,'innerHTML',{get(){return this._html},set(v){this._html=String(v)}});return el;}
function get(s){const k=String(s);if(!byId[k])byId[k]=stubEl(k);return byId[k];}
const store={_d:{},getItem(k){return this._d[k]===undefined?null:this._d[k]},setItem(k,v){this._d[k]=String(v)},removeItem(k){delete this._d[k]}};
const document={querySelector:get,querySelectorAll(){return[]},createElement(){return stubEl()},addEventListener(){},body:stubEl(),documentElement:{style:{},scrollTop:0}};
const window={addEventListener(){},scrollY:0,scrollTo(){},localStorage:store};
const ctx={console,document,window,localStorage:store,setTimeout,clearTimeout,Date,Math,JSON,parseFloat,parseInt,isNaN,Array,Object,String,Number,Boolean,RegExp,Error};ctx.globalThis=ctx;vm.createContext(ctx);
const code=fs.readFileSync(path.join(dir,'data.js'),'utf8')+'\n'+fs.readFileSync(path.join(dir,'app.js'),'utf8');
const probe=`
const stu={id:'s1',name:'样例',gender:'male',height:190,weight:85,bodyfat:12,squat:140,deadlift:180,bench:100,clean:100,pushpress:80,jerk:110,vj:60,broad:240,sprint30:4.1,agility:11.5,pullup:12,plank:150,specialty:'篮球',position:'前锋',schedule:[]};
state.students=[stu];state.selectedId='s1';state.sessionDays=4;state.startDate='2026-01-05';
state.phaseWeeks={gpp:1,power:2,speed:1,conversion:1};
state.available=EXERCISES.map(function(e){return e.id});state.equip=EQUIPMENTS.map(function(e){return e.id});
generatePlan();
const p=currentPlan();
const html=document.querySelector('#planPreview').innerHTML;
console.log('三选一 chip 组数：'+(html.match(/oly-opts/g)||[]).length+'，chip 数：'+(html.match(/oly-chip/g)||[]).length);
console.log('三个选项都在：'+['群聚 1×15','传统 3×3','传统 3×5'].every(function(t){return html.indexOf(t)>=0}));
const day=p.days.find(function(d){return d.rows.some(function(r){return r.olySwitch})});
const ri=day.rows.findIndex(function(r){return r.olySwitch});
console.log('第一天默认：'+day.rows[ri].name+' | '+day.rows[ri].dose+' | '+day.rows[ri].rest);
const cases=[['cluster15','1 组 × 15 次（每个 1 次）· 每个之间歇 15–30 s，心率 ≤150 bpm 再上'],['trad3','3 组 × 3 次'],['trad5','3 组 × 5 次']];
cases.forEach(function(c){
  setOlyPreset(p.days.indexOf(day),ri,c[0]);
  const r=currentPlan().days[p.days.indexOf(day)].rows[ri];
  console.log('切 '+c[0]+' -> '+r.dose+' | rest='+r.rest+' | 文案匹配='+(r.dose===c[1]));
});
let n3=0,n5=0,nc=0;
p.days.forEach(function(d){ d.rows.forEach(function(r){ if(!r.olySwitch) return;
  if(r.struct.type==='cluster') nc++;
  else if(r.struct.reps===5) n5++; else n3++; }); });
console.log('默认分布：群聚1x15='+nc+' / 3x3='+n3+' / 3x5='+n5);
openStructModal(p.days.indexOf(day));
const sh=document.querySelector('#structBody').innerHTML;
console.log('弹窗三选项：'+['群聚 1×15','传统 3×3','传统 3×5'].every(function(t){return sh.indexOf(t)>=0}));
`;
try{vm.runInContext(code+probe,ctx,{filename:'b.js'});}catch(e){console.error('ERR',e.stack);process.exitCode=1;}
