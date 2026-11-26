const {test}=require('node:test');const assert=require('node:assert/strict');
const {harness}=require('../.workbuddy/test_harness.js');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('online startup ignores legacy browser data, reads cloud, and never uploads a blank default',async()=>{
 const source=harness();const remote=JSON.parse(source.run('JSON.stringify(defaultState())'));
 remote.coach.name='Cloud coach';remote.students=[{id:'cloud-athlete',name:'Cloud athlete'}];
 const legacy={...remote,coach:{name:'Legacy local'},students:[{id:'old',name:'Old local'}]};let writes=0;let received;
 const h=harness({storage:{basketball_snc_workbench_v2:JSON.stringify(legacy)},
  location:{hostname:'physical-training.y6756428.workers.dev',reload(){}},
  navigator:{locks:{request:async(name,options,callback)=>callback({name})}},
  fetch:async(url,options={})=>{
   if(url==='/api/me')return Response.json({role:'editor'});
   if(url==='/api/state'&&options.method==='PUT'){writes++;received=JSON.parse(options.body);return Response.json({revision:1});}
   if(url==='/api/state')return Response.json({revision:0,state:remote});throw new Error('Unexpected request');
  }});
 await tick();assert.equal(h.run('state.coach.name'),'Cloud coach');assert.equal(h.run('state.students[0].id'),'cloud-athlete');assert.equal(writes,0);
 h.run("state.coach.name='Updated cloud coach';saveStateNow();");await tick();
 assert.equal(writes,1);assert.equal(received.revision,0);assert.equal(received.state.coach.name,'Updated cloud coach');
 assert.equal(h.run('sharedSync.record.pending'),null);
 assert.equal(JSON.parse(h.storage.basketball_snc_workbench_v2).coach.name,'Legacy local');
});
