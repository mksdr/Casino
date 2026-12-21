import assert from 'node:assert/strict';

const env = process.env;

function supabaseConfig() {
  const ref = env.SUPABASE_PROJECT_REF;
  assert(/^[a-z0-9]{20}$/.test(ref ?? ''), 'Set a valid SUPABASE_PROJECT_REF.');
  const apiUrl = `https://${ref}.supabase.co`;
  assert(
    env.VITE_SUPABASE_URL?.replace(/\/$/, '') === apiUrl,
    'Vercel VITE_SUPABASE_URL must match the production Supabase project.',
  );

  const key = env.VITE_SUPABASE_ANON_KEY;
  assert(key, 'Set VITE_SUPABASE_ANON_KEY in Vercel Production.');
  const headers = { apikey: key };
  if (!key.startsWith('sb_publishable_')) {
    let role;
    try {
      role = JSON.parse(Buffer.from(key.split('.')[1] ?? '', 'base64url')).role;
    } catch {
      throw new Error('Use a Supabase publishable key or legacy anon key.');
    }
    assert(role === 'anon', 'Use a Supabase publishable key or legacy anon key.');
    headers.Authorization = `Bearer ${key}`;
  }
  return { apiUrl, headers };
}

function checkDatabase() {
  const ref = env.SUPABASE_PROJECT_REF;
  assert(/^[a-z0-9]{20}$/.test(ref ?? ''), 'Set a valid SUPABASE_PROJECT_REF.');
  assert(URL.canParse(env.SUPABASE_DB_URL ?? ''), 'Set SUPABASE_DB_URL to a PostgreSQL connection URI.');
  const url = new URL(env.SUPABASE_DB_URL);
  const direct = url.hostname === `db.${ref}.supabase.co` && url.username === 'postgres';
  const pooler = url.hostname.endsWith('.pooler.supabase.com') && url.username === `postgres.${ref}`;
  assert(
    ['postgres:', 'postgresql:'].includes(url.protocol) &&
      (direct || pooler) && url.port === '5432' && url.pathname === '/postgres' &&
      Boolean(url.password) && ['require', 'verify-full'].includes(url.searchParams.get('sslmode')),
    'Use the production project direct or session pooler URL on port 5432 with SSL.',
  );
}

async function request(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    redirect: 'error',
    signal: AbortSignal.timeout(15_000),
  });
  assert(response.ok, `${options.method ?? 'GET'} ${new URL(url).pathname} returned HTTP ${response.status}.`);
  return response;
}

async function checkWeb() {
  const deploymentUrl = env.DEPLOYMENT_URL;
  assert(/^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(deploymentUrl ?? ''), 'Invalid Vercel deployment URL.');
  const headers = {};
  if (env.VERCEL_AUTOMATION_BYPASS_SECRET) {
    headers['x-vercel-protection-bypass'] = env.VERCEL_AUTOMATION_BYPASS_SECRET;
  }
  await Promise.all(['/', '/host', '/display'].map(async (path) => {
    const response = await request(deploymentUrl + path, { headers });
    assert((await response.text()).includes('id="root"'), `${path} did not serve the app shell.`);
  }));
}

async function checkBackend() {
  const { apiUrl, headers } = supabaseConfig();
  const snapshot = await request(`${apiUrl}/rest/v1/rpc/get_casino_snapshot`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: '{}',
  });
  const data = await snapshot.json();
  assert(Number.isFinite(data?.serverNowMs) && Array.isArray(data.players), 'Unexpected Supabase snapshot response.');

  const solo = await request(`${apiUrl}/functions/v1/solo`, { method: 'OPTIONS', headers });
  assert((await solo.text()).trim() === 'ok', 'Unexpected solo Edge Function response.');
}

switch (process.argv[2]) {
  case 'config':
    supabaseConfig();
    break;
  case 'database':
    checkDatabase();
    break;
  case 'web':
    await checkWeb();
    break;
  case 'backend':
    await checkBackend();
    break;
  default:
    throw new Error('Expected config, database, web, or backend.');
}
