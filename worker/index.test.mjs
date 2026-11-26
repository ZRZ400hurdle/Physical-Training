import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker, {verifyAccess} from './index.mjs';

test('Access signature, issuer, audience, expiry and email are verified', async () => {
  const pair = await crypto.subtle.generateKey({name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256'}, true, ['sign', 'verify']);
  const key = {...await crypto.subtle.exportKey('jwk', pair.publicKey), kid: 'qa-key'};
  const fetchKeys = async () => Response.json({keys: [key]});
  const claims = {iss: 'https://yuke-physical-training.cloudflareaccess.com',
    aud: ['3be3dc21c158ea6a57b174df7918e7fbc4dbd2ea7e21d4d77f7965d0ca3b0d99'],
    email: 'y6756428@gmail.com', iat: 900, exp: 1100};
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  async function sign(body, alg = 'RS256') {
    const payload = encode({alg, kid: key.kid}) + '.' + encode(body);
    const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(payload));
    return payload + '.' + Buffer.from(sig).toString('base64url');
  }
  const token = await sign(claims);
  assert.equal(await verifyAccess(token, fetchKeys, 1000), claims.email);
  for (const patch of [{iss: 'https://attacker.invalid'}, {aud: ['wrong']}, {exp: 1000},
    {exp: '1100'}, {iat: 2000}, {nbf: 2000}, {email: 'outsider@example.invalid'}]) {
    await assert.rejects(() => verifyAccessToken(patch));
  }
  async function verifyAccessToken(patch) {return verifyAccess(await sign({...claims, ...patch}), fetchKeys, 1000);}
  await assert.rejects(() => verifyAccess(token.slice(0, -10) + 'AAAAAAAAAA', fetchKeys, 1000));
  await assert.rejects(() => sign(claims, 'none').then(t => verifyAccess(t, fetchKeys, 1000)));
  const editor = {...claims, email: 'rz3137007@gmail.com', aud: ['c945c43b85e188300a115028b198141ee37422e15843755a4486154ce0f8b790']};
  assert.equal(await verifyAccess(await sign(editor), fetchKeys, 1000), editor.email);
});

test('forged email headers cannot reach the database and static assets still work', async () => {
  const response = await worker.fetch(new Request('https://example.invalid/api/me', {
    headers: {'Cf-Access-Authenticated-User-Email': 'y6756428@gmail.com'},
  }), {});
  assert.equal(response.status, 401);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(await response.json(), {error: 'authentication_required'});
  const asset = await worker.fetch(new Request('https://example.invalid/styles.css'), {
    ASSETS: {fetch: async () => new Response('asset')},
  });
  assert.equal(await asset.text(), 'asset');
});

test('state writes require same-origin JSON; database actor always comes from signed identity',async()=>{
 const original=globalThis.fetch;
 const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
 const key={...await crypto.subtle.exportKey('jwk',pair.publicKey),kid:'api-qa-key'};
 const encode=v=>Buffer.from(JSON.stringify(v)).toString('base64url');const now=Math.floor(Date.now()/1000);
 const payload=encode({alg:'RS256',kid:key.kid})+'.'+encode({iss:'https://yuke-physical-training.cloudflareaccess.com',aud:['3be3dc21c158ea6a57b174df7918e7fbc4dbd2ea7e21d4d77f7965d0ca3b0d99'],email:'rz3137007@gmail.com',iat:now,exp:now+300});
 const token=payload+'.'+Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',pair.privateKey,new TextEncoder().encode(payload))).toString('base64url');
 const calls=[];globalThis.fetch=async(url,opts)=>{
  if(url.endsWith('/certs'))return Response.json({keys:[key]});
  calls.push({url,body:JSON.parse(opts.body)});
  if(url.endsWith('training_workspace_context'))return Response.json({role:'editor'});
  return Response.json({conflict:true,revision:2});
 };
 const env={SUPABASE_URL:'https://crshquvrlhcmcewhguli.supabase.co',SUPABASE_SECRET_KEY:'sb_secret_qa'};
 const body={revision:0,request_id:crypto.randomUUID(),state:{schemaVersion:3,students:[],plans:[]},email:'outsider@example.invalid'};
 const request=(path,origin,type,raw=body)=>new Request('https://app.invalid'+path,{method:path==='/api/backups'?'POST':'PUT',headers:{Cookie:'CF_Authorization='+token,Origin:origin,'Content-Type':type},body:JSON.stringify(raw)});
 try{
  assert.equal((await worker.fetch(request('/api/state','https://evil.invalid','application/json'),env)).status,403);
  assert.equal((await worker.fetch(request('/api/state','https://app.invalid','text/plain'),env)).status,415);
  assert.equal((await worker.fetch(request('/api/state','https://app.invalid','application/json',null),env)).status,400);
  assert.equal((await worker.fetch(request('/api/state','https://app.invalid','application/json'),env)).status,409);
  assert.equal(calls[0].body.p_actor_email,'rz3137007@gmail.com');
  assert.equal((await worker.fetch(request('/api/backups','https://app.invalid','application/json'),env)).status,403);
 }finally{globalThis.fetch=original;}
});
