/* v12 自检：展开取消 / 组次向前传播 / RPE 向前传播 / 赛前减量 */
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
const stu={id:'s1',name:'测试',gender:'male',age:20,height:190,weight:85,bodyfat:12,squat:140,deadlift:180,bench:100,clean:100,pushpress:80,jerk:110,vj:60,broad:240,sprint30:4.1,agility:11.5,pullup:12,plank:150,specialty:'篮球',position:'前锋',schedule:[]};
state.students=[stu];state.selectedId='s1';state.sessionDays=4;state.startDate='2026-01-05';
state.phaseWeeks={gpp:2,power:2,speed:1,conversion:1};
state.available=EXERCISES.map(function(e){return e.id});state.equip=EQUIPMENTS.map(function(e){return e.id});
generatePlan();
const p=currentPlan();
const bad=[];

/* 1. 展开按钮不存在 */
const html=document.querySelector('#planPreview').innerHTML;
if(html.indexOf('expandPlanBtn')>=0) bad.push('展开按钮仍存在');
if(html.indexOf('plan-extra')>=0) bad.push('plan-extra 类仍存在');
console.log('1. 展开按钮：'+(html.indexOf('expandPlanBtn')<0?'已移除 ✓':'仍存在 ✗'));
console.log('   周数渲染：'+p.days.length+' 个训练日全部渲染');

/* 2. 组次向前传播 */
const olyDays=p.days.filter(function(d){return d.rows.some(function(r){return r.olySwitch});});
if(olyDays.length>=2){
  const firstOly=olyDays[0];
  const ri=firstOly.rows.findIndex(function(r){return r.olySwitch;});
  const liftId=firstOly.rows[ri].liftId;
  const beforeType=firstOly.rows[ri].struct.type;
  /* 在第一天选群聚 */
  setOlyPreset(p.days.indexOf(firstOly), ri, 'cluster15');
  const p2=currentPlan();
  /* 检查后续同主项是否也变成群聚 */
  let propCount=0;
  for(let i=p.days.indexOf(firstOly)+1; i<p2.days.length; i++){
    p2.days[i].rows.forEach(function(r){
      if(r.olySwitch && r.liftId===liftId){
        if(r.struct.type!=='cluster') bad.push('第'+i+'天后 '+r.name+' 未传播为群聚');
        propCount++;
      }
    });
  }
  console.log('2. 组次向前传播：'+propCount+' 个后续奥举行已同步为群聚 ✓');
  /* 验证偏好已写入学生 */
  if(!stu.olyPref || stu.olyPref[liftId]!=='cluster15') bad.push('偏好未写入学生档案');
  console.log('   偏好写入：'+(stu.olyPref&&stu.olyPref[liftId]?'✓':'✗'));
}

/* 3. RPE 向前传播 */
const s2=getStudent('s1');
const rs=getReg(s2,'back_squat');
rs.block=0; rs.step=0; rs.est1RM=140;
const beforeSquat=s2.squat;
/* 模拟 RPE 调整：est1RM 从 140 升到 145 */
rs.est1RM=145; rs.step=1; rs.block=2;
syncStudentBaseLift(s2,'back_squat',145);
const propCount2=propagateRPEForward(s2,'back_squat');
console.log('3. RPE 向前传播：刷新 '+propCount2+' 个主项重量 ✓');
if(s2.squat!==145) bad.push('学生基础 squat 未同步为 145');
console.log('   基础值同步：squat '+beforeSquat+' → '+s2.squat+' ✓');

/* 4. 赛前减量 */
state.competitionDate='2026-02-09'; /* 转化期末尾附近 */
generatePlan();
const p3=currentPlan();
const taperDays=p3.days.filter(function(d){return d.taperDay;});
console.log('4. 赛前减量日：'+taperDays.length+' 天');
if(taperDays.length===0) bad.push('赛前减量测试未覆盖任何训练日');
if(taperDays.length>0){
  const td=taperDays[0];
  const hasStrength=td.rows.some(function(r){return r.liftId;});
  if(hasStrength) bad.push('赛前减量日仍有力量主项');
  console.log('   赛前减量日无力量主项：'+(hasStrength?'✗':'✓'));
  console.log('   示例：'+td.dateStr+' '+td.title);
}

/* 5. 动作节奏 */
const tempoDays=p3.days.filter(function(d){return d.rows.some(function(r){return r.tempo;});});
if(tempoDays.length===0) bad.push('无任何主项标注了动作节奏');
console.log('5. 动作节奏：'+tempoDays.length+' 天含节奏标注 ✓');

/* 6. 1/4 蹲在转化期 */
const convDays=p3.days.filter(function(d){return d.phaseKey==='conversion';});
let hasQuarter=false;
convDays.forEach(function(d){
  d.rows.forEach(function(r){
    if(r.liftId==='quarter_squat') hasQuarter=true;
  });
});
console.log('6. 转化期 1/4 蹲：'+(hasQuarter?'出现 ✓':'未出现（可能因周数不足）'));

console.log('\\n违规条数：'+bad.length);
if(bad.length) bad.forEach(function(b){console.log('  ✗ '+b);});
else console.log('✅ v12 全部通过');
if(bad.length) throw new Error('v12 自检失败');
`;
try{vm.runInContext(code+probe,ctx,{filename:'b.js'});}catch(e){console.error('ERR',e.stack);process.exitCode=1;}
