/* 自检：专项体能日独立成课 + AI 教练上下文 */
const fs=require('fs'),vm=require('vm'),path=require('path');
const dir=path.join(__dirname,'..');
function stubEl(){return{style:{},dataset:{},classList:{add(){},remove(){},toggle(){},contains(){return false}},children:[],innerHTML:'',textContent:'',value:'',className:'',disabled:false,addEventListener(){},appendChild(){},remove(){},querySelector(){return stubEl()},querySelectorAll(){return[]},setAttribute(){},getAttribute(){return null},focus(){},click(){}};}
const store={_d:{},getItem(k){return this._d[k]===undefined?null:this._d[k]},setItem(k,v){this._d[k]=String(v)},removeItem(k){delete this._d[k]}};
const document={querySelector(){return stubEl()},querySelectorAll(){return[]},createElement(){return stubEl()},addEventListener(){},body:stubEl(),documentElement:{style:{},scrollTop:0}};
const window={addEventListener(){},scrollY:0,scrollTo(){},localStorage:store};
const ctx={console,document,window,localStorage:store,setTimeout,clearTimeout,Date,Math,JSON,parseFloat,parseInt,isNaN,Array,Object,String,Number,Boolean,RegExp,Error};
ctx.globalThis=ctx;vm.createContext(ctx);
const code=fs.readFileSync(path.join(dir,'data.js'),'utf8')+'\n'+fs.readFileSync(path.join(dir,'app.js'),'utf8');
const probe=`
const bad=[];
const stu={id:'s1',name:'样例',gender:'male',height:190,weight:85,bodyfat:12,squat:140,deadlift:180,bench:100,clean:100,pushpress:80,jerk:110,vj:60,broad:240,sprint30:4.1,agility:11.5,pullup:12,plank:150,specialty:'篮球',position:'前锋',schedule:[]};
[3,4,5].forEach(function(days){
  [1,2,3].forEach(function(pw){
    const st2=JSON.parse(JSON.stringify(stu));
    state.students=[st2];state.selectedId='s1';state.available=EXERCISES.map(e=>e.id);state.equip=EQUIPMENTS.map(e=>e.id);
    const a=analyzeStudent(st2);const tpl=WEEK_TEMPLATES[days];const picked=pickCondDays(tpl,pw);
    const cfg={perWeek:pw,venue:'both',focus:'auto',metcon:'once',discrete:false,days:picked};const exp={};let wn=0;
    PHASE_ORDER.forEach(function(pk){
      for(let w=1;w<=state.phaseWeeks[pk];w++){
        wn++;const wip=w;
        tpl.forEach(function(slot,si){
          const d=Object.assign({},slot,{date:new Date(2026,0,5+(wn-1)*7+(slot.day-1)),condCfg:cfg,condIdx:picked.indexOf(slot.day)>=0?picked.indexOf(slot.day):null,metconDay:slot.day===tpl[tpl.length-1].day,deload:isDeloadWeek(pk,wip,state.phaseWeeks[pk],wn)});
          const day=buildDay(pk,wip,state.phaseWeeks[pk],d,st2,a,wn,wn-1,exp);
          const isCond = day.condOnly===true;
          if(isCond){
            const lifts=day.rows.filter(function(r){return r.liftId});
            const plyo=day.rows.filter(function(r){return r.kind==='plyo'||r.kind==='speed'});
            const aux=day.rows.filter(function(r){return r.kind==='aux'});
            const cond=day.rows.filter(function(r){return r.kind==='cond'});
            const core=day.rows.filter(function(r){return r.kind==='core'});
            if(lifts.length) bad.push(day.dateStr+' '+day.title+' 体能日含力量主项 '+lifts.length+' 个');
            if(plyo.length) bad.push(day.dateStr+' 体能日含增强式/速度 '+plyo.length+' 个');
            if(aux.length) bad.push(day.dateStr+' 体能日含辅助 '+aux.length+' 个');
            if(cond.length<2) bad.push(day.dateStr+' 体能日缺热身或主课');
            if(core.length<1) bad.push(day.dateStr+' 体能日无核心');
            if(day.rows.length>5) bad.push(day.dateStr+' 体能日动作过多：'+day.rows.length);
            if(day.emphasis!=='conditioning') bad.push(day.dateStr+' 体能日标签错误：'+day.emphasis);
          } else {
            if(day.rows.some(function(r){return r.kind==='cond'})) bad.push(day.dateStr+' 非体能日混入体能课行');
          }
        });
      }
    });
  });
});
console.log('体能日违规条数：'+bad.length);
bad.slice(0,10).forEach(function(b){console.log(' ✗',b)});
/* 抽样：打印一个体能日 */
const st3=JSON.parse(JSON.stringify(stu));
state.students=[st3];state.selectedId='s1';state.available=EXERCISES.map(e=>e.id);state.equip=EQUIPMENTS.map(e=>e.id);
const a3=analyzeStudent(st3);const tpl3=WEEK_TEMPLATES[4];const pk3=pickCondDays(tpl3,2);
const cfg3={perWeek:2,venue:'track',focus:'auto',metcon:'once',discrete:false,days:pk3};
tpl3.forEach(function(slot,si){
  if(pk3.indexOf(slot.day)<0) return;
  const d=Object.assign({},slot,{date:new Date(2026,0,5+slot.day-1),condCfg:cfg3,condIdx:0,metconDay:false,deload:false});
  const day=buildDay('speed',1,2,d,st3,a3,1,0,{});
  console.log('\\n【'+day.dateStr+' '+day.title+'】');
  day.rows.forEach(function(r){console.log('  ['+r.g+'] '+r.name+' | '+r.dose+' | '+r.intensity);});
});
/* AI 教练系统提示 */
state.plans=[{id:'p1',name:'测试计划',studentId:'s1',days:[{date:new Date(2099,0,1),dateStr:'2099-01-01',weekday:'周四',title:'下肢力量日',rows:[{name:'背蹲',dose:' 5 组 × 5 次',intensity:'77.5% · 107.5 kg'}]}]}];
state.currentPlanId='p1';
const sys=coachSysPrompt();
console.log('\\nAI 教练系统提示长度：'+sys.length+' 字符');
console.log('含普列平规则：'+/普列平/.test(sys)+'，含体能日分离：'+/独立成课/.test(sys)+'，含运动员档案：'+/当前运动员档案/.test(sys)+'，含计划：'+/背蹲/.test(sys));
if(!/当前运动员档案/.test(sys) || !/背蹲/.test(sys)) bad.push('AI 上下文缺失');
if(bad.length){throw new Error(bad.join(';'))}else{console.log('\\n✅ 体能日独立成课 + AI 教练上下文自检通过')}
`;
try{vm.runInContext(code+probe,ctx,{filename:'b.js'});}catch(e){console.error(e.stack);process.exit(1);}
