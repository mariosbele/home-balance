import test from 'node:test'; import assert from 'node:assert/strict'; import { DatabaseSync } from 'node:sqlite';
import worker, { next, send } from './worker.js';
// μικρό D1 πάνω από το SQLite του Node
const sql = new DatabaseSync(':memory:');
const prepare = q => { let a = []; const run = () => { const st = sql.prepare(q); return { results: /^SELECT/.test(q) ? st.all(...a) : (st.run(...a), []) }; };
  return { bind(...x) { a = x; return this; }, all: async () => run(), run: async () => run(), first: async () => run().results[0] ?? null, run_: run }; };
const env = { DB: { prepare, batch: async l => l.map(s => s.run_()) } }, O = 'https://homebalance.gr';
const call = (method, path, body, origin = O) => worker.fetch(new Request('https://w.dev' + path, { method, headers: { Origin: origin }, body: body && JSON.stringify(body) }), env);
const iso = t => new Date(t).toISOString(), rows = () => sql.prepare('SELECT * FROM reminders').all();
const E1 = 'https://fcm.googleapis.com/fcm/send/abc', sub = { endpoint: E1, days: [3, 5, 7], hour: 20, tz: 'Europe/Athens' };

test('ημερομηνίες', () => {
  const A = 'Europe/Athens', at = s => Date.parse(s);
  const D = [3, 5, 7], n = (t, ...a) => iso(next(at(t), D, 20, A, ...a));
  assert.equal(n('2026-12-29T20:00Z'), '2027-01-03T18:00:00.000Z');
  assert.equal(n('2027-01-03T18:00Z'), '2027-01-05T18:00:00.000Z');
  assert.equal(n('2027-01-05T18:00Z'), '2027-01-07T18:00:00.000Z');
  assert.equal(n('2027-01-07T18:00Z'), '2027-02-03T18:00:00.000Z');
  assert.equal(n('2027-03-28T10:00Z'), '2027-04-03T17:00:00.000Z', 'θερινή ώρα');
  assert.equal(n('2027-01-02T10:00Z', true), '2027-01-07T18:00:00.000Z', 'ο μήνας έκλεισε: μόνο το αποτέλεσμα');
  assert.equal(n('2027-01-20T10:00Z', true), '2027-02-03T18:00:00.000Z');
  const only = (t, d, c) => iso(next(at(t), d, 20, A, c));
  assert.equal(only('2027-01-03T18:00Z', [3, null, 7]), '2027-01-07T18:00:00.000Z', 'χωρίς υπενθύμιση');
  assert.equal(only('2027-01-02T10:00Z', [3, 5, null], true), '2027-02-03T18:00:00.000Z', 'κλειστός μήνας, χωρίς αποτέλεσμα');
  assert.equal(iso(next(at('2027-02-20T10:00Z'), [20, 25, 28], 9, 'Australia/Sydney')), '2027-02-24T22:00:00.000Z');
});
test('εγγραφή, έλεγχοι, διαγραφή', async () => {
  const { key } = await (await call('GET', '/key')).json();
  assert.equal(Buffer.from(key, 'base64url').length, 65);
  assert.equal((await call('POST', '/sub', sub, 'https://evil.example')).status, 403);
  for (const bad of [{ endpoint: 'https://evil.example/x' }, { endpoint: 'https://fcm.googleapis.com.evil.example/x' }, { endpoint: 'http://fcm.googleapis.com/x' }, { days: [3, 5, 31] }, { days: [5, 3, 7] }, { days: 5 }, { days: [null, null, null] }, { days: [7, null, 3] }, { hour: '20' }, { tz: 'Mars/X' }]) assert.equal((await call('POST', '/sub', { ...sub, ...bad })).status, 400);
  assert.equal((await call('POST', '/sub', { ...sub, income: 2500 })).status, 204);
  assert.deepEqual(Object.keys(rows()[0]), ['endpoint', 'days', 'hour', 'tz', 'next_at']);
  await call('POST', '/sub', { ...sub, days: [4, 6, 9] }); assert.equal(rows().length, 1); assert.equal(rows()[0].days, '4,6,9');
  assert.equal((await call('DELETE', '/sub', { endpoint: E1 })).status, 204); assert.equal(rows().length, 0);
});
test('αποστολή: υπογραφή VAPID, κενό σώμα, επανάληψη, καθάρισμα', async t => {
  await call('POST', '/sub', sub); const due = rows()[0].next_at; let status = 500, seen = [];
  t.mock.method(globalThis, 'fetch', async (u, o) => { seen.push(o); return new Response(null, { status }); });
  assert.equal(await send(env, due - 1), 0); assert.equal(seen.length, 0);
  await send(env, due); assert.equal(rows()[0].next_at, due, 'μένει για επανάληψη');
  status = 201; await send(env, due); assert.ok(rows()[0].next_at > due); assert.equal(seen[1].body, undefined);
  const [, jwt, k] = seen[1].headers.Authorization.match(/^vapid t=(.+), k=(.+)$/), [h, p, s] = jwt.split('.');
  const pub = await crypto.subtle.importKey('raw', Buffer.from(k, 'base64url'), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, Buffer.from(s, 'base64url'), Buffer.from(h + '.' + p)));
  assert.equal(JSON.parse(Buffer.from(p, 'base64url')).aud, 'https://fcm.googleapis.com');
  await call('POST', '/sub', { ...sub, days: [null, null, 9] }); assert.equal(rows()[0].days, ',,9');
  const w = rows()[0].next_at; status = 201; await send(env, w); assert.equal(new Date(rows()[0].next_at).getUTCDate(), 9);
  status = 410; await send(env, rows()[0].next_at); assert.equal(rows().length, 0);
});

test('νούμερα: μόνο μετρητές, με κωδικό', async () => {
  const hit = (e, origin = O) => worker.fetch(new Request('https://w.dev/hit', { method: 'POST', headers: { Origin: origin }, body: e }), env);
  for (const e of ['open', 'open', 'icon', 'month']) assert.equal((await hit(e)).status, 204);
  assert.equal((await hit('income=2500')).status, 400); assert.equal((await hit('open', 'https://evil.example')).status, 403);
  const r = sql.prepare('SELECT * FROM counts ORDER BY event').all();
  assert.deepEqual(r.map(x => [x.event, x.n]), [['icon', 1], ['month', 1], ['open', 2]]); assert.deepEqual(Object.keys(r[0]), ['day', 'event', 'n']);
  const see = (key, e = { ...env, STATS_KEY: 'correct-horse-1' }) => worker.fetch(new Request('https://w.dev/stats', key == null ? {} : { method: 'POST', body: new URLSearchParams({ key }) }), e);
  assert.equal((await see('x', env)).status, 503); assert.equal((await see('wrong')).status, 403);
  assert.doesNotMatch(await (await see(null)).text(), /<table/);
  const ok = await see('correct-horse-1'); assert.equal(ok.status, 200); assert.match(await ok.text(), /<td>2<\/td><td>1<\/td><td>0<\/td><td>1<\/td>/);
});
