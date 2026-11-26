/* One durable shared-document outbox; server revisions prevent lost updates. */
(function(root){
'use strict';
class TrainingSync {
  constructor(storage,key,send,uuid){
    this.storage=storage;this.key=key;this.send=send;this.uuid=uuid;this.busy=false;
    this.record=JSON.parse(storage.getItem(key)||'null')||{revision:0,draft:null,ack:null,pending:null,conflict:false};
  }
  store(){this.storage.setItem(this.key,JSON.stringify(this.record));}
  draft(value){
    const previous=JSON.stringify(this.record);
    this.record.draft=JSON.parse(JSON.stringify(value));
    if(!this.record.pending && JSON.stringify(value)!==JSON.stringify(this.record.ack))this.enqueue();
    try{this.store();}catch(e){this.record=JSON.parse(previous);throw e;}
  }
  enqueue(){this.record.pending={revision:this.record.revision,request_id:this.uuid(),state:this.record.draft};}
  async flush(){
    if(this.busy||this.record.conflict)return;
    this.busy=true;
    try{
      while(this.record.pending){
        const pending=this.record.pending;
        const result=await this.send('PUT',pending);
        if(result.conflict){this.record.conflict=true;this.store();return;}
        if(result.revision!==pending.revision+1)throw new Error('invalid_revision');
        this.record.revision=result.revision;this.record.ack=pending.state;this.record.pending=null;
        if(JSON.stringify(this.record.draft)!==JSON.stringify(this.record.ack))this.enqueue();
        this.store();
      }
    }finally{this.busy=false;}
  }
  async read(){
    await this.flush();
    if(this.record.conflict)return false;
    const before=JSON.stringify(this.record.draft);
    const remote=await this.send('GET');
    if(this.record.pending || before!==JSON.stringify(this.record.draft))return false;
    if(!Number.isSafeInteger(remote.revision)||remote.revision<0)throw new Error('invalid_revision');
    this.record={revision:remote.revision,draft:remote.state,ack:remote.state,pending:null,conflict:false};this.store();return true;
  }
  async discard(){
    const remote=await this.send('GET');
    if(!Number.isSafeInteger(remote.revision)||remote.revision<0)throw new Error('invalid_revision');
    this.record={revision:remote.revision,draft:remote.state,ack:remote.state,pending:null,conflict:false};this.store();
  }
}
root.TrainingSync=TrainingSync;
})(typeof module==='object'?module.exports:globalThis);
