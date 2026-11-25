/* 界面联动自检：运动员在单次课里切换奥举形态 / 改组次，强度与重量必须按普列平重算 */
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
state.phaseWeeks={gpp:2,power:4,speed:3,conversion:3};
state.available=EXERCISES.map(function(e){return e.id}); state.equip=EQUIPMENTS.map(function(e){return e.id});
/* 先造一个高阶回归状态：把阶梯推到第 5 档 */
stu.regState={};
generatePlan();
const p=currentPlan();
/* 找一个奥举日（取最靠后的，强度最高） */
let di=-1,ri=-1;
p.days.forEach(function(d,i){
  d.rows.forEach(function(r,j){ if(r.olySwitch){ di=i; ri=j; } });
});
if(di<0){ console.log('✗ 没找到奥举日'); }
else{
  const r0=p.days[di].rows[ri];
  console.log('奥举日：'+p.days[di].dateStr+' '+r0.name+' | 基准 '+r0.basePct+'% | 默认 '+olyPresetKey(r0.struct)+' → '+r0.intensity);
  ['cluster15','trad3','trad5'].forEach(function(k){
    setOlyPreset(di,ri,k);
    const r=currentPlan().days[di].rows[ri];
    console.log('  切 '+k.padEnd(10)+' → '+r.dose.padEnd(42)+' '+r.intensity+'  (pct '+r.pct+'%)');
  });
}
/* 力量项：把某天深蹲改成 3×5 / 3×3 / 3×2，看强度变化 */
let found=null;
p.days.forEach(function(d,i){
  d.rows.forEach(function(r,j){
    if(!found && r.liftId && !r.olySwitch && /深蹲|卧推|硬拉/.test(r.name) && r.basePct>=85) found={i:i,j:j};
  });
});
if(found){
  const day=p.days[found.i], row=day.rows[found.j];
  console.log('\\n'+row.name+' 基准 '+row.basePct+'%（'+day.dateStr+'）');
  [[3,5],[4,5],[3,3],[4,4],[3,2],[2,2]].forEach(function(c){
    row.struct={type:'traditional',sets:c[0],reps:c[1],plus:0,segments:1,intraRest:0};
    row.dose=doseText(row.struct);
    refreshMainLoad(row);
    console.log('  '+c[0]+'×'+c[1]+' ('+(c[0]*c[1])+' 次) → '+row.pct+'% | '+row.intensity);
  });
}
/* 弹窗保存后是否重算 */
if(found){
  openStructModal(found.i);
  const trs=document.querySelector('#structBody');
  console.log('\\n弹窗渲染长度：'+trs.innerHTML.length);
}
/* 卡片的提示文案 */
const html=document.querySelector('#planPreview').innerHTML;
console.log('卡片含普列平说明：'+/普列平表/.test(html));
`;
try{ vm.runInContext(code+probe,ctx,{filename:'pl_ui.js'}); }
catch(e){ console.error('ERR', e.stack); process.exit(1); }
