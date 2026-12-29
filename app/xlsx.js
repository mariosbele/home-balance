// Διαβάζει το HomeBalance.xlsx μέσα στη συσκευή, χωρίς βιβλιοθήκες και χωρίς αποστολή του αρχείου.
(function (root) {
  async function unzip(buf) {
    const d = new DataView(buf), u = new Uint8Array(buf), files = {};
    let e = buf.byteLength - 22;
    while (e >= 0 && d.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw Error('zip');
    let p = d.getUint32(e + 16, true);
    for (let n = d.getUint16(e + 10, true); n--;) {
      const nl = d.getUint16(p + 28, true), at = d.getUint32(p + 42, true);
      files[new TextDecoder().decode(u.subarray(p + 46, p + 46 + nl))] = { m: d.getUint16(p + 10, true), size: d.getUint32(p + 20, true), at };
      p += 46 + nl + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
    }
    return async name => {
      const f = files[name]; if (!f) return null;
      const s = f.at + 30 + d.getUint16(f.at + 26, true) + d.getUint16(f.at + 28, true), raw = u.subarray(s, s + f.size);
      const txt = f.m ? await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : new TextDecoder().decode(raw);
      return new DOMParser().parseFromString(txt, 'text/xml');
    };
  }
  const all = (n, t) => [...n.getElementsByTagNameNS('*', t)];
  async function sheets(buf) {
    const get = await unzip(buf), wb = await get('xl/workbook.xml'), rel = await get('xl/_rels/workbook.xml.rels'), ss = await get('xl/sharedStrings.xml');
    const str = ss ? all(ss, 'si').map(x => all(x, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('')) : [];
    const path = Object.fromEntries(all(rel, 'Relationship').map(r => [r.getAttribute('Id'), r.getAttribute('Target')]));
    const out = {};
    for (const sh of all(wb, 'sheet')) {
      const id = sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'), t = path[id] || '';
      const x = await get(t[0] === '/' ? t.slice(1) : 'xl/' + t); if (!x) continue;
      const rows = [];
      for (const c of all(x, 'c')) {
        const [, col, row] = c.getAttribute('r').match(/([A-Z]+)(\d+)/), v = all(c, 'v')[0], ty = c.getAttribute('t');
        const val = ty === 's' ? str[+v?.textContent] : ty === 'inlineStr' ? all(c, 't').map(q => q.textContent).join('') : v ? (ty === 'str' || ty === 'e' ? v.textContent : +v.textContent) : null;
        if (val != null && val !== '') (rows[row] ||= {})[[...col].reduce((n, k) => n * 26 + k.charCodeAt(0) - 64, 0)] = val;
      }
      out[sh.getAttribute('name').trim()] = rows;
    }
    return out;
  }
  const txt = v => String(v ?? '').trim(), n = v => typeof v === 'number' && isFinite(v) ? v : 0;
  // γραμμή και στήλες με βάση τις επικεφαλίδες, ώστε να αντέχει σε μετακινημένες στήλες
  function head(rows, labels, from = 0) {
    for (let i = from; i < rows.length; i++) {
      if (!rows[i]) continue;
      const cs = labels.map(l => Object.keys(rows[i]).find(c => txt(rows[i][c]).startsWith(l)));
      if (cs.every(Boolean)) return { row: i, cs };
    }
    return null;
  }
  async function read(buf) {
    const wb = await sheets(buf), R = wb['Ρυθμίσεις'], I = wb['Ιστορικό'];
    if (!R || !I) throw Error('sheets');
    const s = HB.blank(), find = l => { const r = R.find(x => x && Object.values(x).some(v => txt(v).startsWith(l))); if (!r) return null; const c = Object.keys(r).find(k => txt(r[k]).startsWith(l)); return r[+c + 1]; };
    s.house = txt(find('Όνομα νοικοκυριού')) || s.house; s.cfg.fun = n(find('Fun budget'));
    const F = head(R, ['Περιγραφή', 'Ποσό']); if (!F) throw Error('sheets');
    s.cfg.fixed = [];
    for (let i = F.row + 1; i < R.length && !txt(R[i]?.[F.cs[0]]).startsWith('ΣΥΝΟΛΟ'); i++) if (R[i] && (R[i][F.cs[0]] || R[i][F.cs[1]])) s.cfg.fixed.push({ name: txt(R[i][F.cs[0]]) || 'Έξοδο', amount: n(R[i][F.cs[1]]) });
    const inc = head(R, ['Μήνας #', 'Εισόδημα']), by = [];
    if (inc) for (let i = inc.row + 1; i < R.length; i++) { const m = R[i]?.[inc.cs[0]]; if (m >= 1 && m <= 12) by[m] = n(R[i][inc.cs[1]]); }
    // το συχνότερο ποσό γίνεται το βασικό εισόδημα, τα υπόλοιπα (δώρα, επιδόματα) μένουν ανά μήνα
    const list = by.filter(v => v != null), mode = list.slice().sort((a, b) => list.filter(x => x === b).length - list.filter(x => x === a).length)[0] || 0;
    s.cfg.income = mode; s.cfg.incomeBy = {}; by.forEach((v, m) => { if (v !== mode) s.cfg.incomeBy[m] = v; });
    const G = head(R, ['Κατηγορία', 'Στόχος', '%']); s.goals = [];
    if (G) for (let i = G.row + 1; i < R.length && !txt(R[i]?.[G.cs[0]]).startsWith('Άθροισμα'); i++) if (txt(R[i]?.[G.cs[0]])) s.goals.push({ id: 'x' + i, name: txt(R[i][G.cs[0]]), target: n(R[i][G.cs[1]]), pct: HB.cents(n(R[i][G.cs[2]]) * 100), base: 0 });
    const cats = {}, K = wb['Κατηγορίες'] && head(wb['Κατηγορίες'], ['Έτος', 'Μήνας', 'Σούπερ', 'Φαγητό', 'Μεταφορές', 'Υγεία', 'Άλλα']);
    if (K) wb['Κατηγορίες'].slice(K.row + 1).forEach(r => { const y = r?.[K.cs[0]], m = r?.[K.cs[1]]; if (y && m) { const k = y + '-' + String(m).padStart(2, '0'); cats[k] = K.cs.slice(2).map((c, i) => HB.cents((cats[k]?.[i] || 0) + n(r[c]))); } });
    const H = head(I, ['Έτος', 'Μήνας', 'Εισόδημα (κ', 'Πιστωτική', 'Ρεύμα']) || head(I, ['Έτος', 'Μήνας', 'Εισόδημα', 'Πιστωτική', 'Ρεύμα']); if (!H) throw Error('sheets');
    for (const r of I.slice(H.row + 1)) {
      const y = r?.[H.cs[0]], m = r?.[H.cs[1]], c = r?.[H.cs[3]], p = r?.[H.cs[4]];
      if (!(y > 2000 && y < 2200 && m >= 1 && m <= 12) || (typeof c !== 'number' && typeof p !== 'number')) continue;
      const k = y + '-' + String(m).padStart(2, '0');
      HB.close(s, k, { card: n(c), power: n(p), income: typeof r[H.cs[2]] === 'number' ? r[H.cs[2]] : null, cats: cats[k] || null });
    }
    const A = wb['Αποταμιεύσεις'] && head(wb['Αποταμιεύσεις'], ['Κατηγορία', 'Τρέχον']);
    for (const g of s.goals) { const r = A && wb['Αποταμιεύσεις'].slice(A.row + 1).find(x => x && txt(x[A.cs[0]]) === g.name); g.base = HB.cents(n(r?.[A.cs[1]]) - HB.got(s, g.id)); }
    const V = wb['Επενδύσεις'] && head(wb['Επενδύσεις'], ['Asset', 'Τρέχουσα αξία', 'Συν. κόστος']);
    if (V) for (const r of wb['Επενδύσεις'].slice(V.row + 1)) { const nm = txt(r?.[V.cs[0]]); if (nm.startsWith('ΣΥΝΟΛΟ')) break; if (nm) s.assets.push({ name: nm, value: n(r[V.cs[1]]), cost: n(r[V.cs[2]]) }); }
    return s;
  }
  root.HBExcel = { read };
})(self);
