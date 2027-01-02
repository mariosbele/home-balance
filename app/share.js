// «Μοιράσου»: ζωγραφίζει εικόνα ή PDF πάνω στη συσκευή. Τίποτα δεν ανεβαίνει σε server.
// pct=true σημαίνει «μόνο ποσοστά»: κανένα ποσό, όνομα νοικοκυριού ή επένδυση δεν μπαίνει στο αρχείο.
(function (root) {
  const C = { green: '#2F4A3C', cream: '#F4F1E9', warm: '#E6DFCE', ink: '#1E2620', muted: '#5C655E', line: '#D1D3C8', gold: '#E0B43A' };
  const COL = ['#167A50', '#C27A12', '#3E68B8', '#C2503A', '#8A5BB5']; // ίδια σειρά με --c1…--c5 του app.css
  const SANS = 'Manrope,system-ui,sans-serif', SERIF = 'Literata,Georgia,serif';
  const H = root.HB, eur = H.eur, P = n => Math.round(n * 100) + '%', S1 = k => H.S[+k.slice(5) - 1];
  const font = (c, size, w = 400, fam = SANS) => { c.font = `${w} ${size}px ${fam}`; };
  const fit = (c, t, max) => { t = String(t); if (c.measureText(t).width <= max) return t; while (t && c.measureText(t + '…').width > max) t = t.slice(0, -1); return t.trimEnd() + '…'; };
  function text(c, t, x, y, o = {}) {
    font(c, o.f || 15, o.w, o.fam); c.fillStyle = o.col || C.ink; c.textAlign = o.a || 'left';
    c.fillText(o.max ? fit(c, t, o.max) : t, x, y);
  }
  const width = (c, t, f, w, fam) => { font(c, f, w, fam); return c.measureText(t).width; };
  function wrap(c, t, max) { const out = ['']; for (const w of t.split(' ')) { const l = out.at(-1), n = l ? l + ' ' + w : w; if (l && c.measureText(n).width > max) out.push(w); else out[out.length - 1] = n; } return out; }
  const box = (c, x, y, w, h, r, col) => { if (w <= 0 || h <= 0) return; c.fillStyle = col; c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); c.fill(); };
  const rule = (c, x, y, w, col = C.line) => { c.fillStyle = col; c.fillRect(x, y, w, 1); };

  // --- κομμάτια της σελίδας: το καθένα ξέρει το ύψος του (h) και ζωγραφίζεται στο (x, y) με d
  const title = (c, t, w, f) => ({ h: f * 2.3, d: (x, y) => text(c, t, x, y + f * 1.35, { f: f * 1.4, w: 500, fam: SERIF, col: C.green, max: w }) });
  const stack = (...bs) => { bs = bs.filter(Boolean); return { h: H.sum(bs.map(b => b.h)), d: (x, y) => { for (const b of bs) { b.d(x, y); y += b.h; } } }; };
  const pair = (gap, w, a, b) => ({ h: Math.max(a.h, b.h), d: (x, y) => { a.d(x, y); b.d(x + w + gap, y); } });
  const note = (c, t, w, f) => { font(c, f * .9); const ls = wrap(c, t, w); return { h: ls.length * f * 1.35 + f * .5, d: (x, y) => ls.forEach((l, i) => text(c, l, x, y + f * (1.1 + i * 1.35), { f: f * .9, col: C.muted })) }; };
  // γραμμές: [όνομα, τιμή, έντονη]
  const rows = (c, list, w, f) => ({ h: list.length * f * 2.25, d: (x, y) => list.forEach(([l, v, b], i) => {
    const Y = y + i * f * 2.25, o = { f: b ? f * 1.1 : f, w: b ? 700 : 400, col: b ? C.green : C.ink }, vw = width(c, v, o.f, 700);
    text(c, l, x, Y + f * 1.45, { ...o, max: w - vw - f }); text(c, v, x + w, Y + f * 1.45, { ...o, w: 700, a: 'right' });
    if (i < list.length - 1) rule(c, x, Y + f * 2.2, w);
  }) });
  function goals(c, s, pct, w, f) {
    const g = s.goals.filter(x => x.target > 0), rh = f * 4.1;
    return { h: g.length * rh, d: (x, y) => g.forEach((q, i) => {
      const r = H.goal(s, q), Y = y + i * rh, eta = r.months === 0 ? 'Ολοκληρώθηκε' : r.months ? 'Εκτίμηση: ' + H.short(r.done) : '';
      text(c, q.name, x, Y + f * 1.2, { f, w: 600, max: w - f * 4 }); text(c, P(r.progress), x + w, Y + f * 1.2, { f, w: 700, a: 'right' });
      box(c, x, Y + f * 1.75, w, f * .65, f * .33, C.warm); box(c, x, Y + f * 1.75, w * r.progress, f * .65, Math.min(f * .33, w * r.progress / 2), C.green);
      text(c, [pct ? '' : `${eur(r.cur)} από ${eur(q.target)}`, eta].filter(Boolean).join(' · '), x, Y + f * 3.4, { f: f * .87, col: C.muted, max: w });
    }) };
  }
  const assets = (c, s, w, f) => { const v = H.sum(s.assets.map(a => a.value)), k = H.sum(s.assets.map(a => a.cost)), g = v - k;
    return rows(c, [...s.assets.map(a => { const p = a.value - a.cost; return [a.name || 'Επένδυση', `${eur(a.value)} (${p < 0 ? '−' : '+'}${eur(Math.abs(p))})`]; }), [g < 0 ? 'Ζημία' : 'Κέρδος', eur(Math.abs(g)), true]], w, f); };

  // Ομαδικές μπάρες ανά μήνα. Με ποσά: εισόδημα, έξοδα, αποταμίευση. Με ποσοστά: έξοδα και αποταμίευση ως μέρος του εισοδήματος.
  function flow(c, list, pct, w, h, f) {
    const ser = pct ? [['Έξοδα', r => r.income ? r.out / r.income : 0, COL[1]], ['Αποταμίευση', r => r.pct, COL[2]]]
      : [['Εισόδημα', r => r.income, COL[0]], ['Έξοδα', r => r.out, COL[1]], ['Αποταμίευση', r => r.saved, COL[2]]];
    const mx = Math.max(pct ? .01 : 1, ...list.flatMap(x => x.r ? ser.map(q => q[1](x.r)) : []));
    const raw = mx / 4, p = 10 ** Math.floor(Math.log10(raw)), st = [1, 2, 2.5, 5, 10].find(m => m * p >= raw * .999) * p, n = Math.ceil(mx / st - 1e-9), top = n * st;
    const lab = v => pct ? Math.round(v * 100) + '%' : Math.round(v).toLocaleString('el-GR') + (v ? '' : ' €');
    const leg = f * 2, ax = f * 1.8;
    return { h: h + leg + ax, d: (x, y) => {
      let lx = x; for (const [l, , col] of ser) { box(c, lx, y + f * .35, f * .8, f * .8, f * .2, col); text(c, l, lx + f * 1.15, y + f * 1.1, { f: f * .9 }); lx += width(c, l, f * .9) + f * 2.4; }
      const t = y + leg + f * .4, H0 = h - f * .4, L = Math.max(...Array.from({ length: n + 1 }, (_, i) => width(c, lab(i * st), f * .8))) + f * .7;
      const Y = v => t + H0 * (1 - v / top);
      for (let i = 0; i <= n; i++) { rule(c, x + L, Math.round(Y(i * st)), w - L, i ? C.line : '#8b958e'); text(c, lab(i * st), x + L - f * .7, Y(i * st) + f * .28, { f: f * .8, col: C.muted, a: 'right' }); }
      const bw = (w - L) / list.length, b = Math.min(f * 1.35, bw * .8 / ser.length);
      list.forEach((q, i) => {
        const cx = x + L + bw * (i + .5);
        text(c, S1(q.k), cx, t + H0 + f * 1.35, { f: f * .87, col: C.muted, a: 'center' });
        if (!q.r) return text(c, '–', cx, t + H0 - f * .5, { f, col: C.muted, a: 'center' });
        ser.forEach(([, val, col], j) => { const v = val(q.r), bh = Y(0) - Y(v), r = Math.min(4, bh); box(c, cx + (j - ser.length / 2) * b + 1, Y(v), b - 2, bh, [r, r, 0, 0], col); });
      });
    } };
  }
  function pie(c, names, cats, pct, w, f, R = Math.min(w * .21, f * 6)) {
    const total = H.sum(cats), ps = cats.map((v, i) => ({ v, i, f: v / total })).filter(x => x.v > 0), rh = f * 2.1, h = Math.max(R * 2, ps.length * rh);
    return { h: h + f * .6, d: (x, y) => {
      const cx = x + R, cy = y + h / 2; let a = -Math.PI / 2;
      for (const q of ps) {
        const b = a + q.f * 2 * Math.PI, m = (a + b) / 2, one = ps.length === 1;
        c.beginPath(); if (!one) c.moveTo(cx, cy); c.arc(cx, cy, R, a, b); c.closePath(); c.fillStyle = COL[q.i]; c.fill(); if (!one) { c.strokeStyle = C.cream; c.lineWidth = 2; c.lineJoin = 'round'; c.stroke(); }
        a = b;
      }
      const lx = x + R * 2 + f * 1.7, lw = x + w - lx, y0 = y + (h - ps.length * rh) / 2;
      ps.forEach((q, i) => {
        const Y = y0 + i * rh + f * 1.35, v = (q.f < .005 ? '<1%' : P(q.f)) + (pct ? '' : ' · ' + eur(q.v)), vw = width(c, v, f, 700);
        box(c, lx, Y - f * .72, f * .75, f * .75, f * .2, COL[q.i]); text(c, names[q.i], lx + f * 1.2, Y, { f, max: lw - vw - f * 1.7 }); text(c, v, x + w, Y, { f, w: 700, a: 'right' });
      });
    } };
  }
  function table(c, head, body, w, f) {
    const cw = (w - w * .28) / (head.length - 1), rh = f * 2;
    return { h: (body.length + 1) * rh, d: (x, y) => [head, ...body].forEach((r, i) => {
      r.forEach((v, j) => text(c, v, j ? x + w * .28 + cw * j : x, y + i * rh + f * 1.3, { f: i ? f : f * .9, w: !i || j === r.length - 1 ? 700 : 400, col: i ? C.ink : C.muted, a: j ? 'right' : 'left' }));
      rule(c, x, y + (i + 1) * rh - 1, w);
    }) };
  }

  // --- τι λέει κάθε αναφορά
  const MINUS = v => '−' + eur(v);
  // Ποσοστά που αθροίζουν ακριβώς στο 100, με την αποταμίευση ίδια με τον μεγάλο αριθμό
  function shares(parts, r) {
    const saved = Math.round(r.pct * 100), raw = parts.map(v => v / r.income * 100);
    if (r.short) return raw.map(Math.round);
    const out = raw.map(Math.floor); let left = 100 - saved - H.sum(out);
    raw.map((v, i) => [v - out[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { out[i]++; left--; } });
    return out;
  }
  function monthRows(s, k, pct) {
    const e = s.entries[k], r = H.month(s.cfg, e), L = ['Σταθερά έξοδα', 'Πιστωτική', 'Ρεύμα', 'Fun'], v = [r.fixed, e.card, e.power, r.fun], end = r.short ? 'Έλλειμμα' : 'Αποταμίευση';
    if (!pct) return [['Εισόδημα', eur(r.income)], ...L.map((l, i) => [l, v[i] ? MINUS(v[i]) : eur(0)]), [end, eur(r.short || r.saved), true]];
    if (!r.income) return [['Χωρίς εισόδημα αυτόν τον μήνα', '–']];
    const q = shares(v, r);
    return [...L.map((l, i) => [l, q[i] + '%']), [end, r.short ? P(r.short / r.income) : P(r.pct), true]];
  }
  function allocRows(s, k, pct) {
    const e = s.entries[k], tot = H.sum(Object.values(e.alloc || {}));
    return Object.entries(e.alloc || {}).filter(x => x[1] > 0).map(([id, v]) => [s.goals.find(g => g.id === id)?.name || 'Παλιός στόχος', pct ? P(v / tot) : eur(v)]);
  }
  const worth = s => [H.sum(s.goals.map(g => H.current(s, g))), H.sum(s.assets.map(a => a.value))];
  const covered = s => { const g = s.goals.filter(x => x.target > 0), t = H.sum(g.map(x => x.target)); return t ? H.sum(g.map(x => Math.min(x.target, Math.max(0, H.current(s, x))))) / t : 0; };
  const rate = list => { const r = list.filter(x => x.r).map(x => x.r), i = H.sum(r.map(x => x.income)); return { n: r.length, saved: H.sum(r.map(x => x.saved)), pct: i ? H.sum(r.map(x => x.saved)) / i : 0 }; };
  function monthHero(s, k, pct) {
    const r = H.month(s.cfg, s.entries[k]);
    return { h1: H.name(k), big: pct ? P(r.pct) : eur(r.saved), p: r.short ? 'Τα έξοδα ξεπέρασαν το εισόδημα.' : pct ? 'του εισοδήματος έγινε αποταμίευση.' : `αποταμίευση, ${P(r.pct)} του εισοδήματος.` };
  }
  function hero(s, what, k, list, pct) {
    if (what === 'month') return monthHero(s, k, pct);
    if (what === 'goals') { const [a, b] = worth(s); return pct ? { h1: 'Οι στόχοι μου', big: P(covered(s)), p: 'της διαδρομής, σε όλους τους στόχους μαζί.' } : { h1: 'Καθαρή θέση', big: eur(a + b), p: `${eur(a)} σε αποταμιεύσεις, ${eur(b)} σε επενδύσεις.` }; }
    const q = rate(list), span = q.n === 1 ? H.name(list.find(x => x.r).k) : S1(list[0].k) + (list[0].k.slice(0, 4) === list.at(-1).k.slice(0, 4) ? '' : ' ' + list[0].k.slice(0, 4)) + ' έως ' + H.short(list.at(-1).k), m = q.n === 1 ? '1 μήνα' : q.n + ' μήνες';
    return { h1: span, big: pct ? P(q.pct) : eur(q.saved), p: pct ? `του εισοδήματος έγινε αποταμίευση, σε ${m}.` : `αποταμίευση σε ${m}, ${P(q.pct)} του εισοδήματος.` };
  }
  function parts(c, s, what, k, list, pct, names, w, f) {
    const T = t => title(c, t, w, f), cats = s.entries[k]?.cats, out = [];
    if (what === 'month') {
      out.push(stack(T(pct ? 'Πού πήγε το εισόδημα' : 'Πώς βγήκε'), rows(c, monthRows(s, k, pct), w, f)));
      const a = allocRows(s, k, pct); if (a.length) out.push(stack(T('Πού πήγε η αποταμίευση'), rows(c, a, w, f)));
    } else if (what === 'goals') {
      if (s.goals.some(g => g.target > 0)) out.push(stack(T('Στόχοι'), goals(c, s, pct, w, f)));
      if (!pct && s.assets.length) out.push(stack(T('Επενδύσεις'), assets(c, s, w, f)));
    } else {
      out.push(stack(T(pct ? 'Έξοδα και αποταμίευση' : 'Εισόδημα, έξοδα, αποταμίευση'), flow(c, list, pct, w, f * 11, f), note(c, pct ? 'Ως ποσοστό του εισοδήματος. Το υπόλοιπο είναι το Fun.' : 'Τα έξοδα δεν περιλαμβάνουν το Fun.', w, f)));
      if (cats && H.sum(cats) > 0) out.push(stack(T('Κατηγορίες πιστωτικής, ' + H.short(k)), pie(c, names, cats, pct, w, f)));
      if (s.goals.some(g => g.target > 0)) out.push(stack(T('Πρόοδος στόχων'), goals(c, s, pct, w, f)));
    }
    return out;
  }

  // --- σελίδες
  const canvas = (w, h, scale) => { const e = document.createElement('canvas'); e.width = Math.round(w * scale); e.height = Math.round(h * scale); const c = e.getContext('2d'); c.scale(scale, scale); c.fillStyle = C.cream; c.fillRect(0, 0, w, h); return [e, c]; };
  let logo;
  async function ready() {
    logo ||= new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { logo = null; ok(null); }; i.src = '../logo.png'; });
    await Promise.all(['400 16px Manrope', '700 16px Manrope', '500 16px Literata'].map(f => document.fonts.load(f, 'Αα Aa 0€−')));
    return logo;
  }
  function band(c, img, W, pad, f, o, demo) {
    font(c, f); const ls = wrap(c, o.p, W - pad * 2), h = f * 10.4 + ls.length * f * 1.45;
    c.fillStyle = C.green; c.fillRect(0, 0, W, h);
    const z = f * 2; box(c, pad, f * 1.3, z, z, f * .5, C.cream); if (img) c.drawImage(img, pad + z * .1, f * 1.3 + z * .12, z * .8, z * .8 * img.height / img.width);
    text(c, 'Home Balance', pad + z + f * .6, f * 2.65, { f, w: 600, col: C.cream });
    const side = demo ? 'Παράδειγμα' : o.side; if (side) text(c, side, W - pad, f * 2.65, { f: f * .9, col: demo ? C.gold : C.cream, w: demo ? 700 : 400, a: 'right', max: W / 2 - pad });
    text(c, o.h1, pad, f * 5.5, { f: f * 1.25, fam: SERIF, col: C.cream, max: W - pad * 2 });
    let b = f * 3.9; while (b > f * 2 && width(c, o.big, b, 500, SERIF) > W - pad * 2) b -= 2;
    text(c, o.big, pad, f * 9, { f: b, w: 500, fam: SERIF, col: C.gold });
    ls.forEach((l, i) => text(c, l, pad, f * (10.5 + i * 1.45), { f, col: C.cream }));
    return h + f * .6;
  }
  const bandH = (c, W, pad, f, p) => { font(c, f); return f * 11 + wrap(c, p, W - pad * 2).length * f * 1.45; };
  const date = () => new Date().toLocaleDateString('el-GR', { day: 'numeric', month: 'long', year: 'numeric' });

  // Εικόνα 1080 px πλάτος, τουλάχιστον 4:5
  async function image(s, o) {
    const img = await ready(), W = 540, pad = 30, f = 17, w = W - pad * 2, [, m] = canvas(1, 1, 1), h = { ...hero(s, o.what, o.k, o.list, o.pct), side: o.pct ? '' : s.house };
    const bs = parts(m, s, o.what, o.k, o.list, o.pct, o.names, w, f), top = bandH(m, W, pad, f, h.p), need = top + H.sum(bs.map(b => b.h + 26)) + 74, HH = Math.max(675, Math.ceil(need));
    const [e, c] = canvas(W, HH, 2);
    c.fillStyle = C.green; c.fillRect(0, 0, W, 1); band(c, img, W, pad, f, h, s.demo);
    let y = top + 22; for (const b of parts(c, s, o.what, o.k, o.list, o.pct, o.names, w, f)) { b.d(pad, y); y += b.h + 26; }
    rule(c, pad, HH - 50, w); text(c, 'homebalance.gr', pad, HH - 21, { f: 15, w: 700, col: C.green }); text(c, date(), W - pad, HH - 21, { f: 13, col: C.muted, a: 'right' });
    return [e];
  }
  // Πλήρης αναφορά σε σελίδες Α4. Κάθε ενότητα μένει ολόκληρη σε μία σελίδα.
  async function pages(s, o) {
    const img = await ready(), W = 794, HH = 1123, pad = 52, f = 14.5, w = W - pad * 2, half = (w - 40) / 2, out = [], { k, pct, list, names } = o, foot = 62;
    let c, y;
    const page = () => { const [e, x] = canvas(W, HH, 2.25); out.push(e); c = x; y = 44; };
    const put = (mk, gap = 24) => { let b = mk(); if (y + b.h > HH - foot) { page(); b = mk(); } b.d(pad, y); y += b.h + gap; };
    page();
    y = band(c, img, W, pad, f, { ...monthHero(s, k, pct), side: pct ? '' : s.house }, s.demo) + 18;
    const T = (t, x = w) => title(c, t, x, f), a = allocRows(s, k, pct), cats = s.entries[k].cats, tg = s.goals.some(g => g.target > 0);
    put(() => { const L = stack(T(pct ? 'Πού πήγε το εισόδημα' : 'Πώς βγήκε', half), rows(c, monthRows(s, k, pct), half, f)); return a.length ? pair(40, half, L, stack(T('Πού πήγε η αποταμίευση', half), rows(c, a, half, f))) : L; });
    put(() => stack(T(pct ? 'Έξοδα και αποταμίευση ανά μήνα' : 'Εισόδημα, έξοδα, αποταμίευση ανά μήνα'), flow(c, list, pct, w, 180, f), note(c, pct ? 'Ως ποσοστό του εισοδήματος. Το υπόλοιπο είναι το Fun.' : 'Τα έξοδα δεν περιλαμβάνουν το Fun.', w, f)));
    if (cats && H.sum(cats) > 0) put(() => stack(T('Κατηγορίες πιστωτικής, ' + H.name(k)), pie(c, names, cats, pct, w, f, 78)));
    if (tg) put(() => stack(T('Στόχοι'), goals(c, s, pct, w, f)));
    if (!pct) { const [v, i] = worth(s); put(() => stack(T('Καθαρή θέση'), rows(c, [['Αποταμιεύσεις', eur(v)], ['Επενδύσεις', eur(i)], ['Σύνολο', eur(v + i), true]], w, f))); if (s.assets.length) put(() => stack(T('Επενδύσεις'), assets(c, s, w, f))); }
    const ks = H.keys(s).slice(-12).reverse();
    put(() => stack(T(ks.length === 1 ? 'Ο μήνας' : ks.length === 12 ? 'Οι τελευταίοι 12 μήνες' : 'Όλοι οι μήνες'), table(c, pct ? ['Μήνας', 'Έξοδα', 'Fun', 'Αποταμίευση'] : ['Μήνας', 'Εισόδημα', 'Έξοδα', 'Fun', 'Αποταμίευση'],
      ks.map(x => { const r = H.month(s.cfg, s.entries[x]), q = v => r.income ? P(v / r.income) : '–'; return pct ? [H.name(x), q(r.out), q(r.fun), q(r.saved)] : [H.name(x), eur(r.income), eur(r.out), eur(r.fun), eur(r.saved)]; }), w, f)));
    out.forEach((e, i) => { const x = e.getContext('2d'); rule(x, pad, HH - 46, w); text(x, 'homebalance.gr', pad, HH - 24, { f: 12.5, w: 700, col: C.green }); text(x, `${date()} · Δεν αποτελεί εξατομικευμένη οικονομική συμβουλή · ${i + 1}/${out.length}`, W - pad, HH - 24, { f: 11, col: C.muted, a: 'right' }); });
    return out;
  }
  const blob = (e, type, q) => new Promise((ok, no) => e.toBlob(b => b ? ok(b) : no(Error('canvas')), type, q));
  // Ελάχιστο PDF: μία εικόνα JPEG ανά σελίδα Α4, χωρίς βιβλιοθήκη τρίτου
  async function pdf(cs, name) {
    const js = await Promise.all(cs.map(e => blob(e, 'image/jpeg', .93))), bits = [], off = [], enc = new TextEncoder(); let n = 0;
    const add = (...xs) => { for (const x of xs) { const b = typeof x === 'string' ? enc.encode(x) : x; bits.push(b); n += b.size ?? b.length; } };
    const obj = (i, ...xs) => { off[i] = n; add(i + ' 0 obj\n', ...xs, '\nendobj\n'); };
    const hex = '<FEFF' + [...name].map(x => x.charCodeAt(0).toString(16).padStart(4, '0')).join('') + '>', draw = 'q 595.28 0 0 841.89 0 0 cm /I Do Q';
    add('%PDF-1.4\n');
    obj(1, '<</Type/Catalog/Pages 2 0 R/Lang(el-GR)/ViewerPreferences<</DisplayDocTitle true>>>>');
    obj(2, `<</Type/Pages/Count ${cs.length}/Kids[${cs.map((_, i) => 4 + i * 3 + ' 0 R').join(' ')}]>>`);
    obj(3, `<</Title${hex}>>`);
    cs.forEach((e, i) => { const a = 4 + i * 3;
      obj(a, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 595.28 841.89]/Resources<</XObject<</I ${a + 2} 0 R>>>>/Contents ${a + 1} 0 R>>`);
      obj(a + 1, `<</Length ${draw.length}>>\nstream\n${draw}\nendstream`);
      obj(a + 2, `<</Type/XObject/Subtype/Image/Width ${e.width}/Height ${e.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${js[i].size}>>\nstream\n`, js[i], '\nendstream'); });
    const x = n; add(`xref\n0 ${off.length}\n0000000000 65535 f \n` + off.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<</Size ${off.length}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${x}\n%%EOF\n`);
    return new Blob(bits, { type: 'application/pdf' });
  }
  root.HBShare = { image, pages, pdf, png: cs => blob(cs[0], 'image/png') };
})(globalThis);
