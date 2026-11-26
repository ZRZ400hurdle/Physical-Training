const {test}=require('node:test');
const assert=require('node:assert/strict');
const {IDBFactory}=require('fake-indexeddb');
const {TrainingSync,TrainingIndexedDB}=require('../cloud-sync.js');
const KEY='physical_training_cloud_v1';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function legacy(raw=null){
 const values=new Map(raw?[[KEY,raw]]:[]);const removed=[];
 return {getItem:k=>values.get(k)||null,setItem(){throw new DOMException('The quota has been exceeded.','QuotaExceededError');},
  removeItem(k){removed.push(k);values.delete(k);},values,removed};
}
test('a full Web Storage quota cannot block a >5 MiB cloud document or its offline outbox',async()=>{
 const factory=new IDBFactory(),old=legacy();
 const cache=await TrainingIndexedDB.open(factory,old,KEY);
 const state={students:[{id:'a'},{id:'b'}],plans:[{id:'large',notes:'x'.repeat(6*1024*1024)}]};
 let saved,rev=21;
 let sync=new TrainingSync(cache,KEY,async(method,body)=>{
  if(method==='GET')return{revision:rev,state};saved=body;return{revision:++rev};
 },()=>crypto.randomUUID());
 await sync.read();
 assert.ok(cache.getItem(KEY).length<JSON.stringify(state).length+256,'confirmed state is persisted only once');
 sync.send=async()=>{throw new Error('offline');};
 await sync.draft({...state,note:'offline edit'});
 await assert.rejects(sync.flush(),/offline/);
 const receipt=sync.record.pending.request_id;
 cache.close();
 const reopened=await TrainingIndexedDB.open(factory,old,KEY);
 sync=new TrainingSync(reopened,KEY,async(method,body)=>{saved=body;return{revision:22};},()=>crypto.randomUUID());
 await sync.flush();assert.equal(saved.request_id,receipt);assert.equal(saved.state.note,'offline edit');
 assert.equal(sync.record.revision,22);assert.equal(sync.record.pending,null);assert.equal(old.values.size,0);
 reopened.close();
});
test('migration commits the exact pending receipt before removing the old queue',async()=>{
 const pending={revision:7,request_id:crypto.randomUUID(),state:{name:'unsynced'}};
 const raw=JSON.stringify({revision:7,draft:pending.state,ack:{name:'old'},pending,conflict:false});
 const old=legacy(raw),factory=new IDBFactory();
 const cache=await TrainingIndexedDB.open(factory,old,KEY);
 assert.deepEqual(old.removed,[KEY]);
 let received;
 const sync=new TrainingSync(cache,KEY,async(method,body)=>{received=body;return{revision:8};},()=>crypto.randomUUID());
 await sync.flush();assert.deepEqual(received,pending);cache.close();
 const reopened=await TrainingIndexedDB.open(factory,old,KEY);
 assert.equal(new TrainingSync(reopened,KEY,()=>{},()=>{}).record.revision,8);reopened.close();
});
test('a failed migration retains the original Web Storage queue',async()=>{
 const factory=new IDBFactory(),old=legacy(JSON.stringify({revision:0,draft:null,ack:null,pending:null,conflict:false}));
 const failing={open(...args){
  const request=factory.open(...args);request.addEventListener('success',()=>{
   const db=request.result,transaction=db.transaction.bind(db);
   db.transaction=(names,mode)=>{if(mode==='readwrite')throw new DOMException('quota','QuotaExceededError');return transaction(names,mode);};
  });return request;
 }};
 await assert.rejects(TrainingIndexedDB.open(failing,old,KEY),{name:'QuotaExceededError'});
 assert.ok(old.getItem(KEY));assert.deepEqual(old.removed,[]);
});
test('uploads and success acknowledgements wait for IndexedDB transaction completion',async()=>{
 let release,committed=false,calls=0,writes=0;
 const barrier=new Promise(resolve=>{release=()=>{committed=true;resolve();};});
 const cache={getItem:()=>null,setItem:()=>++writes===1?barrier:Promise.resolve()};
 const sync=new TrainingSync(cache,KEY,async(method,body)=>{assert.ok(committed);calls++;return{revision:body.revision+1};},()=>crypto.randomUUID());
 const draft=sync.draft({value:'durable'}),sending=sync.flush();
 await tick();assert.equal(calls,0);assert.equal(sync.writing,1);
 release();await draft;await sending;assert.equal(calls,1);assert.equal(sync.writing,0);
});
test('a failed acknowledgement commit retains the original receipt for retry after restart',async()=>{
 const values=new Map();let fail=false,first;
 const cache={getItem:k=>values.get(k)||null,setItem:(k,v)=>fail?Promise.reject(new DOMException('quota','QuotaExceededError')):Promise.resolve(values.set(k,v))};
 let sync=new TrainingSync(cache,KEY,async(method,body)=>{first=structuredClone(body);fail=true;return{revision:1};},()=>crypto.randomUUID());
 await sync.draft({value:'keep me'});await assert.rejects(sync.flush());
 assert.equal(sync.record.pending.request_id,first.request_id);assert.equal(sync.record.revision,0);
 fail=false;
 sync=new TrainingSync(cache,KEY,async(method,body)=>{assert.deepEqual(body,first);return{revision:1};},()=>crypto.randomUUID());
 await sync.flush();assert.equal(sync.record.revision,1);assert.equal(sync.record.pending,null);
});
