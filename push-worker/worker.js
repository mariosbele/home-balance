// Home Balance: στέλνει ένα ΚΕΝΟ σήμα push τις τρεις ημέρες του μήνα που διάλεξε ο χρήστης.
// Δεν γνωρίζει ποσά, όνομα ή email. Κρατά μόνο: διεύθυνση συσκευής, τρεις ημέρες, ώρα, ζώνη ώρας, επόμενη αποστολή.
const ORIGINS = ['https://homebalance.gr', 'https://www.homebalance.gr'];
const PUSH_HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)+push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)$/;
const BATCH = 40;          // το δωρεάν πλάνο επιτρέπει 50 εξωτερικές κλήσεις ανά εκτέλεση
const GIVE_UP = 6 * 36e5;  // μετά από 6 ώρες αποτυχίας, πάμε στην επόμενη ημερομηνία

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
// days = [προτροπή, υπενθύμιση, αποτέλεσμα]. null = δεν τη θέλει.
// Αν ο μήνας έχει κλείσει, μένει μόνο το αποτέλεσμα.
export function next(now, days, hour, tz, closed = false) {
  const l = local(now, tz);
  for (let i = 0; i < 3; i++) for (const [j, day] of days.entries()) {
    if (day == null) continue;
    const t = utc(l.year, l.month - 1 + i, day, hour, tz);
    if (t > now && !(closed && i === 0 && j < 2)) return t;
  }
}

const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
let ready;
async function setup(db) {
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS reminders (endpoint TEXT PRIMARY KEY, days TEXT NOT NULL, hour INTEGER NOT NULL, tz TEXT NOT NULL, next_at INTEGER NOT NULL)'),
    db.prepare('CREATE INDEX IF NOT EXISTS reminders_next ON reminders (next_at)'),
    db.prepare('CREATE TABLE IF NOT EXISTS counts (day TEXT NOT NULL, event TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, event))'),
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
  const { results } = await env.DB.prepare('SELECT * FROM reminders WHERE next_at <= ? ORDER BY next_at LIMIT ?').bind(now, BATCH).all();
  if (!results.length) return 0;
  const tokens = {};
  const done = await Promise.all(results.map(async s => {
    const advance = () => env.DB.prepare('UPDATE reminders SET next_at = ? WHERE endpoint = ?').bind(next(now, s.days.split(',').map(x => x ? +x : null), s.hour, s.tz), s.endpoint);
    if (now - s.next_at > GIVE_UP) return advance();
    try {
      const aud = new URL(s.endpoint).origin;
      const r = await fetch(s.endpoint, { method: 'POST', redirect: 'manual', headers: { Authorization: await (tokens[aud] ||= auth(v, aud, now)), TTL: '86400', Urgency: 'normal', 'Content-Length': '0' } });
      if (r.ok) return advance();
      if ([404, 410].includes(r.status)) return env.DB.prepare('DELETE FROM reminders WHERE endpoint = ?').bind(s.endpoint);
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

const daysOk = d => { if (!Array.isArray(d) || d.length !== 3) return false; const on = d.filter(x => x !== null); return on.length > 0 && on.every((x, i) => int(x, 1, 28) && (!i || on[i - 1] < x)); };

// --- νούμερα: μόνο «+1» ανά ημέρα και είδος. Καμία ταυτότητα, IP, συσκευή ή ποσό.
const EVENTS = ['open', 'icon', 'install', 'month'];
const LABELS = { open: 'Ανοίγματα από browser', icon: 'Ανοίγματα από το εικονίδιο', install: 'Εγκαταστάσεις (Android, υπολογιστής)', month: 'Μήνες που συμπληρώθηκαν' };
const today = (ms = Date.now()) => { const l = local(ms, 'Europe/Athens'), p = x => String(x).padStart(2, '0'); return `${l.year}-${p(l.month)}-${p(l.day)}`; };
const sha = async t => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));
async function same(a, b) { const [x, y] = await Promise.all([sha(a), sha(b)]); let d = 0; x.forEach((v, i) => d |= v ^ y[i]); return d === 0; }
const page = (body, status = 200) => new Response(`<!DOCTYPE html><html lang="el"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Home Balance, νούμερα</title><style>body{font:16px/1.5 system-ui,sans-serif;background:#F4F1E9;color:#1E2620;max-width:820px;margin:0 auto;padding:28px 18px}h1,h2{color:#2F4A3C}section{overflow-x:auto}table{border-collapse:collapse;width:100%}th,td{padding:9px 8px;border-bottom:1px solid #d9d5c8;text-align:right}th:first-child,td:first-child{text-align:left;white-space:nowrap}th{font-size:13px;color:#5d665f}input,button{font:inherit;padding:12px;border-radius:10px;border:1px solid #b9b5a8}button{background:#2F4A3C;color:#F4F1E9}</style>${body}</html>`, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'" } });
const login = (note = '') => `<h1>Νούμερα του app</h1><form method="post"><p>${note}</p><label>Κωδικός <input type="password" name="key" autocomplete="current-password" required></label> <button>Δες τα νούμερα</button></form>`;
function table(rows, len) {
  const by = {}; for (const r of rows) ((by[r.day.slice(0, len)] ||= {})[r.event] ||= 0, by[r.day.slice(0, len)][r.event] += r.n);
  const keys = Object.keys(by).sort().reverse();
  return `<section><table><tr><th>${len === 7 ? 'Μήνας' : 'Ημέρα'}</th>${EVENTS.map(e => `<th>${LABELS[e]}</th>`).join('')}</tr>${keys.map(k => `<tr><td>${k.split('-').reverse().join('/')}</td>${EVENTS.map(e => `<td>${by[k][e] || 0}</td>`).join('')}</tr>`).join('')}</table></section>`;
}
async function stats(req, env) {
  if (!env.STATS_KEY || env.STATS_KEY.length < 12) return page('<h1>Νούμερα του app</h1><p>Βάλε πρώτα ένα μυστικό STATS_KEY, τουλάχιστον 12 χαρακτήρων, στις ρυθμίσεις του Worker.</p>', 503);
  if (req.method !== 'POST') return page(login());
  const key = new URLSearchParams((await req.text()).slice(0, 500)).get('key') || '';
  if (!await same(key, env.STATS_KEY)) return page(login('Λάθος κωδικός.'), 403);
  await init(env);
  const { results } = await env.DB.prepare('SELECT day, event, n FROM counts ORDER BY day').all();
  const from = today(Date.now() - 30 * 864e5);
  return page(`<h1>Νούμερα του app</h1>${results.length ? `<h2>Ανά μήνα</h2>${table(results, 7)}<h2>Τελευταίες 30 ημέρες</h2>${table(results.filter(r => r.day > from), 10)}` : '<p>Δεν υπάρχουν νούμερα ακόμη.</p>'}<p>Μετρούν ανοίγματα, όχι άτομα: όποιος ανοίγει το app δύο φορές μετράει δύο. Στο iPhone η εγκατάσταση δεν φαίνεται, φαίνονται όμως τα ανοίγματα από το εικονίδιο.</p>`);
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin'), path = new URL(req.url).pathname;
    if (path === '/stats' && ['GET', 'POST'].includes(req.method)) return stats(req, env);
    if (!ORIGINS.includes(origin)) return new Response('Home Balance push', { status: path === '/' ? 200 : 403 });
    const headers = { 'Access-Control-Allow-Origin': origin, Vary: 'Origin', 'Cache-Control': 'no-store' };
    const reply = (status, body) => new Response(body ? JSON.stringify(body) : null, { status, headers: body ? { ...headers, 'Content-Type': 'application/json' } : headers });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...headers, 'Access-Control-Allow-Methods': 'GET, POST, DELETE', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' } });
    if (req.method === 'GET' && path === '/key') return reply(200, { key: (await init(env)).pub });
    if (req.method === 'POST' && path === '/hit') {
      const e = (await req.text()).slice(0, 20);
      if (!EVENTS.includes(e)) return reply(400, { error: 'event' });
      await init(env);
      await env.DB.prepare('INSERT INTO counts (day, event, n) VALUES (?, ?, 1) ON CONFLICT (day, event) DO UPDATE SET n = n + 1').bind(today(), e).run();
      return reply(204);
    }
    if (path !== '/sub' || !['POST', 'DELETE'].includes(req.method)) return reply(404, { error: 'not found' });
    const raw = await req.text(); let b;
    try { b = raw.length < 3000 && JSON.parse(raw); } catch {}
    if (!b || !endpointOk(b.endpoint)) return reply(400, { error: 'endpoint' });
    await init(env);
    if (req.method === 'DELETE') { await env.DB.prepare('DELETE FROM reminders WHERE endpoint = ?').bind(b.endpoint).run(); return reply(204); }
    if (!daysOk(b.days) || !int(b.hour, 0, 23) || !tzOk(b.tz)) return reply(400, { error: 'schedule' });
    await env.DB.prepare('INSERT INTO reminders (endpoint, days, hour, tz, next_at) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (endpoint) DO UPDATE SET days = ?2, hour = ?3, tz = ?4, next_at = ?5')
      .bind(b.endpoint, b.days.join(), b.hour, b.tz, next(Date.now(), b.days, b.hour, b.tz, b.closed === true)).run();
    return reply(204);
  },
  async scheduled(_, env) { await send(env); },
};
