/* 自检：奥举板块规则
   node check_oly.js
   规则：① 奥举只在「功率（奥举）」组，且在绝对力量/辅助之前
        ② 奥举行只能出现在主项（liftId），不得进辅助/核心
        ③ 每组次数 ≤5，群聚组按 5 次均分
        ④ 单日奥举动作 ≤5 个 */
const fs=require('fs'), vm=require('vm'), path=require('path');
const dir=path.join(__dirname,'..');

/* ---- 最小 DOM / storage stub ---- */
function stubEl(){
  const el={
    style:{}, dataset:{}, classList:{add(){},remove(){},toggle(){},contains(){return false}},
    children:[], innerHTML:'', textContent:'', value:'', className:'', disabled:false,
    addEventListener(){}, removeEventListener(){}, appendChild(){}, removeChild(){}, remove(){},
    querySelector(){ return stubEl(); }, querySelectorAll(){ return []; },
    setAttribute(){}, getAttribute(){ return null; }, focus(){}, click(){}, insertBefore(){}
  };
  return el;
}
const store={
  _d:{}, getItem(k){ return this._d[k]===undefined?null:this._d[k]; },
  setItem(k,v){ this._d[k]=String(v); }, removeItem(k){ delete this._d[k]; }
};
const document={
  querySelector(){ return stubEl(); },
  querySelectorAll(){ return []; },
  createElement(){ return stubEl(); },
  addEventListener(){}, body:stubEl(), documentElement:{style:{},scrollTop:0},
  getElementById(){ return stubEl(); }
};
const window={ addEventListener(){}, scrollY:0, scrollTo(){}, localStorage:store, document:document,
  matchMedia(){ return {matches:false, addEventListener(){}}; }, setTimeout:setTimeout };
const ctx={ console, document, window, localStorage:store, setTimeout, clearTimeout,
  Date, Math, JSON, parseFloat, parseInt, isNaN, Array, Object, String, Number, Boolean, RegExp, Error };
ctx.globalThis=ctx;
vm.createContext(ctx);

const code = fs.readFileSync(path.join(dir,'data.js'),'utf8')+'\n'+
             fs.readFileSync(path.join(dir,'app.js'),'utf8');
const checker = `
/* ===== 构造学生与参数 ===== */
const stu={ id:'s1', name:'自检', gender:'male', height:190, weight:85, bodyfat:12,
  squat:140, deadlift:180, bench:100, clean:100, pushpress:80, jerk:110,
  vj:60, broad:240, sprint30:4.1, agility:11.5, pullup:12, plank:150,
  specialty:'篮球', position:'前锋', level:'中级',
  schedule:[{day:'周二',content:'球队训练',minutes:120,level:'中'}] };
state.students=[stu]; state.selectedId='s1';
state.available=EXERCISES.map(function(e){ return e.id; });
state.equip=EQUIPMENTS.map(function(e){ return e.id; });
const analysis=analyzeStudent(stu);
const rules=[];
function bad(d,msg){ rules.push(d.dateStr+' '+d.title+' → '+msg); }

const tpls=[3,4,5];
let totalDays=0, olyDays=0, olyRows=0;
tpls.forEach(function(sd){
  [2,3].forEach(function(perWeek){
    const tpl=WEEK_TEMPLATES[sd];
    const picked=pickCondDays(tpl,perWeek);
    const cfg={perWeek:perWeek,venue:'both',focus:'auto',metcon:'once',discrete:false,days:picked};
    const exposure={};
    let weekNo=1;
    PHASE_ORDER.forEach(function(pk){
      const n=state.phaseWeeks[pk];
      for(let w=1;w<=n;w++){
        const dl=isDeloadWeek(pk,w,n,weekNo);
        tpl.forEach(function(slot,si){
          const d=Object.assign({},slot,{
            date:new Date(2026,0,5+(weekNo-1)*7+(slot.day-1)),
            condCfg:cfg, condIdx:picked.indexOf(slot.day)>=0?picked.indexOf(slot.day):null,
            metconDay:slot.day===tpl[tpl.length-1].day, deload:dl });
          const day=buildDay(pk,w,n,d,stu,analysis,weekNo,w-1,exposure);
          totalDays++;
          const rows=day.rows;
          const oly=rows.filter(function(r){ return isOlyEx(getEx(r.liftId||'')) || isOlyKey(r.liftId); });
          const olyByName=rows.filter(function(r){ return isOlyEx(EXERCISES.find(function(e){ return e.name===r.name; })); });
          if(olyByName.length){ olyDays++; olyRows+=olyByName.length; }
          /* ① 分组正确 */
          olyByName.forEach(function(r){
            if(r.g!=='功率（奥举）') bad(day,'奥举动作「'+r.name+'」出现在「'+r.g+'」组');
            if(!r.liftId) bad(day,'奥举动作「'+r.name+'」不是主项');
          });
          /* ② 顺序：功率 < 绝对力量 < 辅助 */
          const gi=function(n){ return rows.findIndex(function(r){ return r.g===n; }); };
          const pIdx=gi('功率（奥举）'), sIdx=gi('绝对力量'), aIdx=gi('辅助力量');
          if(pIdx>=0&&sIdx>=0&&pIdx>sIdx) bad(day,'功率排在绝对力量之后');
          if(sIdx>=0&&aIdx>=0&&sIdx>aIdx) bad(day,'绝对力量排在辅助之后');
          /* ③ 单次课只有两种合法形态：群聚 1×15（每个 1 次，间歇 15–30 s）/ 传统 3×3 或 3×5 */
          oly.forEach(function(r){
            if(!r.struct) { bad(day,'奥举行缺少组次结构：'+r.name); return; }
            const st=r.struct;
            if(st.type==='cluster'){
              if(st.sets!==1 || st.segments*st.reps!==15 || st.reps!==1)
                bad(day,'奥举群聚组不是 1×15：'+JSON.stringify({sets:st.sets,segments:st.segments,reps:st.reps}));
              if(!/15–30/.test(String(r.rest||'')) && !/15–30/.test(String(st.restText||'')))
                bad(day,'奥举群聚组间歇未写 15–30 s：'+(r.rest||''));
            }else{
              if(st.sets!==3) bad(day,'奥举传统组组数不是 3：'+st.sets);
              if([3,5].indexOf(st.reps)<0) bad(day,'奥举传统组次数不是 3 或 5：'+st.reps);
              if((st.plus||0)>0) bad(day,'奥举传统组不应带 5+ 追加次数');
            }
            if(!/1 组 × 15|3 组 × (3|5) 次/.test(String(r.dose||''))) bad(day,'奥举剂量文案异常：'+r.dose);
          });
          /* ④ 单日奥举个数 ≤5 */
          if(oly.length>5) bad(day,'单日奥举动作 '+oly.length+' 个 > 5');
          /* ⑤ 奥举不得做辅助/核心 */
          rows.forEach(function(r){
            if(r.liftId) return;
            const ex=EXERCISES.find(function(e){ return e.name===r.name; });
            if(ex && isOlyEx(ex)) bad(day,'奥举「'+r.name+'」被排进非主项行（'+r.g+'）');
            if(r.alt){ (r.alt.down||[]).concat(r.alt.up||[]).forEach(function(nm){
              const a=EXERCISES.find(function(e){ return e.name===nm; });
              if(a && isOlyEx(a) && r.g!=='功率（奥举）') bad(day,'非主项行的升降阶引用了奥举动作「'+nm+'」');
            }); }
          });
        });
        weekNo++;
      }
    });
  });
});
console.log('训练日总数：'+totalDays+'，含奥举日：'+olyDays+'，奥举行数：'+olyRows);
console.log('违规条数：'+rules.length);
rules.slice(0,40).forEach(function(r){ console.log('  ✗ '+r); });
if(!rules.length) console.log('✅ 奥举规则全部通过');
if(rules.length) throw new Error('自检未通过');
`;
try{
  vm.runInContext(code+checker, ctx, {filename:'bundle.js'});
}catch(e){
  console.error('运行失败：', e && e.stack || e);
  process.exit(1);
}
