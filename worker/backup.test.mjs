import {test} from 'node:test';import assert from 'node:assert/strict';
import {runBackup,sha256} from './backup.mjs';
test('backup uploads a self-contained snapshot, reads it back, verifies SHA256, then records success',async()=>{
 const original=globalThis.fetch;const saved=new Map();const records=[];
 const snapshot={format:'physical-training-backup-v1',schema_version:2,tables:{app_state:[{revision:0,data:null}]},exported_at:'2026-11-26T00:00:00Z'};
 globalThis.fetch=async(url,options)=>{
  if(url.includes('/rpc/training_backup_export'))return Response.json(snapshot);
  if(url.includes('/rpc/training_backup_record')){records.push(JSON.parse(options.body));return new Response(null,{status:204});}
  assert.ok(url.startsWith('https://dav.jianguoyun.com/dav/Physical-Training/'));assert.equal(options.redirect,'manual');
  if(options.method==='MKCOL')return new Response(null,{status:405});
  if(options.method==='PUT'){assert.equal(options.headers['If-None-Match'],'*');saved.set(url,options.body);return new Response(null,{status:201});}
  return new Response(saved.get(url));
 };
 try{
  const manifest=await runBackup({SUPABASE_URL:'https://crshquvrlhcmcewhguli.supabase.co',SUPABASE_SECRET_KEY:'sb_secret_test',WEBDAV_USERNAME:'qa',WEBDAV_PASSWORD:'qa'});
  const bytes=saved.get('https://dav.jianguoyun.com/dav/Physical-Training/'+manifest.filename);
  assert.equal(await sha256(bytes),manifest.sha256);assert.equal(records[0].p_success,true);
  const restored=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
  assert.deepEqual(restored.tables,snapshot.tables);assert.equal(restored.migrations.length,2);
 }finally{globalThis.fetch=original;}
});
test('corrupt WebDAV readback records failure without a success manifest',async()=>{
 const original=globalThis.fetch;const records=[];let manifests=0;
 globalThis.fetch=async(url,options)=>{
  if(url.includes('/rpc/training_backup_export'))return Response.json({format:'physical-training-backup-v1',tables:{app_state:[]}});
  if(url.includes('/rpc/training_backup_record')){records.push(JSON.parse(options.body));return new Response(null,{status:204});}
  if(options.method==='MKCOL')return new Response(null,{status:201});
  if(options.method==='PUT'){if(url.endsWith('manifest.json'))manifests++;return new Response(null,{status:201});}
  return new Response('corrupt');
 };
 try{
  await assert.rejects(()=>runBackup({SUPABASE_URL:'https://crshquvrlhcmcewhguli.supabase.co',SUPABASE_SECRET_KEY:'sb_secret_test',WEBDAV_USERNAME:'qa',WEBDAV_PASSWORD:'qa'}),/backup_verification_failed/);
  assert.equal(manifests,0);assert.equal(records[0].p_success,false);
 }finally{globalThis.fetch=original;}
});
