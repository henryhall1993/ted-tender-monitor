// Server-side access to Supabase with the secret key (bypasses row-level
// security). Never import this from browser code.
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://macdesntkaqphsuteqnk.supabase.co';

function secretKey() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error('SUPABASE_SECRET_KEY is not set');
  return key;
}

async function sb(path, { method = 'GET', body, prefer } = {}) {
  const key = secretKey();
  const headers = { apikey: key, 'Content-Type': 'application/json' };
  // Legacy service_role keys are JWTs and also need the Authorization header.
  if (!key.startsWith('sb_secret_')) headers.Authorization = `Bearer ${key}`;
  if (prefer) headers.Prefer = prefer;
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method, headers, body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const msg = (data && (data.message || data.hint)) || `Database error ${res.status}`;
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  return data;
}

const TABLES = { manufacturer: 'manufacturers', distributor: 'distributors' };

function typeFromToken(token) {
  if (/^dst_/.test(token)) return 'distributor';
  if (/^mfr_/.test(token)) return 'manufacturer';
  return null;
}

// Look up a profile by its private dashboard token. Returns { type, profile } or null.
async function findProfile(token) {
  if (!token || typeof token !== 'string' || token.length > 100) return null;
  const type = typeFromToken(token);
  if (!type) return null;
  const rows = await sb(`${TABLES[type]}?dashboard_token=eq.${encodeURIComponent(token)}&select=*&limit=1`);
  return rows && rows.length ? { type, profile: rows[0] } : null;
}

module.exports = { sb, findProfile, TABLES, typeFromToken, SUPABASE_URL };
