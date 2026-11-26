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
