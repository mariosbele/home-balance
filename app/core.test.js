// node app/core.test.js : συγκρίνει με το παράδειγμα του HomeBalance.xlsx (Απρ/Μάι 2026)
require('./core.js'); const a = require('assert'), H = globalThis.HB;
const s = { cfg: { income: 2500, fun: 600, fixed: [550,30,100,18].map(amount => ({ amount })) }, notify: {}, entries: {},
  goals: [['Σπίτι',40000,50,17500],['Ασφαλείας',9000,20,1500],['Ταξίδια',5000,20,500],['Παιδικά',3000,10,200]].map(([name,target,pct,cur],i) => ({ id:'g'+i, name, target, pct, base:cur })) };
const ap = H.close(s,'2026-04',{card:352,power:55}), my = H.close(s,'2026-05',{card:604,power:71});
a.equal(ap.out,1105); a.equal(ap.saved,795); a.equal(my.out,1373); a.equal(my.saved,527); a.equal(my.pct.toFixed(4),'0.2108');
a.equal(H.pace(s),661); a.deepEqual(s.entries['2026-05'].alloc,{g0:263.5,g1:105.4,g2:105.4,g3:52.7});
s.goals.forEach(g => g.base -= H.got(s,g.id)); // «τρέχον» όπως στο Excel
a.deepEqual(s.goals.map(g => { const r=H.goal(s,g,'2026-05'); return [r.months,H.short(r.done)]; }), [[69,'Φεβ 2032'],[57,'Φεβ 2031'],[35,'Απρ 2029'],[43,'Δεκ 2029']]);
// στενός μήνας: το Fun μειώνεται, η αποταμίευση μένει 0
a.deepEqual((({fun,saved,short})=>({fun,saved,short}))(H.month(s.cfg,{card:1500,power:100})),{fun:202,saved:0,short:0});
a.equal(H.month(s.cfg,{card:2000,power:100}).short,298);
// αλλαγή ρυθμίσεων και διόρθωση παλιού μήνα δεν ξαναγράφουν το ιστορικό
s.cfg.fun=300; s.goals[0].pct=10; a.equal(H.month(s.cfg,s.entries['2026-05']).saved,527);
H.close(s,'2026-05',{card:504,power:71}); a.equal(s.entries['2026-05'].alloc.g0,313.5);
// ημέρες ειδοποιήσεων: πάντα σε σειρά και έως 28
a.deepEqual(H.order([6,5,7],0),[6,7,8]);a.deepEqual(H.order([3,5,4],2),[2,3,4]);a.deepEqual(H.order([26,5,7],0),[26,27,28]);a.deepEqual(H.order([3,5,3],2),[1,2,3]);
a.deepEqual(H.order([6,null,7],0),[6,null,7]);a.deepEqual(H.order([9,null,7],0),[9,null,10]);a.deepEqual(H.order([null,null,28],2),[null,null,28]);a.deepEqual(H.order([3,null,7],1),[3,null,7]);a.deepEqual(H.slot([3,5,7],0),[1,26]);a.deepEqual(H.slot([null,5,null],1),[1,28]);
a.equal(H.kind([3,null,7],6),'fill');a.equal(H.kind([null,5,null],2),'remind');a.equal(H.kind([null,null,7],9),'result');
a.deepEqual(H.upgrade({notify:{day:10}}).notify.days,[10,12,14]);a.deepEqual([3,4,5,6,7,20].map(d=>H.kind([3,5,7],d)),['fill','fill','remind','remind','result','result']);
console.log('OK');
// παλιές πέντε κατηγορίες σε τέσσερις: ίδιο σύνολο, τίποτα δεν εμφανίζεται ως καύσιμα, δεύτερη φορά δεν αλλάζει κάτι
{ const o = { notify: { days: [3,5,7] }, entries: { '2026-05': { cats: [100.5,40,15,32,20.1] }, '2026-06': { cats: null }, '2026-07': { cats: [1,2,3,4] } } };
  H.upgrade(H.upgrade(o)); const e = o.entries; a.deepEqual(e['2026-05'].cats,[100.5,0,32,75.1]); a.deepEqual(e['2026-05'].cats5,[100.5,40,15,32,20.1]); a.equal(e['2026-06'].cats,null); a.deepEqual(e['2026-07'].cats,[1,2,3,4]); }
