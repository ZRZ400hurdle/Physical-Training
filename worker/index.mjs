import {rpc} from './database.mjs';
import {runBackup} from './backup.mjs';
const ISSUER = 'https://yuke-physical-training.cloudflareaccess.com';
const AUDIENCES = new Set([
  '3be3dc21c158ea6a57b174df7918e7fbc4dbd2ea7e21d4d77f7965d0ca3b0d99',
  'c945c43b85e188300a115028b198141ee37422e15843755a4486154ce0f8b790',
]);
const MEMBERS = new Set(['y6756428@gmail.com', 'rz3137007@gmail.com']);
let keyCache;

function decode(value) {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error('Invalid token');
  return Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
}

export async function verifyAccess(token, fetcher = fetch, now = Date.now() / 1000) {
  if (!token || token.length > 16384) throw new Error('Invalid token');
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('Invalid token');
  const header = JSON.parse(new TextDecoder().decode(decode(parts[0])));
  const claims = JSON.parse(new TextDecoder().decode(decode(parts[1])));
  if (header.alg !== 'RS256' || typeof header.kid !== 'string') throw new Error('Invalid algorithm');
  if (claims.iss !== ISSUER || !Number.isFinite(claims.exp) || claims.exp <= now
      || !Number.isFinite(claims.iat) || claims.iat > now + 30
      || (claims.nbf !== undefined && (!Number.isFinite(claims.nbf) || claims.nbf > now + 30))
      || !Array.isArray(claims.aud) || !claims.aud.some(aud => AUDIENCES.has(aud))
      || typeof claims.email !== 'string' || !MEMBERS.has(claims.email.toLowerCase())) {
    throw new Error('Invalid claims');
  }
  if (!keyCache || keyCache.expires <= now || !keyCache.keys.some(k => k.kid === header.kid)) {
    let response;
    try {
      response = await fetcher(ISSUER + '/cdn-cgi/access/certs', {
        redirect: 'manual', signal: AbortSignal.timeout(8000),
      });
    } catch { throw new Error('Signing key fetch failed'); }
    if (!response.ok) throw new Error('Identity verification unavailable');
    const jwks = await response.json();
    if (!Array.isArray(jwks.keys)) throw new Error('Invalid signing keys');
    keyCache = {keys: jwks.keys, expires: now + 300};
  }
  const jwk = keyCache.keys.find(k => k.kid === header.kid && k.kty === 'RSA');
  if (!jwk) throw new Error('Unknown signing key');
  let key;
  try {
    key = await crypto.subtle.importKey('jwk', jwk,
      {name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256'}, false, ['verify']);
  } catch { throw new Error('Signing key import failed'); }
  const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, decode(parts[2]),
    new TextEncoder().encode(parts[0] + '.' + parts[1]));
  if (!valid) throw new Error('Invalid signature');
  return claims.email.toLowerCase();
}

function json(data, status = 200) {
  return Response.json(data, {status, headers: {'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'}});
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (!path.startsWith('/api/')) return env.ASSETS.fetch(request);
    let email;
    try {
      const cookie = request.headers.get('Cookie')?.split(';').map(part => part.trim())
        .find(part => part.startsWith('CF_Authorization='))?.slice('CF_Authorization='.length);
      email = await verifyAccess(request.headers.get('Cf-Access-Jwt-Assertion') || cookie);
    } catch {
      return json({error: 'authentication_required'}, 401);
    }
    const routes = {'/api/me':['GET'],'/api/state':['GET','PUT'],'/api/backups':['GET','POST']};
    if (!routes[path]) return json({error:'not_found'},404);
    if (!routes[path].includes(request.method)) return json({error:'method_not_allowed'},405);
    if (request.method !== 'GET' && request.headers.get('Origin') !== new URL(request.url).origin) {
      return json({error:'invalid_origin'},403);
    }
    try {
      if (path === '/api/me') {
        const context = await rpc(env,'training_workspace_context',{p_actor_email:email});
        if(context.workspace_id !== '7b1e7100-0000-4000-8000-000000000001') throw new Error('database_configuration_mismatch');
        return json({email,...context,database_connected:true});
      }
      if (path === '/api/state') {
        if(request.method === 'GET') return json(await rpc(env,'training_state_read',{p_actor_email:email}));
        if (!request.headers.get('Content-Type')?.startsWith('application/json')) return json({error:'invalid_content_type'},415);
        // Bound both declared and actual body size before JSON parsing.
        if (Number(request.headers.get('Content-Length')) > 10000000) return json({error:'state_too_large'},413);
        const raw = await request.text();
        if(new TextEncoder().encode(raw).length > 10000000) return json({error:'state_too_large'},413);
        let body;
        try {body=JSON.parse(raw);}catch{return json({error:'invalid_json'},400);}
        if(!body || typeof body!=='object' || !Number.isSafeInteger(body.revision) || body.revision<0 || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.request_id)
            || !body.state || body.state.schemaVersion!==3 || !Array.isArray(body.state.students) || !Array.isArray(body.state.plans)) return json({error:'invalid_state'},400);
        const result=await rpc(env,'training_state_write',{p_actor_email:email,p_expected_revision:body.revision,p_request_id:body.request_id,p_state:body.state});
        return json(result,result.conflict ? 409 : 200);
      }
      const context=await rpc(env,'training_workspace_context',{p_actor_email:email});
      if(context.role!=='owner')return json({error:'owner_required'},403);
      if(request.method==='GET')return json(await rpc(env,'training_backup_status',{p_actor_email:email}));
      return json(await runBackup(env));
    } catch(error) {
      const allowed=['access_denied','database_not_configured','database_configuration_mismatch'];
      return json({error:allowed.includes(error.message) || /^backup_[a-z_]+$/.test(error.message) ? error.message : 'database_unavailable'},error.message==='access_denied'?403:503);
    }
  },
  async scheduled(controller,env,ctx) {
    ctx.waitUntil((async()=>{
      const history=await rpc(env,'training_backup_status',{p_actor_email:'y6756428@gmail.com'});
      const last=history.find(row=>row.success);
      // Skip repeated deliveries following a recent successful backup.
      if(last && Date.now()-Date.parse(last.created_at)<6*86400000)return;
      const result=await runBackup(env);console.log('backup_verified',result.filename,result.sha256);
    })());
  },
};
