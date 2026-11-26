export async function rpc(env, name, body = {}) {
  if (env.SUPABASE_URL !== 'https://crshquvrlhcmcewhguli.supabase.co' || !env.SUPABASE_SECRET_KEY) {
    throw new Error('database_not_configured');
  }
  const headers = {apikey: env.SUPABASE_SECRET_KEY, 'Content-Type': 'application/json'};
  if (!env.SUPABASE_SECRET_KEY.startsWith('sb_secret_')) headers.Authorization = 'Bearer ' + env.SUPABASE_SECRET_KEY;
  const response = await fetch(env.SUPABASE_URL + '/rest/v1/rpc/' + name, {
    method: 'POST', headers, body: JSON.stringify(body), redirect: 'manual', signal: AbortSignal.timeout(25000),
  });
  if (!response.ok) throw new Error(response.status === 403 ? 'access_denied' : 'database_unavailable');
  return response.status === 204 ? null : response.json();
}
