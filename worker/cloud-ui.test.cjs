const {test}=require('node:test');const assert=require('node:assert/strict');
const {harness}=require('../.workbuddy/test_harness.js');
const {IDBFactory}=require('fake-indexeddb');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('online startup ignores legacy browser data, reads cloud, and never uploads a blank default',async()=>{
 const source=harness();const remote=JSON.parse(source.run('JSON.stringify(defaultState())'));
 remote.coach.name='Cloud coach';remote.students=[{id:'cloud-athlete',name:'Cloud athlete'}];
 const legacy={...remote,coach:{name:'Legacy local'},students:[{id:'old',name:'Old local'}]};let writes=0;let received;
 const h=harness({storage:{basketball_snc_workbench_v2:JSON.stringify(legacy)},
  indexedDB:new IDBFactory(),
  location:{hostname:'physical-training.y6756428.workers.dev',reload(){}},
  navigator:{locks:{request:async(name,options,callback)=>callback({name})}},
  fetch:async(url,options={})=>{
   if(url==='/api/me')return Response.json({role:'editor'});
   if(url==='/api/state'&&options.method==='PUT'){writes++;received=JSON.parse(options.body);return Response.json({revision:1});}
   if(url==='/api/state')return Response.json({revision:0,state:remote});throw new Error('Unexpected request');
  }});
 for(let i=0;i<200&&h.run('state.coach.name')!=='Cloud coach';i++)await tick();
 await tick();assert.equal(h.run('state.coach.name'),'Cloud coach');assert.equal(h.run('state.students[0].id'),'cloud-athlete');assert.equal(writes,0);
 await h.run("state.coach.name='Updated cloud coach';saveStateNow();");await h.run('sharedSync.flush()');await tick();
 assert.equal(writes,1);assert.equal(received.revision,0);assert.equal(received.state.coach.name,'Updated cloud coach');
 assert.equal(h.run('sharedSync.record.pending'),null);
 assert.equal(JSON.parse(h.storage.basketball_snc_workbench_v2).coach.name,'Legacy local');
 h.run('sharedSync.storage.close()');
});

async function onlineHarness(options={}){
 const remote=JSON.parse(harness().run('JSON.stringify(defaultState())'));
 remote.coach.name='Cloud coach';let writes=0,received;
 const h=harness({indexedDB:new IDBFactory(),
  location:{hostname:'physical-training.y6756428.workers.dev',reload(){}},
  navigator:{locks:{request:async(name,opts,callback)=>callback({name})}},
  fetch:async(url,opts={})=>{
   if(url==='/api/me')return Response.json({role:'editor'});
   if(url==='/api/state'&&opts.method==='PUT'){writes++;received=JSON.parse(opts.body);return Response.json({revision:received.revision+1});}
   if(url==='/api/state')return Response.json({revision:0,state:remote});
   throw new Error('Unexpected request');
  },...options});
 for(let i=0;i<500&&h.run('state.coach.name')!=='Cloud coach';i++)await tick();
 assert.equal(h.run('state.coach.name'),'Cloud coach',h.get('#cloudLoadingMessage').textContent);
 return {h,get writes(){return writes;},get received(){return received;}};
}
test('online UI saves normally when localStorage rejects every write',async()=>{
 const t=await onlineHarness({localStorage:{getItem:()=>null,removeItem(){},setItem(){throw new DOMException('The quota has been exceeded.','QuotaExceededError');}}});
 const {h}=t;
 h.run("state.coach.name='Safari edit';");
 assert.equal(h.run('sharedSync.record.ack.coach.name'),'Cloud coach');
 await h.run("finishStateSave(function(){toast('durably saved','ok');});");
 await h.run('sharedSync.flush()');
 assert.equal(t.writes,1);assert.equal(t.received.state.coach.name,'Safari edit');
 assert.ok(h.get('#toastWrap').children.some(el=>el.textContent==='durably saved'));
 h.run('sharedSync.storage.close()');
});
test('async cache failure rolls back the UI, never uploads, and does not report success',async()=>{
 const t=await onlineHarness(),{h}=t;
 h.run("var originalWrite=sharedSync.storage.write.bind(sharedSync.storage);sharedSync.storage.write=()=>Promise.reject(new Error('storage full'));");
 const result=await h.run("var beforeEdit=JSON.stringify(state);state.coach.name='Failed edit';finishStateSave(function(){toast('false success','ok');},function(){state=JSON.parse(beforeEdit);});");
 assert.equal(result,false);assert.equal(h.run('state.coach.name'),'Cloud coach');assert.equal(t.writes,0);
 assert.ok(!h.get('#toastWrap').children.some(el=>el.textContent==='false success'));
 assert.match(h.get('#cloudSyncStatus').textContent,/本机保存失败/);
 await h.run('flushShared()');assert.match(h.get('#cloudSyncStatus').textContent,/本机保存失败/);
 h.run("sharedSync.storage.write=originalWrite;state.coach.name='Retry edit';");
 assert.equal(await h.run('saveStateNow()'),true);await h.run('sharedSync.flush()');
 assert.equal(t.writes,1);assert.equal(t.received.state.coach.name,'Retry edit');h.run('sharedSync.storage.close()');
});
test('startup can retry after a transient IndexedDB commit failure',async()=>{
 const factory=new IDBFactory();let fail=true;
 const failing={open(...args){const request=factory.open(...args);request.addEventListener('success',()=>{
  const db=request.result,transaction=db.transaction.bind(db);
  db.transaction=(names,mode)=>{if(fail&&mode==='readwrite')throw new DOMException('quota','QuotaExceededError');return transaction(names,mode);};
 });return request;}};
 const remote=JSON.parse(harness().run('JSON.stringify(defaultState())'));remote.coach.name='Recovered coach';
 const h=harness({indexedDB:failing,location:{hostname:'physical-training.y6756428.workers.dev',reload(){}},
  navigator:{locks:{request:async(name,opts,callback)=>callback({name})}},
  fetch:async(url)=>Response.json(url==='/api/me'?{role:'editor'}:{revision:21,state:remote})});
 for(let i=0;i<200&&!h.get('#cloudRetry').onclick;i++)await tick();
 assert.match(h.get('#cloudLoadingMessage').textContent,/本机缓存/);
 fail=false;await h.get('#cloudRetry').onclick();
 assert.equal(h.run('state.coach.name'),'Recovered coach');assert.equal(h.run('sharedSync.record.revision'),21);
 h.run('sharedSync.storage.close()');
});

test('online JSON import refuses to read a file or replace shared data',async()=>{
 const t=await onlineHarness(),{h}=t;
 h.run("var beforeImport=JSON.stringify(state);FileReader=class{constructor(){throw new Error('must not read online import');}};");
 h.run('importBackup({size:10,content:JSON.stringify(defaultState())});');
 assert.equal(h.run('JSON.stringify(state)'),h.run('beforeImport'));
 assert.equal(t.writes,0);
 assert.ok(h.get('#toastWrap').children.some(el=>el.textContent.includes('恢复历史备份')));
 h.run('sharedSync.storage.close()');
});

test('manual backup waits for debounced edits to reach cloud and refuses a failed local save',async()=>{
 const remote=JSON.parse(harness().run('JSON.stringify(defaultState())'));remote.coach.name='Cloud coach';
 const calls=[];let uploadedName;
 const t=await onlineHarness({fetch:async(url,opts={})=>{
  if(url==='/api/me')return Response.json({role:'owner'});
  if(url==='/api/state'&&opts.method==='PUT'){
   calls.push('save');const body=JSON.parse(opts.body);uploadedName=body.state.coach.name;
   return Response.json({revision:body.revision+1});
  }
  if(url==='/api/state')return Response.json({revision:0,state:remote});
  if(url==='/api/backups'&&opts.method==='POST'){calls.push('backup');return Response.json({exported_at:'2026-11-27T12:00:00Z'});}
  if(url==='/api/backups')return Response.json([{success:true,created_at:'2026-11-26T12:00:00Z'}]);
  throw new Error('Unexpected request');
 }}),{h}=t;
 await h.run('showBackupControl()');
 h.run("state.coach.name='Edit before backup';saveState();");
 await h.get('#cloudBackupNow').onclick();
 assert.deepEqual(calls,['save','backup']);assert.equal(uploadedName,'Edit before backup');
 assert.match(h.get('#cloudBackupStatus').textContent,/完整性校验/);
 h.run("sharedSync.storage.write=()=>Promise.reject(new Error('storage full'));state.coach.name='Uncommitted edit';saveState();");
 await h.get('#cloudBackupNow').onclick();
 assert.deepEqual(calls,['save','backup']);
 assert.match(h.get('#cloudBackupStatus').textContent,/本机保存失败/);
 assert.equal(h.get('#cloudBackupNow').disabled,false);
 h.run('sharedSync.storage.close()');
});

test('editors can see sync status without requesting owner-only backup history',async()=>{
 const {h}=await onlineHarness();
 await h.run('showBackupControl()');
 assert.equal(h.get('#cloudBackupNow').hidden,true);
 assert.equal(h.get('#cloudBackupRefresh').hidden,true);
 assert.match(h.get('#cloudBackupStatus').textContent,/仅维护者/);
 assert.match(h.get('#cloudSyncStatus').textContent,/已同步/);
 h.run('sharedSync.storage.close()');
});
