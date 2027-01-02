// Home Balance: οι υπολογισμοί της μεθόδου, ίδιοι με το Excel. Χωρίς UI, ώστε να ελέγχονται μόνοι τους.
(function (root) {
  const M = ['Ιανουάριος','Φεβρουάριος','Μάρτιος','Απρίλιος','Μάιος','Ιούνιος','Ιούλιος','Αύγουστος','Σεπτέμβριος','Οκτώβριος','Νοέμβριος','Δεκέμβριος'];
  const S = ['Ιαν','Φεβ','Μάρ','Απρ','Μάι','Ιούν','Ιούλ','Αύγ','Σεπ','Οκτ','Νοέ','Δεκ'];
  const key = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  const sum = a => a.reduce((x, y) => x + y, 0);
  const cents = n => Math.round(n * 100) / 100;
  // key μήνα: "2026-05"
  const add = (k, n) => { const [y, m] = k.split('-').map(Number), t = y * 12 + m - 1 + n; return Math.floor(t / 12) + '-' + String(t % 12 + 1).padStart(2, '0'); };
  const name = k => M[+k.slice(5) - 1] + ' ' + k.slice(0, 4);
  const short = k => S[+k.slice(5) - 1] + ' ' + k.slice(0, 4);

  // Αποταμίευση = Εισόδημα − Έξοδα − Fun, με Fun = MIN(budget, διαθέσιμο) και ποτέ αρνητική αποταμίευση
  const income = (cfg, k) => { const v = (cfg.incomeBy || {})[+k.slice(5)]; return v == null ? cfg.income : v; };
  function month(cfg, e) {
    const income = e.income == null ? cfg.income : e.income;
    const fixed = e.fixed == null ? sum(cfg.fixed.map(f => f.amount)) : e.fixed;
    const fun0 = e.fun == null ? cfg.fun : e.fun;
    const out = cents(fixed + e.card + e.power);
    const fun = Math.max(0, Math.min(fun0, cents(income - out)));
    const saved = Math.max(0, cents(income - out - fun));
    return { income, fixed, out, fun, saved, short: Math.max(0, cents(out - income)), pct: income ? saved / income : 0 };
  }
  const keys = s => Object.keys(s.entries).sort();
  // μέσος όρος των τελευταίων έως 6 μηνών, έως και τον μήνα k
  function pace(s, k) {
    const ks = keys(s).filter(x => !k || x <= k).slice(-6);
    return ks.length ? sum(ks.map(x => month(s.cfg, s.entries[x]).saved)) / ks.length : 0;
  }
  // Στο κλείσιμο ο μήνας «παγώνει» εισόδημα, σταθερά, fun και κατανομή: αλλαγή ρυθμίσεων δεν πειράζει το ιστορικό
  function close(s, k, inp) {
    const old = s.entries[k];
    const base = { income: inp.income == null ? income(s.cfg, k) : inp.income, card: inp.card, power: inp.power,
      fixed: old ? old.fixed : sum(s.cfg.fixed.map(f => f.amount)), fun: old ? old.fun : s.cfg.fun, cats: inp.cats || null };
    const r = month(s.cfg, base);
    base.alloc = {};
    const pct = old && old.pct ? old.pct : Object.fromEntries(s.goals.map(g => [g.id, g.pct]));
    base.pct = pct;
    for (const id in pct) base.alloc[id] = cents(r.saved * pct[id] / 100);
    s.entries[k] = base;
    return r;
  }
  // τρέχον στόχου = αρχικό ποσό + ό,τι του κατανεμήθηκε από τους μήνες
  const got = (s, id) => sum(Object.values(s.entries).map(e => (e.alloc && e.alloc[id]) || 0));
  const current = (s, g) => cents(g.base + got(s, g.id));
  // η εκτίμηση μετρά από τον σημερινό μήνα, όπως στο Excel
  function goal(s, g, from) {
    const cur = current(s, g), rate = pace(s) * g.pct / 100, left = Math.max(0, g.target - cur);
    const n = left === 0 ? 0 : rate > 0 ? Math.ceil(left / rate) : null;
    return { cur, left, rate, months: n, done: n ? add(from || key(new Date()), n) : null, progress: g.target ? Math.min(1, cur / g.target) : 0 };
  }
  const eur = n => Math.round(n).toLocaleString('el-GR') + '\u00a0€';
  // Κείμενο ειδοποίησης: γράφεται ΠΑΝΩ στη συσκευή, από τα τοπικά δεδομένα
  // kind: fill (προτροπή), remind (υπενθύμιση), result (αποτέλεσμα)
  function note(s, k, kind) {
    const e = s.entries[k], mn = name(k).split(' ')[0];
    if (!e) return {
      fill: { title: 'Ώρα για τη γραμμή του μήνα', body: 'Βγήκαν πιστωτική και ρεύμα; Συμπλήρωσε τον μήνα «' + mn + '» σε 2 λεπτά.' },
      remind: { title: 'Ο ' + mn + ' περιμένει ακόμη', body: 'Δύο ποσά λείπουν: πιστωτική και ρεύμα. Θέλει 2 λεπτά.' },
      result: { title: mn + ': δεν βγήκε αποτέλεσμα', body: 'Ο μήνας δεν έχει συμπληρωθεί. Γράψε τα δύο ποσά και το βλέπεις αμέσως.' },
    }[kind || 'fill'];
    const r = month(s.cfg, e);
    if (s.notify.hide) return { title: 'Η αναφορά σου είναι έτοιμη', body: mn + ': δες πόσα αποταμίευσες και πού πάνε οι στόχοι σου.' };
    if (r.short) return { title: mn + ': έλλειμμα ' + eur(r.short), body: 'Τα έξοδα πέρασαν το εισόδημα. Δες τι άλλαξε αυτόν τον μήνα.' };
    if (!r.saved) return { title: mn + ': στενός μήνας', body: 'Τα έξοδα καλύφθηκαν, αλλά δεν έμεινε αποταμίευση. Δες πού πήγαν.' };
    const g = s.goals.slice().sort((a, b) => b.pct - a.pct)[0];
    return { title: mn + ': αποταμίευσες ' + eur(r.saved), body: Math.round(r.pct * 100) + '% του εισοδήματος.' + (g ? ' Στόχος «' + g.name + '»: ' + Math.round(goal(s, g).progress * 100) + '%.' : '') };
  }
  const blank = () => ({ v: 1, house: 'Το σπίτι μου', cfg: { income: 0, incomeBy: {}, fun: 0, fixed: [{ name: 'Ενοίκιο / Δόση', amount: 0 }] },
    goals: [{ id: 'g0', name: 'Αποθεματικό ασφαλείας', target: 0, pct: 100, base: 0 }], assets: [], entries: {}, notify: { on: false, days: [3, 5, 7], hour: 20, hide: false } });
  // [προτροπή, υπενθύμιση, αποτέλεσμα], από 1 έως 28 και πάντα σε σειρά. null = δεν τη θέλει.
  const slot = (d, i) => { const on = j => d[j] != null, b = [0, 1, 2].filter(j => j < i && on(j)).length, a = [0, 1, 2].filter(j => j > i && on(j)).length; return [1 + b, 28 - a]; };
  const order = (d, i) => {
    d = d.slice(); if (d[i] == null) return d;
    const [lo, hi] = slot(d, i); d[i] = Math.min(hi, Math.max(lo, d[i]));
    for (let j = i + 1, p = d[i]; j < 3; j++) if (d[j] != null) p = d[j] = Math.max(d[j], p + 1);
    for (let j = i - 1, p = d[i]; j >= 0; j--) if (d[j] != null) p = d[j] = Math.min(d[j], p - 1);
    return d;
  };
  // Κατηγορίες πιστωτικής: σούπερ μάρκετ, καύσιμα, φαρμακείο, άλλα. Οι παλιές ήταν πέντε (σούπερ, φαγητό έξω, μεταφορές, υγεία, άλλα).
  // Η υγεία πάει στο φαρμακείο, το φαγητό έξω και οι μεταφορές στα άλλα. Το σύνολο μένει ίδιο και τα παλιά ποσά κρατιούνται στο cats5.
  const recat = s => { for (const e of Object.values(s.entries || {})) if (e.cats && e.cats.length === 5) { const [a, b, c, d, x] = e.cats.map(v => v || 0); e.cats5 = e.cats; e.cats = [a, 0, d, cents(b + c + x)]; } };
  const upgrade = s => { recat(s); const n = s.notify; if (!Array.isArray(n.days)) { const d = Math.min(24, n.day || 5); n.days = d === 5 ? [3, 5, 7] : [d, d + 2, d + 4]; delete n.day; n.synced = 0; } return s; };
  const kind = (days, day) => ['fill', 'remind', 'result'][[2, 1, 0].find(i => days[i] != null && day >= days[i]) ?? Math.max(0, days.findIndex(x => x != null))];
  root.HB = { slot, order, upgrade, kind, key, income, blank, M, S, sum, cents, add, name, short, month, keys, pace, close, current, got, goal, eur, note };
})(globalThis);
