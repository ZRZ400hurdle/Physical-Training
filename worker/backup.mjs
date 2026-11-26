import {rpc} from './database.mjs';
import {migrations} from './backup-schema.mjs';
const ROOT = 'https://dav.jianguoyun.com/dav/Physical-Training/';
export async function sha256(bytes) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(x => x.toString(16).padStart(2,'0')).join('');
}
async function dav(env, method, path, body, extra = {}) {
  if (!env.WEBDAV_USERNAME || !env.WEBDAV_PASSWORD) throw new Error('backup_not_configured');
  // Fixed destination and manual redirects prevent credential forwarding.
  const response = await fetch(ROOT + path, {method, body, headers: {
    Authorization: 'Basic ' + btoa(env.WEBDAV_USERNAME + ':' + env.WEBDAV_PASSWORD), ...extra,
  }, redirect: 'manual', signal: AbortSignal.timeout(45000)});
  return response;
}
export async function runBackup(env) {
  let filename;
  try {
    const snapshot = await rpc(env, 'training_backup_export');
    if (snapshot.format !== 'physical-training-backup-v1' || !snapshot.tables?.app_state) throw new Error('backup_invalid_snapshot');
    const bytes = new TextEncoder().encode(JSON.stringify({...snapshot, migrations}));
    if (bytes.length > 50000000) throw new Error('backup_size_limit');
    const compressed = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
    const hash = await sha256(compressed);
    filename = 'training-' + new Date().toISOString().replace(/[:.]/g,'-') + '-' + crypto.randomUUID().slice(0,8) + '.json.gz';
    const directory = await dav(env, 'MKCOL', '');
    if (![201,405].includes(directory.status)) throw new Error('backup_directory_failed');
    const upload = await dav(env, 'PUT', filename, compressed, {'Content-Type':'application/gzip','If-None-Match':'*'});
    if (!upload.ok) throw new Error('backup_upload_failed');
    const read = await dav(env, 'GET', filename);
    if (!read.ok || await sha256(await read.arrayBuffer()) !== hash) throw new Error('backup_verification_failed');
    const manifest = {format:snapshot.format, filename, sha256:hash, bytes:compressed.length,
      exported_at:snapshot.exported_at, schema_version:snapshot.schema_version,
      table_counts:Object.fromEntries(Object.entries(snapshot.tables).map(([k,v]) => [k,v.length]))};
    const sidecar = await dav(env, 'PUT', filename + '.manifest.json', JSON.stringify(manifest), {'Content-Type':'application/json','If-None-Match':'*'});
    if (!sidecar.ok) throw new Error('backup_manifest_failed');
    await rpc(env,'training_backup_record',{p_success:true,p_filename:filename,p_sha256:hash,p_bytes:compressed.length,p_error_code:null});
    return manifest;
  } catch(error) {
    const code = /^backup_[a-z_]+$/.test(error.message) ? error.message : 'backup_service_unavailable';
    try { await rpc(env,'training_backup_record',{p_success:false,p_filename:filename || null,p_sha256:null,p_bytes:null,p_error_code:code}); } catch {}
    throw new Error(code);
  }
}
