// Home Balance: στέλνει ένα ΚΕΝΟ σήμα push την ημέρα ενημέρωσης και 3 μέρες μετά.
// Δεν γνωρίζει ποσά, όνομα ή email. Κρατά μόνο: διεύθυνση συσκευής, ημέρα, ώρα, ζώνη ώρας, επόμενη αποστολή.
const ORIGINS = ['https://homebalance.gr', 'https://www.homebalance.gr'];
const PUSH_HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)+push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)$/;
const BATCH = 40;          // το δωρεάν πλάνο επιτρέπει 50 εξωτερικές κλήσεις ανά εκτέλεση
const GIVE_UP = 6 * 36e5;  // μετά από 6 ώρες αποτυχίας, πάμε στην επόμενη ημερομηνία
const REPORT = 3;          // ημέρες μετά την υπενθύμιση

const fmt = {};
function local(ms, tz) {
  const f = fmt[tz] ||= new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
  return Object.fromEntries(f.formatToParts(ms).map(p => [p.type, +p.value]));
}
function utc(y, m, d, h, tz) {
  const want = Date.UTC(y, m, d, h); let t = want;
  for (let i = 0; i < 2; i++) { const l = local(t, tz); t += want - Date.UTC(l.year, l.month - 1, l.day, l.hour, l.minute); }
  return t;
}
export function next(now, day, hour, tz, skipReminder = false) {
  const l = local(now, tz);
  for (let i = 0; i < 3; i++) for (const extra of [0, REPORT]) {
    const t = utc(l.year, l.month - 1 + i, day + extra, hour, tz);
    if (t <= now) continue;
    if (skipReminder && !extra && i === 0) continue;
    return t;
  }
}

const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
let ready;
async function setup(db) {
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS subs (endpoint TEXT PRIMARY KEY, day INTEGER NOT NULL, hour INTEGER NOT NULL, tz TEXT NOT NULL, next_at INTEGER NOT NULL)'),
    db.prepare('CREATE INDEX IF NOT EXISTS subs_next ON subs (next_at)'),
    db.prepare('CREATE TABLE IF NOT EXISTS vapid (id INTEGER PRIMARY KEY CHECK (id = 1), pub TEXT NOT NULL, jwk TEXT NOT NULL)'),
  ]);
  let row = await db.prepare('SELECT pub, jwk FROM vapid WHERE id = 1').first();
  if (!row) {
    const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    await db.prepare('INSERT OR IGNORE INTO vapid (id, pub, jwk) VALUES (1, ?, ?)').bind(b64(await crypto.subtle.exportKey('raw', k.publicKey)), JSON.stringify(await crypto.subtle.exportKey('jwk', k.privateKey))).run();
    row = await db.prepare('SELECT pub, jwk FROM vapid WHERE id = 1').first();
  }
  return { pub: row.pub, key: await crypto.subtle.importKey('jwk', JSON.parse(row.jwk), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']) };
}
const init = env => ready ||= setup(env.DB).catch(e => { ready = null; throw e; });

async function auth(v, aud, now) {
  const enc = o => b64(new TextEncoder().encode(JSON.stringify(o)));
  const body = enc({ typ: 'JWT', alg: 'ES256' }) + '.' + enc({ aud, exp: Math.floor(now / 1000) + 43200, sub: 'mailto:info@homebalance.gr' });
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, v.key, new TextEncoder().encode(body));
  return `vapid t=${body}.${b64(sig)}, k=${v.pub}`;
}
export async function send(env, now = Date.now()) {
  const v = await init(env);
  const { results } = await env.DB.prepare('SELECT * FROM subs WHERE next_at <= ? ORDER BY next_at LIMIT ?').bind(now, BATCH).all();
  if (!results.length) return 0;
  const tokens = {};
  const done = await Promise.all(results.map(async s => {
    const advance = () => env.DB.prepare('UPDATE subs SET next_at = ? WHERE endpoint = ?').bind(next(now, s.day, s.hour, s.tz), s.endpoint);
    if (now - s.next_at > GIVE_UP) return advance();
    try {
      const aud = new URL(s.endpoint).origin;
      const r = await fetch(s.endpoint, { method: 'POST', redirect: 'manual', headers: { Authorization: await (tokens[aud] ||= auth(v, aud, now)), TTL: '86400', Urgency: 'normal', 'Content-Length': '0' } });
      if (r.ok) return advance();
      if ([404, 410].includes(r.status)) return env.DB.prepare('DELETE FROM subs WHERE endpoint = ?').bind(s.endpoint);
    } catch {}
    return null; // προσωρινό πρόβλημα: ξαναδοκιμάζει στην επόμενη εκτέλεση
  }));
  const writes = done.filter(Boolean);
  if (writes.length) await env.DB.batch(writes);
  return results.length;
}

const endpointOk = e => { try { const u = new URL(e); return e.length < 1000 && u.protocol === 'https:' && !u.port && PUSH_HOSTS.test(u.hostname); } catch { return false; } };
const tzOk = t => { try { return typeof t === 'string' && t.length < 64 && !!new Intl.DateTimeFormat('en-US', { timeZone: t }); } catch { return false; } };
const int = (n, a, b) => Number.isInteger(n) && n >= a && n <= b;

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin'), path = new URL(req.url).pathname;
    if (!ORIGINS.includes(origin)) return new Response('Home Balance push', { status: path === '/' ? 200 : 403 });
    const headers = { 'Access-Control-Allow-Origin': origin, Vary: 'Origin', 'Cache-Control': 'no-store' };
    const reply = (status, body) => new Response(body ? JSON.stringify(body) : null, { status, headers: body ? { ...headers, 'Content-Type': 'application/json' } : headers });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...headers, 'Access-Control-Allow-Methods': 'GET, POST, DELETE', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' } });
    if (req.method === 'GET' && path === '/key') return reply(200, { key: (await init(env)).pub });
    if (path !== '/sub' || !['POST', 'DELETE'].includes(req.method)) return reply(404, { error: 'not found' });
    const raw = await req.text(); let b;
    try { b = raw.length < 3000 && JSON.parse(raw); } catch {}
    if (!b || !endpointOk(b.endpoint)) return reply(400, { error: 'endpoint' });
    await init(env);
    if (req.method === 'DELETE') { await env.DB.prepare('DELETE FROM subs WHERE endpoint = ?').bind(b.endpoint).run(); return reply(204); }
    if (!int(b.day, 1, 25) || !int(b.hour, 0, 23) || !tzOk(b.tz)) return reply(400, { error: 'schedule' });
    await env.DB.prepare('INSERT INTO subs (endpoint, day, hour, tz, next_at) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (endpoint) DO UPDATE SET day = ?2, hour = ?3, tz = ?4, next_at = ?5')
      .bind(b.endpoint, b.day, b.hour, b.tz, next(Date.now(), b.day, b.hour, b.tz, b.closed === true)).run();
    return reply(204);
  },
  async scheduled(_, env) { await send(env); },
};
