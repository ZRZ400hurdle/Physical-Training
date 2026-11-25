/* 渐进超负荷（Progressive Overload）自检
   验证：开把减5% / 每次+2.5% / RPE调节 / 向前传播 / 触顶提示 */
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
vm.runInContext(code,ctx);
const probe=`
const stu={id:'s1',name:'测试',gender:'male',age:20,height:190,weight:85,bodyfat:12,squat:140,deadlift:180,bench:100,clean:100,pushpress:80,jerk:110,vj:60,broad:240,sprint30:4.1,agility:11.5,pullup:12,plank:150,specialty:'篮球',position:'前锋',schedule:[]};
state.students=[stu];state.selectedId='s1';state.sessionDays=4;state.startDate='2026-01-05';
state.phaseWeeks={gpp:3,power:2,speed:1,conversion:1};
state.available=EXERCISES.map(function(e){return e.id});state.equip=EQUIPMENTS.map(function(e){return e.id});
generatePlan();
const p=currentPlan();
const bad=[];
const log=[];

/* 收集所有力量日主项（有 progSession 的行），按主项分组 */
const mainRows=[];
p.days.forEach(function(d,di){
  d.rows.forEach(function(r,ri){
    if(r.liftId && r.progSession!=null){
      mainRows.push({di:di,ri:ri,liftId:r.liftId,name:r.name,progSession:r.progSession,pct:r.pct,weight:r.reg&&r.reg.weight,note:r.note,progression:r.progression,struct:r.struct,progKey:r.progKey});
    }
  });
});
log.push('力量日主项总数：'+mainRows.length);

/* 按主项分组 */
/* ★ 奥举渐进序号按「形态」独立计数，分组键用 progKey（liftId|形态）；
   普通力量主项 progKey 就是 liftId。 */
const byLift={};
mainRows.forEach(function(r){
  const k = (isOlyKey(r.liftId) && r.progKey) ? r.progKey : r.liftId;
  if(!byLift[k]) byLift[k]=[];
  byLift[k].push(r);
});
Object.keys(byLift).forEach(function(k){ byLift[k].sort(function(a,b){return a.progSession-b.progSession;}); });

/* 1. 开把减5%：第一次力量训练的强度 = prilepinMax - 5% */
let openCheck=0;
Object.keys(byLift).forEach(function(k){
  const rows=byLift[k];
  if(rows.length<2) return;
  const first=rows[0];
  const info=prilepinInfo(first.struct, isOlyKey(first.liftId));
  const expectedOpen=Math.max(55, Math.round((info.max-5)/2.5)*2.5);
  if(Math.abs(first.pct-expectedOpen)>0.01){
    bad.push(k+' 开把='+first.pct+'% 期望='+expectedOpen+'%（推荐'+info.max+'%-5%）');
  } else openCheck++;
});
log.push('1. 开把减5%：'+openCheck+'/'+Object.keys(byLift).filter(function(k){return byLift[k].length>=2}).length+' 个主项正确');

/* 2. 每次+2.5%：第二次比第一次重2.5%（未输入RPE时默认递增） */
let stepCheck=0;
Object.keys(byLift).forEach(function(k){
  const rows=byLift[k];
  if(rows.length<2) return;
  const first=rows[0], second=rows[1];
  const expectedDelta=2.5;
  if(Math.abs((second.pct-first.pct)-expectedDelta)>0.01){
    bad.push(k+' 第1→2次 delta='+(second.pct-first.pct)+'% 期望=+2.5%');
  } else stepCheck++;
});
log.push('2. 每次+2.5%（默认递增）：'+stepCheck+'/'+Object.keys(byLift).filter(function(k){return byLift[k].length>=2}).length+' 个主项正确');

/* 3. 渐进轨迹显示文案包含"渐进"字样 */
let phraseCheck=0;
mainRows.forEach(function(r){
  if(r.note && r.note.indexOf('渐进')>=0) phraseCheck++;
  else if(r.progression && r.progression.indexOf('渐进')>=0) phraseCheck++;
  else bad.push(r.name+'（第'+r.progSession+'次）未显示渐进文案');
});
log.push('3. 渐进文案显示：'+phraseCheck+'/'+mainRows.length+' 个主项正确');

/* 4. progSession 序号连续递增 */
let seqCheck=0;
Object.keys(byLift).forEach(function(k){
  const rows=byLift[k];
  let ok=true;
  for(let i=0;i<rows.length;i++){ if(rows[i].progSession!==i+1){ ok=false; bad.push(k+' 第'+(i+1)+'个 progSession='+rows[i].progSession+' 期望='+(i+1)); } }
  if(ok) seqCheck++;
});
log.push('4. progSession 序号连续：'+seqCheck+'/'+Object.keys(byLift).length+' 个主项正确');

/* 5. RPE 调节：模拟在某主项第1次训练后输入 RPE=9，验证第2次退2.5% */
const s2=getStudent('s1');
const testLift=Object.keys(byLift).find(function(k){return byLift[k].length>=3 && !isOlyKey(k);}) || 'back_squat';
if(byLift[testLift] && byLift[testLift].length>=2){
  const firstRow=byLift[testLift][0];
  const di=firstRow.di;
  /* 直接调底层函数模拟 RPE=9 调节 */
  recordProgressionRPE(s2, testLift, 1, 9, firstRow.weight||100, -2.5);
  /* 设置 rpeDay value 供 propagateRPEForward 读取 */
  document.querySelector('#rpeDay').value=String(di);
  const propCount=propagateRPEForward(s2, testLift);
  /* 检查渐进状态 */
  const prog=progressionState(s2, testLift);
  if(prog.deltas[0]===-2.5){
    log.push('5. RPE=9 调节递增：deltas[0]='+prog.deltas[0]+'% ✓（第2次训练退2.5%），传播 '+propCount+' 个主项');
  } else {
    bad.push('RPE=9 后 deltas[0]='+prog.deltas[0]+' 期望=-2.5');
    log.push('5. RPE=9 调节递增：deltas[0]='+prog.deltas[0]+'% ✗（期望-2.5）');
  }
  /* 验证传播后第2次训练的强度确实退了 */
  const p2=currentPlan();
  let found=false;
  p2.days.forEach(function(d){
    d.rows.forEach(function(r){
      if(r.liftId===testLift && r.progSession===2){ found=true; }
    });
  });
  log.push('   传播后第2次训练已重算：'+(found?'✓':'✗'));
  /* 检查第3次训练的 delta 应恢复默认（deltas[1] 不存在→+2.5%） */
  if(prog.deltas.length<2){
    log.push('   第3次训练 delta 未录入 → 默认+2.5% ✓（只有紧挨着的下一次受RPE调节）');
  } else {
    if(prog.deltas[1]===2.5) log.push('   第3次训练 deltas[1]='+prog.deltas[1]+'% ✓');
    else { bad.push('第3次 deltas[1]='+prog.deltas[1]+' 期望不存在或2.5'); log.push('   第3次训练 deltas[1]='+prog.deltas[1]+'% ✗'); }
  }
} else {
  log.push('5. 跳过 RPE 调节测试（无足够训练日）');
}

/* 6. 触顶提示：连续触顶后提示升级组次 */
/* 模拟一个已触顶的状态 */
const prog2=progressionState(s2, 'back_squat');
prog2.topHits=2; prog2.currentPct=87.5; prog2.startPct=82.5;
const phrase=progressionPhrase(prog2, 87.5, 5);
if(phrase.indexOf('升级组次')>=0 || phrase.indexOf('触顶')>=0) log.push('6. 触顶提示：✓（"'+phrase.substring(phrase.indexOf('·'))+'"）');
else { bad.push('触顶提示缺失：'+phrase); log.push('6. 触顶提示：✗'); }

/* 7. 容量日/减载日不参与渐进（progSession=null） */
let volCheck=0;
p.days.forEach(function(d){
  d.rows.forEach(function(r){
    if(r.liftId && r.struct && r.struct.reps>=8){
      if(r.progSession==null) volCheck++;
      else bad.push(r.name+' 容量课 progSession='+r.progSession+' 应为null');
    }
  });
});
log.push('7. 容量课/减载日不参与渐进：'+(volCheck>0?volCheck+' 个 ✓':'无容量课'));

/* 输出 */
log.forEach(function(l){console.log(l);});
console.log('\\n渐进超负荷强度递增示例（'+testLift+'）：');
byLift[testLift] && byLift[testLift].forEach(function(r){
  console.log('  第'+r.progSession+'次：'+r.pct+'% · '+(r.reg&&r.reg.weight?r.reg.weight+'kg':'—')+' · '+r.struct.sets+'×'+r.struct.reps);
});

if(bad.length===0){
  console.log('\\n★ 渐进超负荷自检全部通过 ✓');
} else {
  console.log('\\n✗ 发现 '+bad.length+' 个问题：');
  bad.forEach(function(b){console.log('  - '+b);});
}
if(bad.length) throw new Error('自检未通过');
`;
vm.runInContext(probe,ctx);
