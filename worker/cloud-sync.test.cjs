const {test}=require('node:test');const assert=require('node:assert/strict');
const {TrainingSync}=require('../cloud-sync.js');
const storage=()=>{const values=new Map();return{getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v)}};
test('ambiguous network success survives restart and retries the exact idempotency key',async()=>{
 const cache=storage();let request;let calls=0;
 const send=async(method,body)=>{assert.equal(method,'PUT');calls++;if(!request)request=structuredClone(body);else assert.deepEqual(body,request);if(calls===1)throw new Error('lost response');return{revision:1};};
 let sync=new TrainingSync(cache,'state',send,()=>crypto.randomUUID());sync.draft({students:[{id:'a'}],plans:[]});
 await assert.rejects(()=>sync.flush());sync=new TrainingSync(cache,'state',send,()=>crypto.randomUUID());await sync.flush();assert.equal(sync.record.pending,null);assert.equal(sync.record.revision,1);
});
test('edits made during a save follow in a second request; stale writers freeze',async()=>{
 const cache=storage();let release;const barrier=new Promise(r=>release=r);let calls=0;
 const sync=new TrainingSync(cache,'state',async(method,body)=>{calls++;if(calls===1)await barrier;return{revision:body.revision+1}},()=>crypto.randomUUID());
 sync.draft({value:'first'});const saving=sync.flush();sync.draft({value:'second'});release();await saving;
 assert.equal(calls,2);assert.equal(sync.record.ack.value,'second');assert.equal(sync.record.revision,2);
 const stale=new TrainingSync(cache,'state',async()=>({conflict:true}),()=>crypto.randomUUID());stale.draft({value:'local'});await stale.flush();assert.equal(stale.record.conflict,true);assert.equal(stale.record.draft.value,'local');
 await stale.flush();assert.equal(stale.record.pending.state.value,'local');
});
test('storage quota failure does not report a durable save',()=>{
 const sync=new TrainingSync({getItem:()=>null,setItem:()=>{throw new Error('quota')}},'state',()=>{},()=>crypto.randomUUID());
 assert.throws(()=>sync.draft({value:'must not claim saved'}));assert.equal(sync.record.pending,null);
});
