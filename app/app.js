// Home Balance app: οθόνες και ενέργειες. Οι υπολογισμοί είναι στο core.js.
{
const $=i=>document.getElementById(i),esc=t=>String(t??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),{eur}=HB;
let now=HB.key(new Date());
const uid=()=>'g'+Math.random().toString(36).slice(2,8);
const CATS=['Σούπερ μάρκετ','Καύσιμα','Φαρμακείο','Άλλα'];
function sample(){
  const s={house:'Το σπίτι μου',cfg:{income:2500,fun:600,fixed:[['Ενοίκιο / Δόση',550],['Κινητά / Internet',30],['Ασφάλειες',100],['Συνδρομές',18]].map(([name,amount])=>({name,amount}))},
    goals:[['Σπίτι',40000,50,17500],['Ασφαλείας',15000,20,1500],['Ταξίδια',5000,20,500],['Παιδικά',3000,10,200]].map(([name,target,pct,base],i)=>({id:'g'+i,name,target,pct,base})),
    assets:[{name:'ETF',value:1180,cost:1000},{name:'Αμοιβαίο κεφάλαιο',value:2150,cost:1900}],
    entries:{},demo:true,notify:{on:false,days:[3,5,7],hour:20,hide:false}};
  [[352,55,[190,90,22,50]],[604,71,[260,110,34,200]],[480,96,[225,95,18,142]],[415,62,[205,100,25,85]],[530,58,[245,120,30,135]]].forEach(([card,power,cats],i)=>HB.close(s,HB.add(now,i-5),{card,power,cats}));
  return s;
}
const blank=HB.blank;
const ok=s=>s&&s.cfg&&Array.isArray(s.cfg.fixed)&&Array.isArray(s.goals)&&Array.isArray(s.assets)&&s.entries&&s.notify;
let s,tab='month',sel=null,draft=null,msg='',ask='',found=null,busy=false,fresh=false;
let own=null; // τα δεδομένα του χρήστη, όσο κοιτά το παράδειγμα
const save=()=>own||fresh?Promise.resolve():HBStore.save(s).catch(()=>{push({title:'Δεν αποθηκεύτηκε',body:'Ο browser δεν επιτρέπει αποθήκευση. Δοκίμασε εκτός ιδιωτικής περιήγησης.'})});
// --- συσκευή, εγκατάσταση, ειδοποιήσεις
const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const installed=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
let prompt=null;addEventListener('beforeinstallprompt',e=>{e.preventDefault();prompt=e;if(s&&!draft)draw(1)});
const canPush=()=>!!HB_PUSH&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
const api=async(method,path,body)=>{const x=await fetch(HB_PUSH+path,{method,headers:body?{'Content-Type':'application/json'}:{},body:body&&JSON.stringify(body)});if(!x.ok)throw Error('push '+x.status);return x};
// Νούμερα: στέλνει μόνο μία λέξη (open, icon, install, month). Ποτέ ποσά ή ταυτότητα, και δεν γράφει τίποτα στη συσκευή.
const hit=e=>{if(HB_PUSH&&location.hostname.endsWith('homebalance.gr'))fetch(HB_PUSH+'/hit',{method:'POST',body:e,keepalive:true}).catch(()=>{})};
addEventListener('appinstalled',()=>hit('install'));
const b64=t=>Uint8Array.from(atob(t.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
async function subscribe(){
  const reg=await navigator.serviceWorker.ready;let sub=await reg.pushManager.getSubscription();
  if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64((await(await api('GET','/key')).json()).key)});
  // φεύγουν μόνο: διεύθυνση συσκευής, οι τρεις ημέρες, ώρα, ζώνη ώρας και αν ο μήνας έχει κλείσει, ώστε να έρθει μόνο το αποτέλεσμα
  const d=new Date();
  await api('POST','/sub',{endpoint:sub.endpoint,days:s.notify.days,hour:s.notify.hour,tz:Intl.DateTimeFormat().resolvedOptions().timeZone||'Europe/Athens',closed:!!s.entries[HB.key(d)]});
  s.notify.synced=Date.now();await save();
}
async function unsubscribe(){
  const sub=await(await navigator.serviceWorker.ready).pushManager.getSubscription();
  if(sub){await api('DELETE','/sub',{endpoint:sub.endpoint});await sub.unsubscribe()}
}
const sync=()=>s.notify.on&&canPush()&&Notification.permission==='granted'?subscribe().catch(()=>{s.notify.synced=0;save()}):0;
async function share(name,type,text){
  const f=new File([text],name,{type});
  if((ios||/Android/.test(navigator.userAgent))&&navigator.canShare?.({files:[f]})){try{await navigator.share({files:[f]});return true}catch(e){if(e.name==='AbortError')return false}}
  const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),6e4);return true;
}
const calendar=()=>{const n=s.notify,p=x=>String(x).padStart(2,'0'),now=new Date(),stamp=now.toISOString().replace(/[-:]|\.\d+/g,'');
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Home Balance//EL',...[['fill','Home Balance: γράψε τη γραμμή του μήνα','Πιστωτική και ρεύμα. 2 λεπτά.'],['remind','Home Balance: έγραψες τον μήνα;','Αν ναι, είσαι εντάξει.'],['result','Home Balance: δες το αποτέλεσμα του μήνα','Αποταμίευση, στόχοι και διαγράμματα.']].flatMap(([id,t,d],i)=>{if(n.days[i]==null)return [];const x=new Date(now.getFullYear(),now.getMonth()+(now.getDate()>n.days[i]?1:0),n.days[i]),at=x.getFullYear()+p(x.getMonth()+1)+p(x.getDate())+'T'+p(n.hour);return ['BEGIN:VEVENT','UID:home-balance-'+id+'@homebalance.gr','DTSTAMP:'+stamp,'DTSTART:'+at+'0000','DTEND:'+at+'1000','RRULE:FREQ=MONTHLY;BYMONTHDAY='+n.days[i],'SUMMARY:'+t,'DESCRIPTION:'+d+' https://homebalance.gr/app/','BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:Home Balance','TRIGGER:PT0S','END:VALARM','END:VEVENT']}),'END:VCALENDAR',''].join('\r\n')};
const guide=()=>installed()?'':ios?`<div class="box"><h2>Βάλ' το στο iPhone</h2><ol><li>Άνοιξε το μενού Κοινή χρήση του Safari.</li><li>Διάλεξε «Προσθήκη στην οθόνη Αφετηρίας».</li><li>Άνοιξε το Home Balance από το εικονίδιο.</li></ol><p>Κάν' το πριν γράψεις ποσά: η εγκατεστημένη εφαρμογή κρατά δικά της δεδομένα, χωριστά από το Safari.</p></div>`:prompt?`<div class="box"><h2>Εγκατάσταση στη συσκευή</h2><p>Ανοίγει σαν κανονική εφαρμογή και δουλεύει χωρίς σύνδεση.</p><button class="dark" data-a="install" style="margin-top:12px">Εγκατάσταση</button></div>`:'';
// --- «Μοιράσου»: προεπισκόπηση αυτού ακριβώς που θα σταλεί. Ξεκινά πάντα χωρίς ποσά.
const shareBtn=w=>`<button class="ghost" data-a="share:${w}">Μοιράσου</button>`;
const canSend=()=>{try{return(ios||/Android/.test(navigator.userAgent))&&!!navigator.canShare?.({files:[new File(['x'],'x.png',{type:'image/png'})]})}catch{return false}};
let sh=null;
async function prepare(){
  const o=sh,turn=o.turn=(o.turn||0)+1;o.file=null;$('sh-go').disabled=true;$('sh-err').textContent='';
  for(const b of $('share').querySelectorAll('[aria-pressed]'))b.setAttribute('aria-pressed',b.dataset.a==='shpct:'+(o.pct?1:0)||b.dataset.a==='shpdf:'+(o.pdf?1:0));
  $('sh-tip').textContent=o.pct?'Δεν φαίνεται κανένα ποσό, ούτε το όνομα του νοικοκυριού ή οι επενδύσεις σου. Φαίνονται τα ονόματα των στόχων.':'Φαίνονται όλα τα ποσά. Στείλε το μόνο σε άτομα που εμπιστεύεσαι.';
  try{
    const k=sel&&s.entries[sel]?sel:HB.keys(s).at(-1),d={what:o.what,k,list:k?last6():[],pct:o.pct,names:CATS},cs=await HBShare[o.pdf?'pages':'image'](s,d);
    const b=o.pdf?await HBShare.pdf(cs,'Home Balance, '+HB.name(k)):await HBShare.png(cs);
    if(sh!==o||o.turn!==turn)return; // άλλαξε επιλογή στο μεταξύ
    cs.forEach((c,i)=>{c.setAttribute('role','img');c.setAttribute('aria-label','Προεπισκόπηση'+(cs.length>1?', σελίδα '+(i+1):''))});
    $('sh-view').replaceChildren(...cs);$('sh-view').scrollTop=0;
    o.file={name:`home-balance-${o.what==='goals'&&!o.pdf?'stoxoi-'+now:(o.pdf?'anafora-':o.what==='hist'?'diagrammata-':'')+k}.${o.pdf?'pdf':'png'}`,type:b.type,b};$('sh-go').disabled=false;
  }catch{if(sh===o&&o.turn===turn)$('sh-err').textContent='Δεν μπόρεσα να φτιάξω το αρχείο. Κλείσε και δοκίμασε ξανά.'}
}
const starts=()=>`<div class="acts"><button class="dark" data-a="wipe:blank">Ξεκινάω από το μηδέν</button><label class="file alt">Φέρνω το Excel μου<input type="file" id="xlsx" accept=".xlsx"></label></div>`;
const upcoming=()=>{const d=new Date(),n=s.notify,done=s.entries[HB.key(d)];for(let m=0;m<3;m++)for(let i=0;i<3;i++){if(n.days[i]==null)continue;const x=new Date(d.getFullYear(),d.getMonth()+m,n.days[i],n.hour);if(x>d&&!(m===0&&done&&i<2))return x}};

// 1.234,56 και 1234.56 διαβάζονται σωστά
const num=v=>{v=String(v).trim().replace(/[€\s]/g,'');if(!v)return null;if(v.includes(','))v=v.replace(/\./g,'').replace(',','.');else if(/^\d{1,3}(\.\d{3})+$/.test(v))v=v.replace(/\./g,'');return /^\d+(\.\d+)?$/.test(v)?+v:NaN};
const show=n=>n==null?'':String(n).replace('.',',');
const pend=()=>{const k=HB.keys(s).pop();if(!k)return now;const n=HB.add(k,1);return n<=now?n:null};
const inp=(id,l,v,h='')=>`<label for="${id}">${l} ${h?`<small>${h}</small>`:''}<input id="${id}" inputmode="decimal" autocomplete="off" value="${esc(show(v))}"></label>`;

// έξι ημερολογιακοί μήνες έως τον τελευταίο: ό,τι λείπει μένει κενό, δεν γίνεται μηδέν
const last6=()=>{const k=HB.keys(s).at(-1);return Array.from({length:6},(_,i)=>HB.add(k,i-5)).filter(x=>x>=HB.keys(s)[0]).map(k=>({k,e:s.entries[k],r:s.entries[k]&&HB.month(s.cfg,s.entries[k])}))};
const cols=(list,val,what)=>{const mx=Math.max(1,...list.map(x=>x.e?val(x):0));return `<div class="chart">${list.map(x=>x.e?`<button data-a="sel:${x.k}" class="${x.k===sel?'on':''}" aria-pressed="${x.k===sel}" aria-label="${HB.name(x.k)}, ${what} ${eur(val(x))}"><span class="num">${Math.round(val(x))}</span><i style="height:${val(x)/mx*150}px"></i></button>`:'<span class="gap" title="Δεν έχει συμπληρωθεί">–</span>').join('')}</div><div class="x">${list.map(x=>`<span>${HB.S[+x.k.slice(5)-1]}</span>`).join('')}</div>`};
const SER=[['Εισόδημα','income','--c1'],['Έξοδα','out','--c2'],['Αποταμίευση','saved','--c3']];
function flow(list){
  const W=350,H=200,L=44,B=24,T=8,mx=Math.max(1,...list.flatMap(x=>x.r?[x.r.income,x.r.out]:[])),raw=mx/4,p=10**Math.floor(Math.log10(raw)),st=[1,2,2.5,5,10].find(m=>m*p>=raw)*p,top=Math.ceil(mx/st)*st;
  const y=v=>T+(H-B-T)*(1-v/top),bw=(W-L)/list.length,b=Math.min(17,bw/2-5),cx=i=>L+bw*(i+.5);
  const bar=(x,v,c)=>{const h=y(0)-y(v),q=Math.min(4,h);return v>0?`<path d="M${x} ${y(0)}V${y(v)+q}q0 ${-q} ${q} ${-q}h${b-2*q}q${q} 0 ${q} ${q}V${y(0)}z" fill="var(${c})"/>`:''};
  let g='';for(let v=0;v<=top+1e-6;v+=st)g+=`<path d="M${L} ${y(v)}H${W}" stroke="var(--line)"/><text x="${L-7}" y="${y(v)+4}" text-anchor="end">${Math.round(v).toLocaleString('el-GR')}</text>`;
  let path='',on=false;list.forEach((x,i)=>{if(!x.r){on=false;return}path+=(on?'L':'M')+cx(i)+' '+y(x.r.saved);on=true});
  return `<div class="leg">${SER.map(([l,,c],i)=>`<span><i class="${i===2?'ln':''}" style="background:var(${c})"></i>${l}</span>`).join('')}</div><svg class="flow" viewBox="0 0 ${W} ${H}" role="group" aria-label="Εισόδημα, έξοδα και αποταμίευση ανά μήνα">${list.map((x,i)=>x.k===sel?`<rect x="${L+bw*i}" y="0" width="${bw}" height="${H}" rx="6" fill="var(--warm)"/>`:'').join('')}${g}${list.map((x,i)=>x.r?bar(cx(i)-b-1,x.r.income,'--c1')+bar(cx(i)+1,x.r.out,'--c2'):`<text x="${cx(i)}" y="${y(0)-8}" text-anchor="middle">–</text>`).join('')}<path d="${path}" fill="none" stroke="var(--cream)" stroke-width="5"/><path d="${path}" fill="none" stroke="var(--c3)" stroke-width="2" stroke-linejoin="round"/>${list.map((x,i)=>x.r?`<circle cx="${cx(i)}" cy="${y(x.r.saved)}" r="4.5" fill="var(--c3)" stroke="var(--cream)" stroke-width="2"/>`:'').join('')}${list.map((x,i)=>`<text x="${cx(i)}" y="${H-6}" text-anchor="middle">${HB.S[+x.k.slice(5)-1]}</text>${x.r?`<rect class="hit" x="${L+bw*i}" y="0" width="${bw}" height="${H}" data-a="sel:${x.k}" tabindex="0" role="button" aria-label="${HB.name(x.k)}: ${SER.map(([l,f])=>l+' '+eur(x.r[f])).join(', ')}"/>`:''}`).join('')}</svg>`;
}
// κάθε κατηγορία κρατά πάντα το ίδιο χρώμα
function pie(c,total){
  const C=['--c1','--c2','--c3','--c4','--c5'],pt=(a,r)=>(100+r*Math.sin(a)).toFixed(2)+' '+(100-r*Math.cos(a)).toFixed(2);let a=0;
  const parts=c.map((v,i)=>{const f=v/total,b=a+f*2*Math.PI,mid=(a+b)/2,o={v,i,f,mid,d:f>.9999?'M100 4a96 96 0 1 1-.01 0z':`M100 100L${pt(a,96)}A96 96 0 ${f>.5?1:0} 1 ${pt(b,96)}z`};a=b;return o}).filter(x=>x.v>0);
  return `<div class="pie"><svg viewBox="0 0 200 200" role="img" aria-label="${parts.map(x=>CATS[x.i]+' '+Math.round(x.f*100)+'%').join(', ')}">${parts.map(x=>`<path d="${x.d}" fill="var(${C[x.i]})" stroke="var(--cream)" stroke-width="2" stroke-linejoin="round"><title>${CATS[x.i]}: ${eur(x.v)}</title></path>`).join('')}${parts.filter(x=>x.f>=.08).map(x=>`<text x="${pt(x.f>.9999?0:x.mid,x.f>.9999?0:62).split(' ')[0]}" y="${+pt(x.mid,x.f>.9999?0:62).split(' ')[1]+5}" text-anchor="middle">${Math.round(x.f*100)}%</text>`).join('')}</svg><div>${parts.map(x=>`<div class="row"><span><i style="background:var(${C[x.i]})"></i>${CATS[x.i]}${x.f<.08?` <small>${x.f<.005?'κάτω από 1':Math.round(x.f*100)}%</small>`:''}</span><b>${eur(x.v)}</b></div>`).join('')}</div></div>`;
}
const V={
month(){
  if(draft)return form();
  const ks=HB.keys(s),p=pend();
  if(!sel||!s.entries[sel])sel=ks.at(-1);
  if(!sel){
    if(fresh){$('hero').innerHTML='<h1>Καλώς ήρθες</h1><div class="big">2 λεπτά</div><p>Τόσο θέλει κάθε μήνας. Γράφεις πιστωτική και ρεύμα, βλέπεις πόσα αποταμίευσες.</p>';
      return guide()+`<section><h2>Πώς θέλεις να ξεκινήσεις;</h2><p>Τα ποσά σου μένουν σε αυτή τη συσκευή. Φεύγουν μόνο αν τα μοιραστείς εσύ.</p>${starts()}<p class="err" role="alert">${esc(msg)}</p></section>`+imported()}
    $('hero').innerHTML=`<h1>${esc(s.house)}</h1><div class="big">0 €</div><p>${s.cfg.income?'Όλα έτοιμα. Γράψε τον πρώτο μήνα.':'Όρισε εισόδημα, σταθερά έξοδα και στόχους. Μετά, μία γραμμή τον μήνα.'}</p>`+(s.cfg.income?`<button class="go" data-a="new:${now}">Συμπλήρωσε: ${HB.name(now)}</button>`:'<button class="go" data-a="tab:set">Πάμε στις ρυθμίσεις</button>');return guide()}
  const r=HB.month(s.cfg,s.entries[sel]),e=s.entries[sel];
  $('hero').innerHTML=`<h1>${HB.name(sel)}: αποταμίευσες</h1><div class="big">${eur(r.saved)}</div><p>${r.short?'Τα έξοδα ξεπέρασαν το εισόδημα κατά '+eur(r.short)+'.':Math.round(r.pct*100)+'% του εισοδήματος. Ο μέσος ρυθμός σου είναι '+eur(HB.pace(s,sel))+' τον μήνα.'}</p>`+(p?`<button class="go" data-a="new:${p}">Συμπλήρωσε: ${HB.name(p)}</button>`:'')+shareBtn('month');
  const stale=!s.demo&&ks.length>1&&Date.now()-(s.backup||0)>90*864e5;
  return (s.demo?'':guide())+(stale?`<div class="box"><p>${s.backup?'Πέρασαν πάνω από 3 μήνες από το τελευταίο αντίγραφο.':'Δεν έχεις κρατήσει ακόμη αντίγραφο.'} Αν χαθεί η συσκευή, χάνονται και οι μήνες σου.</p><button class="alt" data-a="backup" style="margin-top:10px">Κράτα αντίγραφο</button></div>`:'')+`<section><h2>Αποταμίευση ανά μήνα</h2>${cols(last6(),x=>x.r.saved,'αποταμίευση')}<p class="m">Ποσά σε €. Πάτησε έναν μήνα για την ανάλυσή του.</p></section>
  <section><h2>Πώς βγήκε</h2>${[['Εισόδημα',r.income],['Σταθερά έξοδα',-r.fixed],['Πιστωτική',-e.card],['Ρεύμα',-e.power],['Fun',-r.fun]].map(([l,v])=>`<div class="row"><span>${l}</span><b>${v<0?'−':''}${eur(Math.abs(v))}</b></div>`).join('')}<div class="row t"><span>${r.short?'Έλλειμμα':'Αποταμίευση'}</span><b>${eur(r.short||r.saved)}</b></div>${r.fun<e.fun?`<p class="m">Στενός μήνας: το Fun μειώθηκε από ${eur(e.fun)} σε ${eur(r.fun)}.</p>`:''}<button class="alt" data-a="edit:${sel}">Διόρθωση μήνα</button></section>
  ${r.saved?`<section><h2>Πού πήγαν</h2>${Object.entries(e.alloc).map(([id,v])=>`<div class="row"><span>${esc(s.goals.find(g=>g.id===id)?.name||'Παλιός στόχος')}</span><b>${eur(v)}</b></div>`).join('')}</section>`:''}
  ${s.demo||ks.length>1?'<section><button class="alt" data-a="tab:hist">Δες όλα τα διαγράμματα</button></section>':''}`;
},
goals(){
  const g=s.goals.map(x=>[x,HB.goal(s,x)]),tot=HB.sum(g.map(x=>x[1].cur)),av=HB.sum(s.assets.map(a=>a.value)),ac=HB.sum(s.assets.map(a=>a.cost));
  $('hero').innerHTML=`<h1>Καθαρή θέση</h1><div class="big">${eur(tot+av)}</div><p>${eur(tot)} σε αποταμιεύσεις και ${eur(av)} σε επενδύσεις.</p>`+(s.goals.some(g=>g.target>0)?shareBtn('goals'):'');
  return `<section><h2>Στόχοι</h2>${g.map(([x,r])=>`<div class="goal"><div><span>${esc(x.name)}</span><span class="num">${Math.round(r.progress*100)}%</span></div><div class="bar"><i style="width:${r.progress*100}%"></i></div><small>${eur(r.cur)} από ${eur(x.target)}. ${!x.target?'Όρισε ποσό στόχου στις ρυθμίσεις.':r.months===0?'Ολοκληρώθηκε.':r.months?`Με τον ρυθμό σου: ${HB.short(r.done)}, σε ${r.months} μήνες.`:'Η εκτίμηση βγαίνει μόλις υπάρξει αποταμίευση.'}</small></div>`).join('')||'<p>Δεν υπάρχουν στόχοι ακόμη.</p>'}</section>
  <section><h2>Επενδύσεις</h2>${s.assets.map(a=>{const p=a.value-a.cost;return `<div class="row"><span>${esc(a.name)}<br><small>Έβαλες ${eur(a.cost)}</small></span><b style="text-align:right">${eur(a.value)}<br><small>${p<0?'−':'+'}${eur(Math.abs(p))}${a.cost?` (${Math.round(p/a.cost*100)}%)`:''}</small></b></div>`}).join('')||'<p>Δεν έχεις καταχωρίσει επενδύσεις.</p>'}${ac?`<div class="row t"><span>Κέρδος / ζημία</span><b>${av<ac?'−':'+'}${eur(Math.abs(av-ac))}</b></div>`:''}<button class="alt" data-a="tab:set">Αλλαγή στόχων και επενδύσεων</button></section>`;
},
hist(){
  const ks=HB.keys(s).reverse(),t=HB.sum(ks.map(k=>HB.month(s.cfg,s.entries[k]).saved));
  $('hero').innerHTML=`<h1>Σύνολο αποταμίευσης, ${ks.length} ${ks.length===1?'μήνας':'μήνες'}</h1><div class="big">${eur(t)}</div><p>Μία γραμμή για κάθε μήνα.</p>`+(ks.length?shareBtn('hist'):'');
  if(!ks.length)return `<section><h2>Διαγράμματα</h2><p>Εμφανίζονται μόλις κλείσεις τον πρώτο μήνα.</p><p style="margin-top:16px"><button class="dark" data-a="${s.cfg.income?'new:'+now:'tab:set'}">${s.cfg.income?'Συμπλήρωσε τον μήνα':'Πάμε στις ρυθμίσεις'}</button></p></section>`;
  if(!s.entries[sel])sel=ks[0];
  const list=last6(),r0=HB.month(s.cfg,s.entries[sel]),c=s.entries[sel].cats,ct=c?HB.sum(c):0,withC=list.filter(x=>x.e?.cats),cm=Math.max(1,...withC.flatMap(x=>x.e.cats));
  return `<section><h2>Εισόδημα, έξοδα, αποταμίευση</h2>${flow(list)}<p class="m" aria-live="polite"><b>${HB.name(sel)}:</b> εισόδημα ${eur(r0.income)}, έξοδα ${eur(r0.out)}, αποταμίευση ${eur(r0.saved)}. Τα έξοδα δεν περιλαμβάνουν το Fun.</p></section>
  <section><h2>Πιστωτική ανά μήνα</h2>${cols(list,x=>x.e.card,'πιστωτική')}<p class="m">Ποσά σε €. Πάτησε έναν μήνα για να αλλάξει όλη η αναφορά.</p></section>
  <section><h2>Πού πήγαν, ${HB.name(sel)}</h2>${ct?pie(c,ct):`<p>Δεν έχεις γράψει κατηγορίες για αυτόν τον μήνα.</p><button class="alt" data-a="edit:${sel}" style="margin-top:12px">Πρόσθεσε κατηγορίες</button>`}</section>
  ${withC.length>1?`<section><h2>Εξέλιξη κατηγοριών</h2><p class="m">Ίδια κλίμακα παντού. Δίπλα στο όνομα, το ποσό του μήνα: ${HB.name(sel)}.</p>${CATS.map((n,i)=>`<div class="mini"><span>${n}<br><b>${c?eur(c[i]):'–'}</b></span><div role="img" aria-label="${n}: ${list.map(x=>HB.S[+x.k.slice(5)-1]+' '+(x.e?.cats?eur(x.e.cats[i]):'χωρίς στοιχεία')).join(', ')}">${list.map(x=>`<i class="${x.k===sel?'on':''}" style="height:${x.e?.cats?x.e.cats[i]/cm*56:0}px"></i>`).join('')}</div></div>`).join('')}<div class="mini ax"><span></span><div>${list.map(x=>`<span>${HB.S[+x.k.slice(5)-1]}</span>`).join('')}</div></div></section>`:''}
  <section><h2>Πρόοδος στόχων</h2>${s.goals.map(g=>{const r=HB.goal(s,g);return `<div class="goal"><div><span>${esc(g.name)}</span><span class="num">${Math.round(r.progress*100)}%</span></div><div class="bar"><i style="width:${r.progress*100}%"></i></div><small>${g.target?`${eur(r.cur)} από ${eur(g.target)}`:'Χωρίς ποσό στόχου'}</small></div>`}).join('')||'<p>Δεν υπάρχουν στόχοι ακόμη.</p>'}<p class="m" style="margin-top:10px">Η εικόνα είναι η σημερινή, όποιον μήνα κι αν διαλέξεις.</p></section>
  <section><h2>Όλοι οι μήνες</h2>${ks.map(k=>{const r=HB.month(s.cfg,s.entries[k]);return `<div class="row"><span><b>${HB.name(k)}</b><br><small>Έσοδα ${eur(r.income)}, έξοδα ${eur(r.out)}, Fun ${eur(r.fun)}</small></span><span style="text-align:right"><b>${eur(r.saved)}</b><br><button data-a="edit:${k}" aria-label="Διόρθωση ${HB.name(k)}">Διόρθωση</button></span></div>`}).join('')||'<p>Δεν υπάρχει μήνας ακόμη.</p>'}<p style="margin-top:16px"><button class="alt" data-a="new:${ks.length?HB.add(ks.at(-1),-1):now}">Προσθήκη παλιότερου μήνα</button></p></section>`;
},
bell(){
  const n=s.notify,k=now,done=HB.keys(s).at(-1),e={...s,entries:{}},D=n.days,act=D.filter(x=>x!=null),next=upcoming(),ex=done?s:{...sample(),notify:n};
  const T=[['Προτροπή','για να γράψεις πιστωτική και ρεύμα',HB.note(e,k,'fill')],['Υπενθύμιση','μόνο αν δεν έχεις συμπληρώσει τον μήνα',HB.note(e,k,'remind')],['Αποτέλεσμα','πόσα αποταμίευσες και πού είναι οι στόχοι σου',HB.note(ex,HB.keys(ex).at(-1),'result')]];
  const P=x=>`<div class="push"><img src="../logo.png" alt=""><span><b>${esc(x.title)}</b>${esc(x.body)}</span></div>`;
  const denied='Notification' in window&&Notification.permission==='denied';
  $('hero').innerHTML=`<h1>Οι ειδοποιήσεις του μήνα</h1><div class="big">${act.length>1?act.slice(0,-1).join(', ')+' και '+act.at(-1):act.length?act[0]+' του μήνα':'Καμία'}</div><p>${n.on&&next?`Επόμενη: ${next.toLocaleDateString('el-GR',{day:'numeric',month:'long'})}, ${n.hour}:00.`:s.demo?'Διάλεξε ποια μέρα του μήνα θα έρχεται η καθεμία.':'Οι ειδοποιήσεις είναι κλειστές.'}</p>`;
  return `<section><h2>Πότε θα έρχονται</h2>${T.map(([t,w,x],i)=>`<div class="when"><label for="n-days-${i}"><span>${t}<br><small>${w}</small></span><select id="n-days-${i}" aria-label="${t}, ημέρα του μήνα"><option value="" ${D[i]==null?'selected':''}>Καμία</option>${Array.from({length:28},(_,q)=>q+1).filter(q=>q>=HB.slot(D,i)[0]&&q<=HB.slot(D,i)[1]).map(q=>`<option value="${q}" ${q===D[i]?'selected':''}>${q} του μήνα</option>`).join('')}</select></label>${D[i]==null?'<p class="m">Δεν θα τη λαμβάνεις.</p>':P(x)}</div>`).join('')}${done||D[2]==null?'':'<p class="m">Στο αποτέλεσμα βλέπεις ποσά από το παράδειγμα.</p>'}</section>
  <section class="f"><label for="n-hour">Ώρα, ίδια για όλες<select id="n-hour">${Array.from({length:15},(_,i)=>i+8).map(h=>`<option value="${h}" ${h===n.hour?'selected':''}>${h}:00</option>`).join('')}</select></label><label class="sw"><input type="checkbox" id="n-hide" ${n.hide?'checked':''}> Κρύψε τα ποσά από την οθόνη κλειδώματος</label>
  ${!act.length?'<p>Διάλεξε ημέρα σε τουλάχιστον μία για να λαμβάνεις ειδοποιήσεις.</p>':s.demo?'<p>Βλέπεις το παράδειγμα. Οι ειδοποιήσεις ανοίγουν όταν ξεκινήσεις με τα δικά σου.</p>':n.on?`${n.synced?'':'<p class="err">Οι ειδοποιήσεις δεν συνδέθηκαν ακόμη. Θα ξαναδοκιμάσω όταν ανοίξεις το app με σύνδεση.</p>'}<div><button class="alt" data-a="off" ${busy?'disabled':''}>Κλείσε τις ειδοποιήσεις</button></div>`:canPush()?denied?'<p>Έχεις απορρίψει τις ειδοποιήσεις. Άνοιξέ τες από τις ρυθμίσεις της συσκευής για το Home Balance.</p>':`<div><button class="dark" data-a="on" ${busy?'disabled':''}>${busy?'Συνδέω…':'Άνοιξε τις ειδοποιήσεις'}</button></div>`:HB_PUSH&&ios&&!installed()?'<p>Στο iPhone οι ειδοποιήσεις δουλεύουν αφού βάλεις το app στην οθόνη Αφετηρίας.</p>':HB_PUSH?'<p>Αυτός ο browser δεν υποστηρίζει ειδοποιήσεις. Βάλε τις ημέρες στο ημερολόγιό σου.</p>':'<p>Οι ειδοποιήσεις δεν είναι ακόμη διαθέσιμες. Βάλε τις ημέρες στο ημερολόγιό σου.</p>'}
  ${act.length?`<div><button class="alt" data-a="ics">Βάλ' τες στο ημερολόγιο</button></div>`:''}<p class="err" role="alert">${esc(msg)}</p></section>${n.on?'':guide()}`;
},
set(){
  const pct=HB.sum(s.goals.map(g=>g.pct));
  $('hero').innerHTML=`<h1>Ρυθμίσεις</h1><p style="margin-top:8px">Τις συμπληρώνεις μία φορά. Οι αλλαγές ισχύουν για τους επόμενους μήνες, το ιστορικό δεν πειράζεται.</p>`;
  return `<section class="f"><label for="c-house">Όνομα νοικοκυριού<input id="c-house" value="${esc(s.house)}"></label><div class="two">${inp('c-income','Εισόδημα τον μήνα',s.cfg.income)}${inp('c-fun','Fun budget',s.cfg.fun)}</div><details ${Object.keys(s.cfg.incomeBy||{}).length?'open':''}><summary>Μήνες με διαφορετικό εισόδημα</summary><p class="m" style="margin-bottom:10px">Για δώρα και επιδόματα. Κενό = ${eur(s.cfg.income)}.</p><div class="two">${HB.M.map((m,i)=>inp('i-m-'+(i+1),m,s.cfg.incomeBy?.[i+1])).join('')}</div></details></section>
  <section><h2>Σταθερά έξοδα: ${eur(HB.sum(s.cfg.fixed.map(f=>f.amount)))}</h2>${s.cfg.fixed.map((f,i)=>`<div class="item"><input id="f-name-${i}" aria-label="Περιγραφή" value="${esc(f.name)}"><input id="f-amount-${i}" aria-label="Ποσό" inputmode="decimal" value="${show(f.amount)}"><button class="del" data-a="rmf:${i}" aria-label="Διαγραφή ${esc(f.name)}">×</button></div>`).join('')}<button class="alt" data-a="addf">Προσθήκη εξόδου</button></section>
  <section><h2>Στόχοι</h2><p class="${pct===100?'m':'err'}" style="margin-bottom:10px">Τα ποσοστά αθροίζουν ${show(pct)}%${pct===100?'.':'. Πρέπει να είναι 100% για να κλείσεις μήνα.'}</p>${s.goals.map((g,i)=>`<div class="item g"><input class="n" id="g-name-${i}" aria-label="Στόχος" value="${esc(g.name)}"><button class="del" data-a="rmg:${i}" aria-label="Διαγραφή ${esc(g.name)}">×</button>${inp('g-cur-'+i,'<small>Τρέχον €</small>',HB.current(s,g))}${inp('g-target-'+i,'<small>Στόχος €</small>',g.target)}${inp('g-pct-'+i,'<small>Μερίδιο %</small>',g.pct)}</div>`).join('')}${s.goals.length<8?'<button class="alt" data-a="addg">Προσθήκη στόχου</button>':''}</section>
  <section><h2>Επενδύσεις</h2>${s.assets.map((a,i)=>`<div class="item g"><input class="n" id="a-name-${i}" aria-label="Επένδυση" value="${esc(a.name)}"><button class="del" data-a="rma:${i}" aria-label="Διαγραφή ${esc(a.name)}">×</button>${inp('a-value-'+i,'<small>Αξία τώρα €</small>',a.value)}${inp('a-cost-'+i,'<small>Έβαλες €</small>',a.cost)}</div>`).join('')}${s.assets.length<10?'<button class="alt" data-a="adda">Προσθήκη επένδυσης</button>':''}</section>
  ${own?'':`<section class="f"><h2>Τα δεδομένα σου</h2><p>Μένουν σε αυτή τη συσκευή. ${s.backup?'Τελευταίο αντίγραφο: '+new Date(s.backup).toLocaleDateString('el-GR')+'.':'Κράτα ένα αντίγραφο στο cloud ή στο email σου.'}</p><div class="acts"><button class="alt" data-a="backup">Κράτα αντίγραφο</button><label class="file alt">Επαναφορά αντιγράφου<input type="file" id="json" accept=".json,application/json"></label><label class="file alt">Εισαγωγή από Excel<input type="file" id="xlsx" accept=".xlsx"></label></div>${imported()}
  ${ask==='wipe'?`<p class="err">Θα σβηστούν όλοι οι μήνες και οι ρυθμίσεις. Κράτα πρώτα αντίγραφο αν τους χρειάζεσαι.</p><div class="acts"><button class="dark" data-a="wipe:blank">Σβήσε τα</button><button data-a="nowipe">Άκυρο</button></div>`:'<div><button class="alt" data-a="askwipe">Νέα αρχή</button></div>'}<p class="err" role="alert">${esc(msg)}</p></section>`}`;
}};
const imported=()=>found?`<div class="box"><h2>Βρήκα στο αρχείο σου</h2><p>${HB.keys(found.s).length} μήνες, ${found.s.goals.length} στόχους, ${found.s.cfg.fixed.length} σταθερά έξοδα και ${found.s.assets.length} επενδύσεις. Εισόδημα ${eur(found.s.cfg.income)}, Fun ${eur(found.s.cfg.fun)}.</p>${HB.keys(s).length&&!s.demo?'<p class="err">Θα αντικαταστήσουν όσα έχεις τώρα στο app.</p>':''}<div class="acts"><button class="dark" data-a="take">Φέρ' τα</button><button data-a="drop">Άκυρο</button></div></div>`:'';
function form(){
  const f=draft,ed=s.entries[f.k];
  $('hero').innerHTML=`<h1>${ed?'Διόρθωση':'Νέος μήνας'}</h1><div class="big" id="live"></div><p id="liveT"></p>`;
  return `<section class="f"><label for="e-k">Μήνας<select id="e-k" ${ed?'disabled':''}>${Array.from({length:36},(_,i)=>HB.add(now,-i)).filter(k=>k===f.k||!s.entries[k]).map(k=>`<option value="${k}" ${k===f.k?'selected':''}>${HB.name(k)}</option>`).join('')}</select></label>
  ${inp('e-card','Πιστωτική',f.card,'το σύνολο του λογαριασμού')}${inp('e-power','Ρεύμα',f.power,'γράψε 0 αν δεν ήρθε λογαριασμός')}${inp('e-income','Εισόδημα',f.income,'κενό = '+eur(ed?ed.income:HB.income(s.cfg,f.k)))}
  <details ${f.cats.some(Boolean)?'open':''}><summary>Ανάλυση πιστωτικής (προαιρετικό)</summary><div class="two">${CATS.map((n,i)=>inp('e-cat-'+i,n,f.cats[i])).join('')}</div></details>
  <p class="err" role="alert">${esc(msg)}</p><div><button class="dark" data-a="close">Κλείσε τον μήνα</button> <button data-a="cancel">Άκυρο</button></div></section>`;
}
const val=v=>num(v??'');
function live(){if(!draft)return;const c=val(draft.card),p=val(draft.power),i=val(draft.income),good=c!=null&&!isNaN(c)&&!isNaN(p||0)&&!isNaN(i||0),o=s.entries[draft.k];
  const r=good&&HB.month(s.cfg,{card:c,power:p||0,income:i??o?.income??HB.income(s.cfg,draft.k),fixed:o?.fixed,fun:o?.fun});
  $('live').textContent=good?eur(r.saved):'… €';$('liveT').textContent=!good?'Γράψε πιστωτική και ρεύμα. Τα υπόλοιπα υπολογίζονται μόνα τους.':r.short?'Έλλειμμα '+eur(r.short)+'. Τα έξοδα ξεπερνούν το εισόδημα.':'Αυτή είναι η αποταμίευση του μήνα, μετά τα έξοδα και '+eur(r.fun)+' Fun.'}
function draw(keep){
  $('demo').hidden=!own;$('see').hidden=!!own;$('app').innerHTML=V[tab]()+'<p class="demo">Δεν αποτελεί εξατομικευμένη οικονομική συμβουλή. <a href="../privacy.html" target="_blank" rel="noopener" style="color:inherit">Πολιτική Απορρήτου</a></p>';
  $('tabs').innerHTML=[['month','Μήνας'],['goals','Στόχοι'],['hist','Αναφορά'],['bell','Ειδοποιήσεις'],['set','Ρυθμίσεις']].map(([k,l])=>`<button data-a="tab:${k}" ${k===tab?'aria-current="page"':''}>${l}</button>`).join('');
  live();if(!keep)scrollTo(0,0);
}
let tm;function push(x){$('toast').innerHTML=`<div class="push"><img src="../logo.png" alt=""><span><small>Home Balance, τώρα</small><b>${esc(x.title)}</b>${esc(x.body)}</span></div>`;$('toast').classList.add('in');clearTimeout(tm);tm=setTimeout(()=>$('toast').classList.remove('in'),4500)}
const open=(k)=>{const e=s.entries[k];draft={k,card:e?show(e.card):'',power:e?show(e.power):'',income:e&&e.income!==HB.income(s.cfg,k)?show(e.income):'',cats:CATS.map((_,i)=>e?.cats?.[i]?show(e.cats[i]):'')};tab='month'};
const A={
tab(k){tab=k;draft=null;ask=''},sel(k){sel=k;return 1},new(k){while(s.entries[k])k=HB.add(k,-1);open(k)},edit(k){open(k)},cancel(){draft=null},
close(){
  const f=draft,c=val(f.card),p=val(f.power),i=val(f.income),cats=f.cats.map(val);
  if(c==null||p==null||[c,p,i,...cats].some(Number.isNaN)){msg='Γράψε πιστωτική και ρεύμα ως ποσά, π.χ. 352 ή 352,40.';return 1}
  const ct=HB.sum(cats.map(x=>x||0));if(ct>c+.01){msg='Οι κατηγορίες ('+eur(ct)+') ξεπερνούν την πιστωτική ('+eur(c)+').';return 1}
  if(!s.entries[f.k]&&HB.cents(HB.sum(s.goals.map(g=>g.pct)))!==100){msg='Τα ποσοστά των στόχων πρέπει να αθροίζουν 100%. Διόρθωσέ τα στις Ρυθμίσεις.';return 1}
  if(!own&&!s.entries[f.k]&&(f.k===now||f.k===HB.add(now,-1)))hit('month');
  HB.close(s,f.k,{card:c,power:p,income:i??s.entries[f.k]?.income??null,cats:ct?cats.map(x=>x||0):null});sel=f.k;draft=null;push(HB.note({...s,notify:{}},f.k));if(f.k===now)sync();navigator.storage?.persist?.();
},
addf(){s.cfg.fixed.push({name:'',amount:0});return 1},rmf(i){s.cfg.fixed.splice(i,1);return 1},
addg(){s.goals.push({id:uid(),name:'Νέος στόχος',target:0,pct:0,base:0});return 1},rmg(i){s.goals.splice(i,1);return 1},
adda(){s.assets.push({name:'',value:0,cost:0});return 1},rma(i){s.assets.splice(i,1);return 1},
take(){s=found.s;found=null;fresh=false;tab='month';sel=null;msg='';navigator.storage?.persist?.()},drop(){found=null;return 1},
backup(){const x={...s};delete x.backup;share('home-balance-'+new Date().toLocaleDateString('sv')+'.json','application/json',JSON.stringify(x)).then(y=>{if(y){s.backup=Date.now();save();draw(1)}});return 1},
share(w){sh={what:w,pct:true,pdf:false};$('sh-view').replaceChildren();$('sh-pdf').hidden=!HB.keys(s).length;$('sh-go').textContent=canSend()?'Στείλε':'Κατέβασε';$('share').showModal();prepare();return 1},
shpct(x){sh.pct=x==='1';prepare();return 1},shpdf(x){sh.pdf=x==='1';prepare();return 1},
shgo(){const f=sh?.file;if(f)share(f.name,f.type,f.b).then(y=>{if(y)$('share').close()});return 1},shx(){$('share').close();return 1},
ics(){share('home-balance.ics','text/calendar',calendar());return 1},
install(){const p=prompt;prompt=null;p?.prompt();return 1},
on(){busy=true;Notification.requestPermission().then(async p=>{if(p!=='granted')throw 0;s.notify.on=true;await subscribe()}).catch(e=>{s.notify.on=false;msg=e?'Δεν μπόρεσα να συνδέσω τις ειδοποιήσεις. Δοκίμασε ξανά σε λίγο.':'Δεν δόθηκε άδεια για ειδοποιήσεις.'}).finally(()=>{busy=false;save();draw(1)});return 1},
off(){busy=true;unsubscribe().then(()=>{s.notify.on=false;s.notify.synced=0},()=>{msg='Δεν μπόρεσα να τις κλείσω χωρίς σύνδεση. Δοκίμασε ξανά.'}).finally(()=>{busy=false;save();draw(1)});return 1},
askwipe(){ask='wipe';return 1},nowipe(){ask='';return 1},wipe(){const n=s.notify;s=blank();s.notify=n;ask='';fresh=false;found=null;sel=null;tab='set'},
demo(){enter()},mine(){leave()}};
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;msg='';const [a,x]=b.dataset.a.split(':'),keep=A[a](x);if(!own&&/^(close|add[fga]|rm[fga]|on)$/.test(a))fresh=false;save();draw(keep)});
document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches?.('.hit')){e.preventDefault();const k=e.target.dataset.a;e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}));document.querySelector(`.hit[data-a="${k}"]`)?.focus()}});
document.addEventListener('input',e=>{if(!draft)return;const m=e.target.id.match(/^e-(cat-)?(\w+)$/);if(!m)return;if(m[1])draft.cats[m[2]]=e.target.value;else draft[m[2]]=e.target.value;live()});
document.addEventListener('change',e=>{
  const t=e.target,[a,b,i]=t.id.split('-');if(a==='e'||!a)return;
  if(t.type==='file'){const f=t.files[0],xl=t.id==='xlsx';if(!f)return;msg='';found=null;(xl?f.arrayBuffer().then(HBExcel.read):f.text().then(x=>{x=JSON.parse(x);if(!ok(x))throw 0;return x})).then(x=>{x.notify={...x.notify,on:s.notify.on,synced:s.notify.synced};delete x.demo;found={s:HB.upgrade(x)}},()=>{msg=xl?'Δεν αναγνώρισα το αρχείο. Χρειάζομαι το Home Balance σε μορφή .xlsx. Από Google Sheets: Αρχείο, Λήψη, Microsoft Excel.':'Αυτό δεν είναι αντίγραφο του Home Balance.'}).then(()=>draw(1));return}
  if(a==='n'){if(b==='days'){const d=s.notify.days.slice();d[i]=t.value===''?null:+t.value;s.notify.days=HB.order(d,+i);if(s.notify.on&&d.every(x=>x==null)){save();A.off();draw(1);return}}else s.notify[b]=t.type==='checkbox'?t.checked:+t.value}
  else{
    const text=b==='name'||b==='house',v=text?t.value.trim():num(t.value);
    if(!text&&Number.isNaN(v)){msg='Το «'+t.value+'» δεν είναι ποσό. Κράτησα την προηγούμενη τιμή.';push({title:'Δεν άλλαξε',body:msg});msg='';draw(1);return}
    if(b==='house')s.house=v||'Το σπίτι μου';else if(a==='i'){s.cfg.incomeBy||={};v==null?delete s.cfg.incomeBy[i]:s.cfg.incomeBy[i]=v}else if(a==='c')s.cfg[b]=v||0;else if(a==='f')s.cfg.fixed[i][b]=text?v:v||0;
    else if(a==='g'){const g=s.goals[i];if(b==='cur')g.base=HB.cents((v||0)-HB.got(s,g.id));else g[b]=text?v:v||0}
    else if(a==='a')s.assets[i][b]=text?v:v||0;
  }
  if(!own)fresh=false;
  save();if(a==='n'&&b!=='hide')sync();const y=scrollY;setTimeout(()=>{const f=document.activeElement?.id;draw(1);if(f&&$(f))$(f).focus();scrollTo(0,y)});
});
$('share').addEventListener('close',()=>{sh=null;$('sh-view').replaceChildren()});
$('share').addEventListener('click',e=>{if(e.target===$('share'))$('share').close()});
const enter=()=>{if(own)return;own=s;s=sample();sel=draft=found=null;msg=ask='';tab='month'},leave=()=>{if(!own)return;s=own;own=sel=draft=found=null;msg=ask='';tab='month'};
const go=h=>{if(h==='paradeigma'){enter();draw();return}leave();if(h==='new'){const p=pend();if(p&&s.cfg.income&&!s.demo){open(p)}else{tab='month';draft=null}}else if(Object.hasOwn(V,h)){tab=h;draft=null}draw()};
navigator.serviceWorker?.addEventListener('message',e=>{if(e.data?.go&&!draft)go(e.data.go)});
document.addEventListener('visibilitychange',()=>{if(document.hidden)return;const k=HB.key(new Date());if(k!==now){now=k;if(!draft)draw(1)}});
HBStore.load().catch(()=>null).then(x=>{
  // το παλιό παράδειγμα γραφόταν στα δεδομένα του χρήστη: αν δεν έχει πειραχτεί, φεύγει
  if(ok(x)&&x.demo){if(HB.keys(x).map(k=>x.entries[k].card).join()==='352,604,480,415,530')x=null;else delete x.demo}
  if(ok(x))s=HB.upgrade(x);else{s=blank();fresh=true}
  hit(installed()?'icon':'open');
  go(location.hash.slice(1)||'month');history.replaceState(null,'',location.pathname);
  // ανανέωση της σύνδεσης μία φορά την εβδομάδα, γιατί οι browsers αλλάζουν τη διεύθυνση συσκευής
  if(s.notify.on&&Date.now()-(s.notify.synced||0)>7*864e5)sync();
});
// Νέα έκδοση: το app ξαναφορτώνει μόνο του, αλλά ποτέ όσο γράφεις, μοιράζεσαι ή εισάγεις αρχείο
let stale=!1;const renew=()=>{if(!stale||draft||sh||found||busy||/^(INPUT|SELECT)$/.test(document.activeElement?.tagName))return;stale=!1;if(own)history.replaceState(null,'','#paradeigma');location.reload()};
if(navigator.serviceWorker?.controller)navigator.serviceWorker.addEventListener('controllerchange',()=>{stale=!0;renew()});
document.addEventListener('visibilitychange',()=>{if(document.hidden)return;renew();navigator.serviceWorker?.getRegistration().then(r=>r?.update()).catch(()=>{})});
navigator.serviceWorker?.register('sw.js',{updateViaCache:'none'}).catch(()=>{});
}
