/* Durable shared-document outbox. Online storage uses IndexedDB, not Web Storage. */
(function(root){
'use strict';
const EMPTY=()=>({revision:0,draft:null,ack:null,pending:null,conflict:false});
const copy=value=>JSON.parse(JSON.stringify(value));
const same=(a,b)=>a===b||JSON.stringify(a)===JSON.stringify(b);
function unpack(raw){
  if(!raw)return EMPTY();
  const record=JSON.parse(raw);
  if(record.format===2){
    record.ack=record.pending?null:record.draft;
    if(record.pendingUsesDraft)record.pending.state=record.draft;
    delete record.format;delete record.pendingUsesDraft;
  }
  if(!Number.isSafeInteger(record.revision)||record.revision<0)throw new Error('invalid_cached_revision');
  return record;
}
function pack(record){
  // A confirmed document needs one copy. Preserve a second snapshot only for in-flight edits.
  const usesDraft=!!record.pending&&same(record.pending.state,record.draft);
  return JSON.stringify({format:2,revision:record.revision,draft:record.draft,conflict:record.conflict,
    pending:record.pending?(usesDraft?{revision:record.pending.revision,request_id:record.pending.request_id}:record.pending):null,
    pendingUsesDraft:usesDraft});
}
class TrainingIndexedDB {
  constructor(db,key,value){this.db=db;this.key=key;this.value=value;}
  static async open(factory,legacy,key){
    if(!factory)throw new Error('indexeddb_unavailable');
    const db=await new Promise((resolve,reject)=>{
      const request=factory.open('physical-training-sync',1);
      request.onupgradeneeded=()=>request.result.createObjectStore('records');
      request.onerror=()=>reject(request.error);
      request.onblocked=()=>reject(new Error('indexeddb_blocked'));
      request.onsuccess=()=>resolve(request.result);
    });
    db.onversionchange=()=>db.close();
    try{
      const value=await new Promise((resolve,reject)=>{
        const tx=db.transaction('records','readonly');const request=tx.objectStore('records').get(key);
        tx.oncomplete=()=>resolve(request.result||null);tx.onabort=()=>reject(tx.error||new Error('indexeddb_read_failed'));
      });
      const storage=new TrainingIndexedDB(db,key,value);
      // Migrate only the existing cloud queue, never import unrelated offline workbench data.
      const old=value?null:legacy.getItem(key);
      if(!value&&old){
        const packed=pack(unpack(old));
        await storage.write([[key,packed],['migration-v1',old]]);
        storage.value=packed;
        // The transaction committed before removing the old Web Storage entry.
        try{legacy.removeItem(key);}catch(ignore){}
      }
      return storage;
    }catch(error){db.close();throw error;}
  }
  getItem(key){if(key!==this.key)throw new Error('invalid_storage_key');return this.value;}
  write(entries){
    return new Promise((resolve,reject)=>{
      const tx=this.db.transaction('records','readwrite');
      for(const [key,value] of entries)tx.objectStore('records').put(value,key);
      tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||new Error('indexeddb_write_failed'));
    });
  }
  async setItem(key,value){
    if(key!==this.key)throw new Error('invalid_storage_key');
    await this.write([[key,value]]);this.value=value;
  }
  close(){this.db.close();}
}
class TrainingSync {
  constructor(storage,key,send,uuid){
    this.storage=storage;this.key=key;this.send=send;this.uuid=uuid;
    this.record=unpack(storage.getItem(key));this.writing=0;this.storageError=null;this.persisted=Promise.resolve();this.flushing=null;
  }
  save(next){
    const previous=this.record;this.record=next;
    let result;
    try{result=this.storage.setItem(this.key,pack(next));}
    catch(error){this.record=previous;this.storageError=error;throw error;}
    if(!result||typeof result.then!=='function'){this.storageError=null;return;}
    this.writing++;
    const done=Promise.resolve(result).then(()=>{this.writing--;this.storageError=null;},error=>{
      this.writing--;this.storageError=error;if(this.record===next)this.record=previous;throw error;
    });
    this.persisted=done;done.catch(()=>{});return done;
  }
  draft(value){
    const next={...this.record,draft:copy(value)};
    if(!next.pending&&!same(next.draft,next.ack))next.pending=this.enqueue(next);
    return this.save(next);
  }
  enqueue(record){return{revision:record.revision,request_id:this.uuid(),state:record.draft};}
  flush(){
    if(this.flushing)return this.flushing;
    const job=this.flushLoop();this.flushing=job;
    job.finally(()=>{if(this.flushing===job)this.flushing=null;}).catch(()=>{});
    return job;
  }
  async flushLoop(){
    while(true){
      // No network write may run ahead of a durable local commit.
      await this.persisted;
      if(this.record.conflict||!this.record.pending)return;
      const pending=this.record.pending;
      const result=await this.send('PUT',pending);
      if(result.conflict){await this.save({...this.record,conflict:true});return;}
      if(result.revision!==pending.revision+1)throw new Error('invalid_revision');
      const next={...this.record,revision:result.revision,ack:pending.state,pending:null};
      if(!same(next.draft,next.ack))next.pending=this.enqueue(next);
      // On a failed commit, keep the original receipt for safe idempotent retry.
      await this.save(next);
    }
  }
  async read(){
    await this.flush();
    if(this.record.conflict)return false;
    const before=this.record.draft;
    const remote=await this.send('GET');
    if(this.record.pending||before!==this.record.draft)return false;
    if(!Number.isSafeInteger(remote.revision)||remote.revision<0)throw new Error('invalid_revision');
    await this.save({revision:remote.revision,draft:remote.state,ack:remote.state,pending:null,conflict:false});return true;
  }
  async discard(){
    const remote=await this.send('GET');
    if(!Number.isSafeInteger(remote.revision)||remote.revision<0)throw new Error('invalid_revision');
    await this.save({revision:remote.revision,draft:remote.state,ack:remote.state,pending:null,conflict:false});
  }
}
root.TrainingSync=TrainingSync;root.TrainingIndexedDB=TrainingIndexedDB;
})(typeof module==='object'?module.exports:globalThis);
