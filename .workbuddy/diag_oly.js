/* 诊断：奥举三主项在计划中的出现情况
   node diag_oly.js */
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
const stu={ id:'s1', name:'自检', gender:'male', height:190, weight:85, bodyfat:12,
  squat:140, deadlift:180, bench:100, clean:100, pushpress:80, jerk:110,
  vj:60, broad:240, sprint30:4.1, agility:11.5, pullup:12, plank:150,
  specialty:'篮球', position:'前锋', level:'中级',
  schedule:[{day:'周二',content:'球队训练',minutes:120,level:'中'}] };
state.students=[stu]; state.selectedId='s1';
state.available=EXERCISES.map(function(e){ return e.id; });
state.equip=EQUIPMENTS.map(function(e){ return e.id; });
const analysis=analyzeStudent(stu);
const BIG3=['power_clean','push_press_behind_neck','split_jerk'];
const cnt={}; BIG3.forEach(function(k){ cnt[k]=0; });
const olyAll={};
const sample=[];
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
        tpl.forEach(function(slot){
          const d=Object.assign({},slot,{
            date:new Date(2026,0,5+(weekNo-1)*7+(slot.day-1)),
            condCfg:cfg, condIdx:picked.indexOf(slot.day)>=0?picked.indexOf(slot.day):null,
            metconDay:slot.day===tpl[tpl.length-1].day, deload:dl });
          const day=buildDay(pk,w,n,d,stu,analysis,weekNo,w-1,exposure);
          const olyRows=day.rows.filter(function(r){ return r.liftId && isOlyKey(r.liftId); });
          olyRows.forEach(function(r){ olyAll[r.liftId]=(olyAll[r.liftId]||0)+1; });
          if(sd===4 && w<=2 && perWeek===2){
            sample.push('第'+weekNo+'周 '+slot.type.padEnd(7)+' '+day.title+' → 主项：'+
              day.rows.filter(function(r){return r.liftId;}).map(function(r){return r.name+'('+r.dose+')';}).join(' / '));
          }
        });
        weekNo++;
      }
    });
  });
});
console.log('=== 奥举主项在各模板下出现总次数 ===');
Object.keys(olyAll).forEach(function(k){ console.log('  '+exName(k)+' ('+k+')：'+olyAll[k]); });
console.log('');
console.log('=== 三大必练奥举是否都出现 ===');
BIG3.forEach(function(k){ console.log('  '+(olyAll[k]?'✓':'✗')+' '+exName(k)+'：'+(olyAll[k]||0)+' 次'); });
console.log('');
console.log('=== 4天模板 前2周样本 ===');
sample.forEach(function(s){ console.log('  '+s); });
`;
try{ vm.runInContext(code+checker, ctx, {filename:'bundle.js'}); }
catch(e){ console.error('运行失败：', e && e.stack || e); process.exit(1); }
