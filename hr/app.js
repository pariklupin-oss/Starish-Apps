{
const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const {addDays,weekday,range,hhmm,fromMin,toMin,DAY}=HR;
const WD=['Ravi','Som','Mangal','Budh','Guru','Shukra','Shani'],MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const dm=d=>+d.slice(8)+' '+MON[+d.slice(5,7)-1],full=d=>WD[weekday(d)]+', '+dm(d)+' '+d.slice(0,4);
const rs=n=>'₹'+Math.round(n).toLocaleString('en-IN'),hr=m=>{m=Math.round(m);return Math.floor(m/60).toLocaleString('en-IN')+' ghante'+(m%60?' '+m%60+' min':'');},clock=t=>t==null?'':fromMin(t).slice(11);
const SH={D:'Day',N:'Night',O:'Chhutti'},ST={P:'Present',H:'Aadha din',A:'Absent',L:'Chhutti (leave)',O:'Weekly off',W:'Shift baaki',X:'Data nahi aaya'};
const PAGES=[['aaj','Aaj'],['hazri','Attendance'],['departments','Department'],['transfer','Staff transfer'],['roster','Duty roster'],['overtime','Overtime'],['manpower','Manpower'],['staff','Staff'],['setup','Setup']];
const today=()=>fromMin(HR.plantNow()).slice(0,10);
const monday=d=>addDays(d,-((weekday(d)+6)%7)),monthEnd=m=>addDays(m+'-01',+new Date(Date.UTC(+m.slice(0,4),+m.slice(5),0)).getUTCDate()-1);
const V={page:'aaj',day:today(),shift:'',dept:'',find:'',st:'',week:monday(today()),rdept:'',edits:{},month:today().slice(0,7),odept:'',from:addDays(today(),-29),to:today(),off:false};
let M=null,win=null,busy=false;

// ---- loading ----
// Punches from 9 days earlier are also read, so a night shift that began before the range is matched correctly.
async function ensure(a,b){
  if(win&&a>=win[0]&&b<=win[1])return;
  const f=[a,addDays(today(),-32)].sort()[0],t=[b,addDays(today(),14)].sort()[1];
  const span=HR.dayNo(t)-HR.dayNo(f)>185?[a,b]:[f,t];
  M=new HR.Model(await Store.load(addDays(span[0],-9),addDays(span[1],2)),HR.plantNow());win=span;
}
const need=()=>V.page==='roster'?[addDays(V.week,-7),addDays(V.week,6)]:V.page==='overtime'?[V.month+'-01',monthEnd(V.month)]:V.page==='manpower'?[V.from,V.to]:[V.day<today()?V.day:today(),V.day>today()?V.day:today()];
async function show(){
  $('#demo').hidden=!Store.demo;
  if(!Store.signedIn)return login();
  $('#top').hidden=false;$('#out').hidden=Store.demo;
  $('#nav').innerHTML=PAGES.map(([k,n])=>`<a href="#${k}"${k===V.page?' aria-current="page"':''}>${n}</a>`).join('');
  const cur=$('#nav [aria-current]');if(cur)$('#nav').scrollLeft=cur.offsetLeft-$('#nav').offsetLeft-40;
  try{if(!win)$('#main').innerHTML='<p class="wait">Data aa raha hai…</p>';await ensure(...need());draw();}catch(e){fail(e);}
}
function draw(){
  const y=scrollY,f=document.activeElement,id=f&&f.id,pos=f&&f.selectionStart;
  $('#main').innerHTML=VIEW[V.page]();label();scrollTo(0,y);
  if(id){const n=document.getElementById(id);if(n&&n!==f){n.focus();try{n.setSelectionRange(pos,pos);}catch(e){}}}
}
function label(){for(const t of document.querySelectorAll('table.stack'))for(const r of t.tBodies[0].rows)[...r.cells].forEach((c,i)=>c.dataset.l=t.rows[0].cells[i]?.textContent||'');}
function login(){$('#top').hidden=true;$('#main').innerHTML=`<form class="login" data-form="login"><h1>Starish HR Portal</h1><label>PIN<input id="login-pin" name="pin" type="password" autocomplete="current-password" required autofocus></label><button>Login</button></form>`;}
function fail(e){console.error(e);if(e.login){win=null;$('#dlg').close();login();}else if(!win)$('#main').innerHTML=`<div class="note">${esc(e.message)}</div><button data-do="retry">Dobara try karein</button>`;toast(e.message,true);}
let tt;function toast(s,err){const t=$('#toast');t.textContent=s;t.className='on'+(err?' err':'');clearTimeout(tt);tt=setTimeout(()=>t.className='',err?6000:3000);}
async function save(op,p,msg){
  if(busy)return false;busy=true;
  try{const r=await Store.save(op,p);win=null;await ensure(...need());if($('#dlg').open)$('#dlg').close();draw();if(msg)toast(msg);return r;}
  catch(e){fail(e);return false;}finally{busy=false;}
}

// ---- small parts ----
const isAdmin=()=>M.d.role==='admin';
const depts=()=>M.d.depts.filter(d=>d.active);
const dname=id=>M.dept.get(id)?.name||'Department nahi diya';
const opt=(list,v,first)=>(first!=null?`<option value="">${esc(first)}</option>`:'')+list.map(([k,n])=>`<option value="${esc(k)}"${String(k)===String(v)?' selected':''}>${esc(n)}</option>`).join('');
const dopt=(v,first)=>opt(depts().map(d=>[d.id,d.name]),v,first);
const seg=(key,list)=>`<div class="seg" role="group">${list.map(([k,n])=>`<button type="button" data-set="${key}" data-v="${k}" aria-pressed="${V[key]===k}">${n}</button>`).join('')}</div>`;
const dayPick=()=>`<button class="line" data-do="day" data-n="-1" aria-label="Pichhla din">‹</button><input type="date" id="f-day" data-bind="day" value="${V.day}" aria-label="Tareekh"><button class="line" data-do="day" data-n="1" aria-label="Agla din">›</button>`;
const shifts=()=>seg('shift',[['','Dono shift'],['D','Day'],['N','Night']]);
const tag=v=>`<span class="tag ${v.st}">${ST[v.st]}</span>`;
const people=(l,f)=>l.map(f).join('');
const hit=e=>{const q=V.find.trim().toLowerCase();return !q||(e.name+' '+e.code+' '+e.designation).toLowerCase().includes(q);};
const empty=(t,b)=>`<div class="note"><p>${t}</p>${b||''}</div>`;
const first=()=>empty('Abhi portal me staff nahi hai. PagarBook ki Excel/CSV file ya staff list yahan se dal dein, department aur naam apne aap ban jayenge.','<button data-do="import">File se staff ya attendance dalein</button> <button class="line" data-do="emp">Ek staff haath se jodein</button>');

// ---- pages ----
const VIEW={
aaj(){
  const b=M.board(V.day,V.shift),s=k=>b.reduce((a,r)=>a+r[k],0),max=Math.max(1,...b.map(r=>Math.max(r.total,r.need)));
  const isT=V.day===M.today,g=M.gaps(V.day).filter(x=>!V.shift||x.shift===V.shift),short=g.filter(x=>x.gap<0),extra=g.filter(x=>x.gap>0);
  if(!M.d.emps.length)return `<div class="bar"><h1>Aaj ki attendance</h1></div>${first()}`;
  return `<div class="bar"><h1>${isT?'Aaj ki attendance':'Attendance'} <small>${full(V.day)}</small></h1>${dayPick()}${shifts()}</div>
  <div class="figs"><button data-go="P"><b>${s('P')}</b><span>Present</span></button><button data-go="A" class="${s('A')?'hot':''}"><b>${s('A')}</b><span>Absent</span></button><button data-go="L"><b>${s('L')}</b><span>Leave</span></button><button data-go="O"><b>${s('O')}</b><span>Weekly off</span></button><button data-go="W"><b>${s('W')}</b><span>Shift baaki</span></button><button data-go=""><b>${s('total')}</b><span>Kul staff</span></button></div>
  ${s('X')?`<div class="note y">${s('X')} staff ka ${full(V.day)} ka attendance data abhi nahi aaya hai, isliye unhe absent nahi gina. <button class="link" data-do="import">PagarBook ki file dalein</button></div>`:''}
  <h2>Department wise</h2><div class="key"><span><i style="background:var(--okf)"></i>Present</span><span><i style="background:var(--badf)"></i>Absent</span><span><i style="background:var(--gold)"></i>Leave</span><span><i style="background:var(--rest)"></i>Off, shift baaki ya data nahi</span><span><i style="background:var(--ink);width:3px"></i>Kitne chahiye</span></div>
  ${b.map(r=>{const w=n=>n?`width:${n/max*100}%`:'display:none',gap=r.P-r.need,wait=r.W+r.X>0;
    return `<div class="dept"><button class="link nm" data-dept="${r.id??''}">${esc(r.name)}</button><div class="track">${['P','A','L'].map(k=>`<i class="${k}" style="${w(r[k])}">${r[k]||''}</i>`).join('')}<i class="O" style="${w(r.O+r.W+r.X)}">${r.O+r.W+r.X||''}</i>${r.need?`<u style="left:calc(${r.need/max*100}% - 2px)"></u>`:''}</div><div class="small">${r.P} present, ${r.A} absent${r.need?`<br>${r.need} chahiye${wait?'':gap<0?`, <span class="bad">${-gap} kam</span>`:gap?`, <span class="good">${gap} extra</span>`:', pura'}`:''}</div></div>`;}).join('')}
  ${short.length?`<h2>Kahan staff kam hai</h2><table class="stack"><thead><tr><th>Department<th>Shift<th class="r">Chahiye<th class="r">Present<th class="r">Kam<th></tr></thead><tbody>${short.map(x=>{const f=extra.filter(y=>y.shift===x.shift);return `<tr><td>${esc(x.name)}<td>${SH[x.shift]}<td class="r">${x.need}<td class="r">${x.here}<td class="r bad">${-x.gap}<td>${f.length?`<button class="line" data-do="move" data-from="${f[0].dept}" data-to="${x.dept}" data-shift="${x.shift}">${esc(f[0].name)} se bhejein (${f[0].gap} extra)</button>`:'<small>Is shift me kahin extra nahi</small>'}</tr>`;}).join('')}</tbody></table>`:''}`;
},
hazri(){
  if(!M.d.emps.length)return `<div class="bar"><h1>Attendance</h1></div>${first()}`;
  const all=M.staff(V.day).map(e=>M.at(e,V.day)).filter(v=>(!V.shift||v.shift===V.shift)&&(!V.dept||String(v.dept??'none')===V.dept)&&hit(v.e)),vs=all.filter(v=>!V.st||v.st===V.st||V.st==='P'&&v.st==='H'||V.st==='F'&&v.flag);
  return `<div class="bar"><h1>Attendance <small>${full(V.day)}</small></h1>${dayPick()}<button data-do="import">PagarBook ki file dalein</button></div>
  <div class="bar"><input id="f-find" data-bind="find" type="search" placeholder="Naam ya code" value="${esc(V.find)}" aria-label="Naam ya code">
  <select id="f-dept" data-bind="dept" aria-label="Department">${dopt(V.dept,'Sab department')}</select><select id="f-st" data-bind="st" aria-label="Status">${opt([...Object.entries(ST),['F','Punch adhura']],V.st,'Sab status')}</select>${shifts()}</div>
  <p class="small">${vs.length} staff</p>
  <table class="stack"><thead><tr><th>Staff<th>Department<th>Shift<th>Status<th>IN<th>OUT<th class="r">Overtime<th></tr></thead><tbody>${vs.map(v=>`<tr><td>${esc(v.e.name)} <small>${esc(v.e.code)}</small><td>${esc(dname(v.dept))}<td>${SH[v.shift]}<td>${tag(v)}${v.manual?' <small>haath se</small>':''}${v.flag?`<small class="bad">${v.flag}</small>`:''}<td>${clock(v.in)}<td>${clock(v.out)}<td class="r">${v.ot?hr(v.ot):''}<td><button class="line" data-do="att" data-id="${v.e.id}" data-day="${V.day}">Badlein</button></tr>`).join('')}</tbody></table>`;
},
departments(){
  const b=M.board(V.day,''),cur=V.dept&&M.dept.get(+V.dept);
  if(cur){
    const vs=M.staff(V.day).map(e=>M.at(e,V.day)).filter(v=>v.dept===cur.id),r=b.find(x=>x.id===cur.id)||{};
    return `<div class="bar"><h1>${esc(cur.name)} <small>${full(V.day)}</small></h1><button class="line" data-set="dept" data-v="">Sab department</button><button class="line" data-do="dept" data-id="${cur.id}">Naam badlein</button><button data-do="allot" data-id="${cur.id}">Staff allot karein</button></div>
    <div class="figs"><div><b>${r.P}</b><span>Present</span></div><div class="${r.A?'hot':''}"><b>${r.A}</b><span>Absent</span></div><div><b>${r.L}</b><span>Leave</span></div><div><b>${r.need}</b><span>Chahiye</span></div><div><b>${vs.length}</b><span>Kul staff</span></div></div>
    <h2>Staff</h2><table class="stack"><thead><tr><th>Staff<th>Kaam<th>Shift<th>Status<th>IN<th></tr></thead><tbody>${vs.map(v=>`<tr><td>${esc(v.e.name)} <small>${esc(v.e.code)}</small><td>${esc(v.e.designation)}<td>${SH[v.shift]}<td>${tag(v)}<td>${clock(v.in)}<td>${M.homeOn(v.e,V.day)!==v.dept?`<small>${esc(dname(M.homeOn(v.e,V.day)))} se aaye hain</small>`:`<button class="line" data-do="move" data-id="${v.e.id}" data-from="${cur.id}">Dusre department bhejein</button>`}</tr>`).join('')}</tbody></table>`;
  }
  return `<div class="bar"><h1>Department <small>${full(V.day)}</small></h1><button data-do="dept">Naya department</button></div>
  ${b.length?`<table class="stack"><thead><tr><th>Department<th class="r">Kul staff<th class="r">Present<th class="r">Absent<th class="r">Leave<th class="r">Off ya baaki<th class="r">Chahiye<th></tr></thead><tbody>${b.map(r=>`<tr><td>${esc(r.name)}${r.moved?`<small>${r.moved} dusre department se</small>`:''}<td class="r">${r.total}<td class="r good">${r.P}<td class="r ${r.A?'bad':''}">${r.A}<td class="r">${r.L}<td class="r">${r.O+r.W+r.X}<td class="r">${r.need||''}<td>${r.id==null?'<a href="#staff">Staff dekhein</a>':`<button class="line" data-set="dept" data-v="${r.id}">Kholein</button> <button class="line" data-do="allot" data-id="${r.id}">Staff allot</button>`}</tr>`).join('')}</tbody></table>`:empty('Pehla department banayein, fir usme staff allot karein.')}`;
},
transfer(){
  const t=M.today,ms=M.d.moves.filter(m=>M.emp.has(m.emp_id)),on=ms.filter(m=>m.day_to&&m.day_to>=t),old=ms.filter(m=>!on.includes(m)).slice(-30).reverse(),g=M.gaps(t);
  const from=m=>{const e=M.emp.get(m.emp_id);let d=e.dept_id;for(const x of M.mov.get(e.id)||[])if(!x.day_to&&x.day_from<=m.day_from&&x.id<m.id)d=x.to_dept;return d;};
  const row=(m,act)=>{const e=M.emp.get(m.emp_id);return `<tr><td>${esc(e.name)} <small>${esc(e.code)}</small><td>${esc(dname(from(m)))}<td>${esc(dname(m.to_dept))}<td>${dm(m.day_from)}${m.day_to?' se '+dm(m.day_to):' se permanent'}<td>${esc(m.reason)}<td>${act?`<button class="line" data-do="moveEnd" data-id="${m.id}">Wapas bulayein</button>`:''}</tr>`;};
  const tb=(l,a)=>`<table class="stack"><thead><tr><th>Staff<th>Apna department<th>Kahan bheja<th>Kab<th>Wajah<th></tr></thead><tbody>${l.map(m=>row(m,a)).join('')}</tbody></table>`;
  const ex=g.filter(x=>x.gap>0),sh=g.filter(x=>x.gap<0);
  return `<div class="bar"><h1>Staff transfer</h1><button data-do="move">Staff bhejein</button></div>
  <div class="note"><p><b>Aaj kam:</b> ${sh.map(x=>`${esc(x.name)} ${SH[x.shift]} (${-x.gap})`).join(', ')||'kahin nahi'}</p><p><b>Aaj extra:</b> ${ex.map(x=>`${esc(x.name)} ${SH[x.shift]} (${x.gap})`).join(', ')||'kahin nahi'}</p></div>
  <h2>Abhi dusre department me</h2>${on.length?tb(on,true):'<p class="mute">Abhi koi staff dusre department me nahi hai.</p>'}
  ${old.length?`<h2>Purane aur permanent transfer</h2>${tb(old)}`:''}`;
},
roster(){
  const ds=range(V.week,addDays(V.week,6)),d=+V.rdept||depts()[0]?.id;
  if(!d)return `<div class="bar"><h1>Duty roster</h1></div>${first()}`;V.rdept=String(d);
  const es=M.staff(ds[6]).filter(e=>ds.some(x=>M.deptOn(e,x)===d)),get=(e,x)=>V.edits[e.id+'|'+x]||M.plan(e,x),n=Object.keys(V.edits).length,nd=M.need(d,'D'),nn=M.need(d,'N');
  const cnt=(x,s)=>es.filter(e=>M.deptOn(e,x)===d&&get(e,x)===s&&M.att.get(e.id+'|'+x)?.status!=='L').length;
  const foot=(s,nm,w)=>`<tr><th>${nm}${w?` (${w} chahiye)`:''}</th>${ds.map(x=>{const c=cnt(x,s);return `<td class="${w&&c<w&&c+cnt(x,s==='D'?'N':'D')>0?'bad':''}">${c}</td>`;}).join('')}</tr>`;
  return `<div class="bar"><h1>Duty roster <small>${esc(dname(d))}, ${dm(ds[0])} se ${dm(ds[6])}</small></h1><select id="f-rdept" data-bind="rdept" aria-label="Department">${dopt(d)}</select><button class="line" data-do="week" data-n="-7" aria-label="Pichhla hafta">‹</button><button class="line" data-do="week" data-n="0">Is hafte</button><button class="line" data-do="week" data-n="7" aria-label="Agla hafta">›</button></div>
  <div class="bar"><button class="line" data-do="rfill" data-v="copy">Pichhle hafte jaisa</button><button class="line" data-do="rfill" data-v="swap">Day aur Night palat dein</button>${Store.demo?'':'<button class="line" data-do="print">Print</button>'}${n?`<button data-do="rsave">Save karein (${n} badlav)</button><button class="line" data-do="rcancel">Badlav hatayein</button>`:''}</div>
  <p class="small noprint">Khane par tap karke Day, Night ya Chhutti chunein, fir Save karein.</p>
  ${es.length?`<div class="scroll"><table class="ros"><thead><tr><th>Staff</th>${ds.map(x=>`<th${x===M.today?' class="good"':''}>${WD[weekday(x)]}<br>${dm(x)}</th>`).join('')}</tr></thead><tbody>${es.map(e=>`<tr><td>${esc(e.name)}<small>${esc(e.code)}</small></td>${ds.map(x=>{const k=e.id+'|'+x,p=get(e,x);if(M.deptOn(e,x)!==d)return '<td><small>dusre dept.</small></td>';return `<td><button class="cell ${p}${V.edits[k]?' new':''}" data-do="rcell" data-k="${k}" aria-label="${esc(e.name)}, ${dm(x)}, ${SH[p]}">${p==='O'?'Off':SH[p]}</button>${M.att.get(k)?.status==='L'?'<small>Leave</small>':''}</td>`;}).join('')}</tr>`).join('')}</tbody><tfoot>${foot('D','Day',nd)}${foot('N','Night',nn)}</tfoot></table></div>`:empty('Is department me abhi staff nahi hai.','<button data-do="allot" data-id="'+d+'">Staff allot karein</button>')}`;
},
overtime(){
  const a=V.month+'-01',b=monthEnd(V.month),l=M.ot(a,b,V.odept?+V.odept:null),min=l.reduce((s,r)=>s+r.min,0),amt=l.reduce((s,r)=>s+r.amount,0),nr=l.filter(r=>r.noRate),adm=isAdmin();
  const c=M.cfg;
  return `<div class="bar"><h1>Overtime <small>${MON[+V.month.slice(5)-1]} ${V.month.slice(0,4)}</small></h1><input type="month" id="f-month" data-bind="month" value="${V.month}" aria-label="Mahina"><select id="f-odept" data-bind="odept" aria-label="Department">${dopt(V.odept,'Sab department')}</select>${adm?'<button data-do="rates">Rate dalein</button>':''}${Store.demo?'':'<button class="line" data-do="otcsv">Excel ke liye download</button>'}</div>
  <div class="figs"><div><b>${Math.round(min/60).toLocaleString('en-IN')}</b><span>Overtime ghante</span></div>${adm?`<div class="hot"><b>${rs(amt)}</b><span>Overtime amount</span></div>`:''}<div><b>${l.length}</b><span>Staff ka overtime</span></div></div>
  <p class="small">Day me ${hr(c.duty_day)} aur Night me ${hr(c.duty_night)} ke baad ka samay overtime gina jata hai. ${+c.off_ot?'Weekly off ya holiday par poora kaam overtime hai. ':''}${adm?'<a href="#setup">Niyam badlein</a>':''}</p>
  ${adm&&nr.length?`<div class="note y">${nr.length} staff ka rate nahi dala hai, unka amount total me nahi juda: ${nr.slice(0,6).map(r=>esc(r.e.name)).join(', ')}${nr.length>6?' aur '+(nr.length-6):''}. <button class="link" data-do="rates">Rate dalein</button></div>`:''}
  ${l.length?`<table class="stack"><thead><tr><th>Staff<th>Department<th class="r">Din<th class="r">Overtime${adm?'<th class="r">Rate per ghanta<th class="r">Amount':''}<th></tr></thead><tbody>${l.map(r=>{const q=M.otRate(r.e,b<M.today?b:M.today);return `<tr><td>${esc(r.e.name)} <small>${esc(r.e.code)}</small><td>${esc(dname(r.days.at(-1).v.dept))}<td class="r">${r.days.length}<td class="r">${hr(r.min)}${adm?`<td class="r">${q==null?`<button class="link" data-do="rate" data-id="${r.e.id}">Rate dalein</button>`:'₹'+q}<td class="r"><b>${r.noRate&&!r.amount?'':rs(r.amount)}</b>`:''}<td><button class="line" data-do="otdays" data-id="${r.e.id}">Din wise</button></tr>`;}).join('')}</tbody></table>`:empty('Is mahine me abhi koi overtime nahi mila.')}`;
},
manpower(){
  const A=M.analyse(V.from,V.to),rows=A.rows.filter(r=>r.set).sort((a,b)=>(b.gap??0)-(a.gap??0)),mx=Math.max(1,...rows.map(r=>Math.abs(r.gap||0))),diff=A.setRoll-A.want,adm=isAdmin();
  const head=!A.days?'Analysis ke liye attendance data chahiye':!rows.length?'Pehle har machine ki zarurat bharein':diff>0?`Plant me ${diff} staff zarurat se jyada hai`:diff<0?`Plant me ${-diff} staff ki kami hai`:'Plant me staff bilkul barabar hai';
  return `<div class="bar"><h1>${head}</h1><input type="date" id="f-from" data-bind="from" value="${V.from}" aria-label="Kab se"><input type="date" id="f-to" data-bind="to" value="${V.to}" aria-label="Kab tak"></div>
  ${rows.length&&A.days?`<div class="figs"><div class="hot"><b>${A.want}</b><span>Staff chahiye</span></div><div><b>${A.setRoll}</b><span>Staff hai</span></div><div><b>${A.spareAll}</b><span>Extra jagah par</span></div><div><b>${A.hireAll}</b><span>Kam jagah par</span></div>${adm?`<div><b>${rs(A.otCost)}</b><span>Overtime har mahine</span></div>`:''}</div>
  <p class="small">${A.days} kaam ke dinon ki attendance se. "Staff chahiye" me roz ki absent, leave aur off ka hissa bhi juda hai, taaki machine par poore aadmi rahein.</p>
  <h2>Kis department me kam, kis me extra</h2>${rows.map(r=>`<div class="need"><b>${esc(r.name)}</b><div class="two"><span>${r.gap<0?-r.gap+' kam':''}<i style="width:${r.gap<0?-r.gap/mx*75:0}%"></i></span><span><i style="width:${r.gap>0?r.gap/mx*75:0}%"></i>${r.gap>0?r.gap+' extra':r.gap===0?'barabar':''}</span></div><small>${r.want==null?'data nahi':`${r.want} chahiye, ${r.roll} hai`}</small></div>`).join('')}
  <h2>Kya karein</h2>${A.moves.length?`<table class="stack"><thead><tr><th>Sujhav<th class="r">Overtime har mahine kam ho sakta hai${adm?'<th class="r">Bachat har mahine':''}<th></tr></thead><tbody>${A.moves.map(m=>`<tr><td>${esc(m.from.name)} se ${m.n} staff ${esc(m.to.name)} me lagayein<td class="r">${hr(Math.round(m.hours)*60)}${adm?`<td class="r good">${m.save?rs(m.save):''}`:''}<td><button class="line" data-do="move" data-from="${m.from.id}" data-to="${m.to.id}">Staff chunein</button></tr>`).join('')}</tbody></table>`:'<p>Abhi ek department se dusre me bhejne layak koi sujhav nahi hai.</p>'}
  <p>${A.spare>A.hire?`Ye karne ke baad bhi ${A.spare-A.hire} staff extra rahega. Nayi bharti rokein, aur inhe leave ki jagah bharne ya naye kaam me lagayein.`:A.hire>A.spare?`Extra staff lagane ke baad bhi ${A.hire-A.spare} staff ki kami rahegi. Itni bharti ki zarurat hai.`:''}${adm&&A.save?` Kul andazan bachat ${rs(A.save)} har mahine, agar bheje gaye staff se utna overtime band ho jaye.`:''}</p>
  <h2>Poora hisab</h2><div class="scroll"><table><thead><tr><th>Department<th class="r">Day chahiye<th class="r">Day aate hain<th class="r">Night chahiye<th class="r">Night aate hain<th class="r">Attendance<th class="r">Overtime har mahine</tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.name)}<td class="r">${r.needD}<td class="r ${r.avgD<r.needD-.5?'bad':''}">${r.avgD.toFixed(1)}<td class="r">${r.needN}<td class="r ${r.avgN<r.needN-.5?'bad':''}">${r.avgN.toFixed(1)}<td class="r">${r.attend==null?'':Math.round(r.attend*100)+'%'}<td class="r">${hr(Math.round(r.otMonth)*60)}</tr>`).join('')}</tbody></table></div>`:empty(!A.days?'Is tareekh me attendance nahi mili. PagarBook ki file dalne par ye hisab apne aap banega.':'Neeche har machine ya kaam par Day aur Night me kitne aadmi chahiye wo bharein. Usi se sahi zarurat niklegi.')}
  ${A.missing.length&&rows.length?`<div class="note">In department ki zarurat nahi bhari, isliye ye hisab me nahi hain: ${A.missing.map(esc).join(', ')}</div>`:''}
  <div class="bar" style="margin-top:34px"><h2 style="margin:0 auto 0 0">Machine aur kaam ki zarurat</h2><button data-do="post">Machine ya kaam jodein</button></div>
  ${M.d.posts.some(p=>p.active)?`<table class="stack"><thead><tr><th>Machine ya kaam<th>Department<th class="r">Day me aadmi<th class="r">Night me aadmi<th></tr></thead><tbody>${M.d.posts.filter(p=>p.active).map(p=>`<tr><td>${esc(p.name)}<td>${esc(dname(p.dept_id))}<td class="r">${p.need_d}<td class="r">${p.need_n}<td><button class="line" data-do="post" data-id="${p.id}">Badlein</button></tr>`).join('')}</tbody></table>`:''}`;
},
staff(){
  const l=M.d.emps.filter(e=>(V.off||e.active)&&hit(e)&&(!V.dept||String(M.deptOn(e,M.today)??'none')===V.dept));
  return `<div class="bar"><h1>Staff <small>${M.d.emps.filter(e=>e.active).length} log</small></h1><button data-do="emp">Naya staff</button><button class="line" data-do="import">Excel se dalein</button></div>
  <div class="bar"><input id="f-find" data-bind="find" type="search" placeholder="Naam ya code" value="${esc(V.find)}" aria-label="Naam ya code"><select id="f-dept" data-bind="dept" aria-label="Department">${dopt(V.dept,'Sab department')}<option value="none"${V.dept==='none'?' selected':''}>Department nahi diya</option></select><label class="chk"><input type="checkbox" id="f-off" data-bind="off"${V.off?' checked':''}>Chhod chuke staff bhi</label></div>
  ${l.length?`<table class="stack"><thead><tr><th>Staff<th>Department<th>Kaam<th>Shift<th>Weekly off${isAdmin()?'<th class="r">Overtime rate':''}<th></tr></thead><tbody>${l.map(e=>{const q=M.otRate(e,M.today);return `<tr><td>${esc(e.name)} <small>${esc(e.code)}${e.active?'':', chhod diya'}</small><td>${esc(dname(M.deptOn(e,M.today)))}<td>${esc(e.designation)}<td>${SH[e.shift]}<td>${e.weekly_off==null?'Koi nahi':WD[e.weekly_off]}${isAdmin()?`<td class="r"><button class="link" data-do="rate" data-id="${e.id}">${q==null?'Rate dalein':'₹'+q+' per ghanta'}</button>`:''}<td><button class="line" data-do="emp" data-id="${e.id}">Badlein</button></tr>`;}).join('')}</tbody></table>`:first()}`;
},
setup(){
  if(!isAdmin())return '<div class="bar"><h1>Setup</h1></div><div class="note">Setup sirf Admin PIN se khulta hai.</div>';
  const c=M.cfg,i=(k,l,t,x)=>`<label>${l}<input id="s-${k}" name="${k}" type="${t}" value="${esc(c[k])}" ${x||'min="0" step="any"'} required></label>`,h=(k,l)=>`<label>${l}<input id="s-${k}" name="${k}" type="number" value="${+(c[k]/60).toFixed(2)}" min="1" max="24" step="any" required></label>`;
  return `<div class="bar"><h1>Setup</h1></div><form data-form="settings"><h2>Shift ka samay</h2><div class="form">${i('day_start','Day shuru','time',' ')}${i('day_end','Day khatam','time',' ')}${i('night_start','Night shuru','time',' ')}${i('night_end','Night khatam','time',' ')}</div>
  <h2>Overtime ke niyam</h2><div class="form">${h('duty_day','Day me kitne ghante ke baad overtime')}${h('duty_night','Night me kitne ghante ke baad overtime')}${i('ot_min','Kam se kam kitne minute par gine','number')}${i('ot_round','Kitne minute me round karein','number','min="1" step="1"')}${i('ot_mult','Salary wale rate ka kitna guna','number','min="0.5" max="5" step="any"')}${i('month_days','Mahine ke kaam ke din','number','min="1" max="31" step="any"')}${i('base_hours','Rate ke liye din ke ghante','number','min="1" max="24" step="any"')}${h('half_min','Itne ghante se kam par aadha din')}</div>
  <label class="chk"><input type="checkbox" id="s-off_ot" name="off_ot"${+c.off_ot?' checked':''}>Weekly off ya holiday par poora kaam overtime gine</label><div class="acts"><button>Save karein</button></div></form>
  <h2>Holiday</h2><form class="form" data-form="holiday"><label>Tareekh<input id="h-day" type="date" name="day" required></label><label>Naam<input id="h-name" name="name" placeholder="Jaise Holi"></label><button>Holiday jodein</button></form>
  ${M.d.holidays.map(x=>`<p>${full(x.day)} ${esc(x.name)} <button class="link" data-do="holDel" data-day="${x.day}">Hatayein</button></p>`).join('')}
  ${Store.demo?'':`<h2>PIN badlein</h2><form class="form" data-form="pin"><label>Kiska PIN<select id="p-role" name="role"><option value="admin">Admin (rate aur amount dikhega)</option><option value="supervisor">Supervisor (rate nahi dikhega)</option></select></label><label>Naya PIN (kam se kam 6)<input id="p-pin" name="pin" type="password" minlength="6" autocomplete="new-password" required></label><button>PIN badlein</button></form>`}`;
}};

// ---- dialogs ----
function dialog(title,body,form,btn){const d=$('#dlg');d.innerHTML=`<form data-form="${form||''}"><h2>${esc(title)}</h2>${body}<div class="acts">${btn?`<button>${btn}</button>`:''}<button type="button" class="line" data-do="close">${btn?'Rehne dein':'Band karein'}</button></div></form>`;label();if(!d.open)d.showModal();}
const pickList=(l,f)=>`<input id="d-find" type="search" placeholder="Naam ya code dhoondein" aria-label="Dhoondein"><div class="list">${l.map(e=>`<label class="chk" data-t="${esc((e.name+' '+e.code).toLowerCase())}"><input type="checkbox" name="emp" value="${e.id}">${esc(e.name)}<small>${f(e)}</small></label>`).join('')||'<p class="mute">Koi staff nahi mila.</p>'}</div>`;
const pay=(r,x)=>`<div class="form"><label>Rate kaise dena hai<select id="r-kind" name="kind">${opt([['ot','Seedha overtime rate, per ghanta'],['month','Mahine ki salary se'],['day','Din ki dihadi se']],r?.kind||'ot')}</select></label><label>Rakam (₹)<input id="r-amount" name="amount" type="number" min="0" step="any" value="${r?.amount??''}" required></label><label>Kis tareekh se<input id="r-from" name="eff_from" type="date" value="${x}" required></label></div><p class="small">Salary ya dihadi dene par ek ghante ka rate nikal kar ${M.cfg.ot_mult} guna kiya jata hai. Ye Setup me badal sakte hain.</p>`;
let imp=null;
const DO={
  close(){$('#dlg').close();},retry:show,print(){print();},
  logout(){Store.logout();win=null;login();},
  day(d){V.day=addDays(V.day,+d.n);show();},
  week(d){if(Object.keys(V.edits).length)return toast('Pehle roster ke badlav Save karein ya hatayein.',true);V.week=+d.n?addDays(V.week,+d.n):monday(today());show();},
  rcell(d){const cur=V.edits[d.k]||plan(d.k),nx={D:'N',N:'O',O:'D'}[cur];if(nx===plan(d.k))delete V.edits[d.k];else V.edits[d.k]=nx;draw();},
  rfill(d){for(const x of range(V.week,addDays(V.week,6)))for(const e of M.staff(x)){if(M.deptOn(e,x)!==+V.rdept||x<today())continue;const k=e.id+'|'+x;let p=M.plan(e,addDays(x,-7));if(M.hol.has(x)||M.hol.has(addDays(x,-7)))p=M.hol.has(x)?'O':M.plan(e,x);if(d.v==='swap')p={D:'N',N:'D',O:'O'}[p];if(p===M.plan(e,x))delete V.edits[k];else V.edits[k]=p;}draw();toast(Object.keys(V.edits).length?'Dekh kar Save karein. Beete hue din nahi badle.':'Is hafte ka roster pehle se aisa hi hai.');},
  rcancel(){V.edits={};draw();},
  async rsave(){const p=Object.entries(V.edits).map(([k,shift])=>({emp_id:+k.split('|')[0],day:k.split('|')[1],shift}));const old=V.edits;V.edits={};if(!await save('roster',p,'Roster save ho gaya.')){V.edits=old;if(win)draw();}},
  dept(d){const x=M.dept.get(+d.id);dialog(x?'Department badlein':'Naya department',`<input type="hidden" name="id" value="${x?.id??''}"><label>Naam<input id="d-name" name="name" required value="${esc(x?.name)}"></label>${x?`<label class="chk"><input type="checkbox" name="close">Ye department band karein</label>`:''}`,'dept','Save karein');},
  allot(d){const id=+d.id,l=M.staff(M.today).filter(e=>M.homeOn(e,M.today)!==id).sort((a,b)=>(a.dept_id!=null)-(b.dept_id!=null));dialog(dname(id)+' me staff allot karein',`<p class="small">Ye unka apna department ban jayega. Kuch din ke liye bhejna ho to Staff transfer use karein.</p><input type="hidden" name="dept" value="${id}">${pickList(l,e=>esc(dname(M.homeOn(e,M.today))))}`,'allot','Allot karein');},
  move(d){
    const from=d.from||(d.id?M.deptOn(M.emp.get(+d.id),M.today):'')||'';
    dialog('Staff dusre department me bhejein',`<div class="form"><label>Kahan se<select id="m-from" name="from">${dopt(from,'Sab department')}</select></label><label>Kahan bhejna hai<select id="m-to" name="to" required>${dopt(d.to||'','Chunein')}</select></label><label>Kab se<input id="m-a" name="a" type="date" value="${M.today}" required></label><label>Kab tak<input id="m-b" name="b" type="date" value="${M.today}"></label></div><label class="chk"><input type="checkbox" id="m-perm" name="perm">Permanent transfer</label><div id="m-list" data-one="${d.id||''}" data-shift="${d.shift||''}"></div><label>Wajah<input id="m-why" name="reason" placeholder="Jaise kaam jyada hai"></label>`,'move','Bhejein');moveList();
  },
  moveEnd(d){const m=M.d.moves.find(x=>x.id===+d.id),e=M.emp.get(m.emp_id);dialog(e.name+' ko wapas bulayein',`<input type="hidden" name="id" value="${m.id}"><label>${esc(dname(m.to_dept))} me aakhri din<input id="e-day" name="day" type="date" value="${addDays(M.today,-1)}" required></label><p class="small">Kal ki tareekh rakhne par aaj se hi apne department me gina jayega.</p>`,'moveEnd','Wapas bulayein');},
  att(d){
    const e=M.emp.get(+d.id),v=M.at(e,d.day),st='PHAL'.includes(v.st)?v.st:'P',lo=t=>t==null?'':fromMin(t).replace(' ','T');
    dialog(e.name+', '+dm(d.day),`<input type="hidden" name="id" value="${e.id}"><input type="hidden" name="day" value="${d.day}"><div class="form"><label>Status<select id="a-st" name="status">${opt([['P',ST.P],['H',ST.H],['A',ST.A],['L',ST.L]],st)}</select></label><label>Shift<select id="a-sh" name="shift">${opt([['D','Day'],['N','Night']],v.shift)}</select></label><label>IN<input id="a-in" name="in" type="datetime-local" value="${lo(v.in)}"></label><label>OUT<input id="a-out" name="out" type="datetime-local" value="${lo(v.out)}"></label><label>Overtime minute (khali rakhein to apne aap)<input id="a-ot" name="ot" type="number" min="0" max="1440" value="${M.att.get(e.id+'|'+d.day)?.ot_min??''}"></label><label>Note<input id="a-note" name="note" value="${esc(v.note)}"></label></div>${v.manual?`<p><button type="button" class="link" data-do="attDel" data-id="${e.id}" data-day="${d.day}">Haath ka badlav hatakar PagarBook ka data rakhein</button></p>`:''}`,'att','Save karein');
  },
  attDel(d){save('att_del',{emp_id:+d.id,day:d.day},'PagarBook ka data wapas aa gaya.');},
  otdays(d){const r=M.ot(V.month+'-01',monthEnd(V.month),V.odept?+V.odept:null).find(x=>x.e.id===+d.id),a=isAdmin();dialog(r.e.name+' ka overtime',`<table class="stack"><thead><tr><th>Din<th>IN<th>OUT<th class="r">Overtime${a?'<th class="r">Amount':''}<th></tr></thead><tbody>${r.days.map(({v,amount})=>`<tr><td>${dm(v.day)} ${SH[v.shift]}${v.plan==='O'?' <small>off par kaam</small>':''}<td>${clock(v.in)}<td>${clock(v.out)}<td class="r">${hr(v.ot)}${a?`<td class="r">${amount==null?'rate nahi':rs(amount)}`:''}<td><button type="button" class="line" data-do="att" data-id="${r.e.id}" data-day="${v.day}">Badlein</button></tr>`).join('')}</tbody></table>`);},
  otcsv(){const l=M.ot(V.month+'-01',monthEnd(V.month),V.odept?+V.odept:null),a=isAdmin(),q=x=>{x=String(x);if(/^[=+\-@]/.test(x))x="'"+x;return '"'+x.replace(/"/g,'""')+'"';},rows=[['Code','Naam','Department','Tareekh','Shift','IN','OUT','Overtime ghante',...(a?['Rate','Amount']:[])]];for(const r of l)for(const {v,amount} of r.days)rows.push([r.e.code,r.e.name,dname(v.dept),v.day,SH[v.shift],clock(v.in),clock(v.out),(v.ot/60).toFixed(2),...(a?[M.otRate(r.e,v.day)??'',amount==null?'':amount.toFixed(2)]:[])]);const u=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(q).join(',')).join('\r\n')],{type:'text/csv'}));Object.assign(document.createElement('a'),{href:u,download:'overtime-'+V.month+'.csv'}).click();setTimeout(()=>URL.revokeObjectURL(u),5000);},
  rate(d){const e=M.emp.get(+d.id),l=(M.rat.get(e.id)||[]).slice().reverse();dialog(e.name+' ka overtime rate',`<input type="hidden" name="emp" value="${e.id}">${pay(l[0],l.length?M.today:M.today.slice(0,8)+'01')}${l.length?`<h3>Ab tak ke rate</h3>${l.map(r=>`<p class="small">${full(r.eff_from)} se: ₹${esc(r.amount)} ${{ot:'per ghanta',day:'per din',month:'per mahina'}[r.kind]}</p>`).join('')}`:''}`,'rates','Save karein');},
  rates(){const l=M.staff(M.today).filter(e=>!V.odept||M.deptOn(e,M.today)===+V.odept).sort((a,b)=>(M.otRate(a,M.today)!=null)-(M.otRate(b,M.today)!=null));dialog('Kai staff ka rate ek saath',`${pay(null,M.today.slice(0,8)+'01')}<label class="chk"><input type="checkbox" id="d-all">Neeche dikh rahe sab chunein</label>${pickList(l,e=>{const q=M.otRate(e,M.today);return q==null?'rate nahi':'₹'+q+' per ghanta';})}`,'rates','Save karein');},
  post(d){const p=M.d.posts.find(x=>x.id===+d.id);dialog(p?'Zarurat badlein':'Machine ya kaam jodein',`<input type="hidden" name="id" value="${p?.id??''}"><div class="form"><label>Machine ya kaam ka naam<input id="n-name" name="name" required value="${esc(p?.name)}"></label><label>Department<select id="n-dept" name="dept" required>${dopt(p?.dept_id||'','Chunein')}</select></label><label>Day me kitne aadmi<input id="n-d" name="d" type="number" min="0" max="999" required value="${p?.need_d??0}"></label><label>Night me kitne aadmi<input id="n-n" name="n" type="number" min="0" max="999" required value="${p?.need_n??0}"></label></div>${p?'<label class="chk"><input type="checkbox" name="close">Ye machine ya kaam band hai</label>':''}`,'post','Save karein');},
  emp(d){const e=M.emp.get(+d.id);dialog(e?'Staff badlein':'Naya staff',`<div class="form"><label>Code (PagarBook wala)<input id="w-code" name="code" required value="${esc(e?.code)}"${e?' readonly':''}></label><label>Naam<input id="w-name" name="name" required value="${esc(e?.name)}"></label>${e?.dept_id!=null?`<label>Department<input readonly value="${esc(dname(M.deptOn(e,M.today)))}, transfer se badlein"></label>`:`<label>Department<select id="w-dept" name="dept_id">${dopt('','Baad me')}</select></label>`}<label>Kaam ya pad<input id="w-des" name="designation" value="${esc(e?.designation)}"></label><label>Mobile<input id="w-ph" name="phone" type="tel" value="${esc(e?.phone)}"></label><label>Aam shift<select id="w-sh" name="shift">${opt([['D','Day'],['N','Night']],e?.shift||'D')}</select></label><label>Weekly off<select id="w-off" name="weekly_off">${opt(WD.map((x,i)=>[i,x]),e?e.weekly_off??'':0,'Koi nahi')}</select></label><label>Kab join kiya<input id="w-join" name="joined" type="date" value="${e?.joined||''}"></label>${e?`<label>Kaam chhoda (tareekh)<input id="w-left" name="left_on" type="date" value="${e.left_on||''}"></label>`:''}</div>`,'emp','Save karein');},
  holDel(d){save('holiday_del',{day:d.day},'Holiday hata diya.');},
  import(){imp=null;dialog('PagarBook ki file dalein',`<p>PagarBook se download ki hui attendance report (Excel ya CSV) chunein. Portal khud code, naam, tareekh aur IN/OUT pehchanta hai, aur aap badal bhi sakte hain. Sirf staff list bhi dal sakte hain.</p><label>File<input id="i-file" type="file" accept=".xlsx,.xls,.csv,.txt"></label><div id="i-out"></div>`,'import','Portal me dalein');$('#dlg button').disabled=true;}
};
const plan=k=>M.plan(M.emp.get(+k.split('|')[0]),k.split('|')[1]);
function moveList(){
  const box=$('#m-list'),f=$('#m-from').value,to=$('#m-to').value,one=+box.dataset.one,sh=box.dataset.shift,rank={P:0,H:0,W:1};
  const l=M.staff(M.today).map(e=>M.at(e,M.today)).filter(v=>(!f||v.dept===+f)&&String(v.dept)!==to&&(!sh||v.shift===sh)).sort((a,b)=>(rank[a.st]??2)-(rank[b.st]??2));
  box.innerHTML=pickList(l.map(v=>v.e),e=>{const v=M.at(e,M.today);return SH[v.shift]+', '+ST[v.st];});if(one){const c=box.querySelector(`input[value="${one}"]`);if(c)c.checked=true;}
}
let lib;const xlsx=()=>lib||(lib=new Promise((ok,no)=>{const s=Object.assign(document.createElement('script'),{src:'xlsx.full.min.js',onload:ok,onerror:()=>{lib=null;no(Error('Excel reader load nahi hua.'));}});document.head.append(s);}));
async function readImport(file){
  try{
    await xlsx();const wb=XLSX.read(new Uint8Array(await file.arrayBuffer()),{type:'array',raw:/\.(csv|txt)$/i.test(file.name)});
    let best=null;for(const n of wb.SheetNames){const rows=XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,raw:true,defval:''}),h=HR.mapHead(rows);if(!best||h.n>best.h.n)best={rows,h};}
    if(best.h.row<0)throw Error('Is file me code ya naam wala column nahi mila. File yahan bhej dein, main iska format jod dunga.');
    imp={rows:best.rows,head:best.h.row,map:best.h.map,day:HR.titleDay(best.rows,best.h.row,file.name)};importView();
  }catch(e){imp=null;$('#dlg button').disabled=true;$('#i-out').innerHTML=`<div class="note">${esc(e.message)}</div>`;}
}
function importView(){
  const R=imp.res=HR.readFile(imp.rows,imp.head,imp.map,imp.day),cols=(imp.rows[imp.head]||[]).map((c,i)=>[i,String(c).trim()||'Column '+(i+1)]);
  const fresh=R.staff.filter(s=>!M.d.emps.some(e=>e.code===s.code)),F=[['code','Code'],['name','Naam'],['dept','Department'],['dt','Tareekh aur samay ek saath'],['date','Tareekh'],['time','Samay'],['in','IN'],['out','OUT'],['punches','Sab punch ek khane me'],['dir','IN ya OUT ka nishan'],['status','Status']];
  imp.fresh=fresh;
  const ok=R.staff.length>0;$('#dlg button').disabled=!ok;
  $('#i-out').innerHTML=`<div class="note"><b>${R.staff.length} staff, ${R.punches.length} punch${R.marks.length?`, ${R.marks.length} bina samay ke status`:''}</b>${R.days.length?`<br>${full(R.days[0])} se ${full(R.days.at(-1))}`:'<br>Isme attendance nahi mili, sirf staff list hai.'}${fresh.length?`<br>${fresh.length} naye staff jud jayenge: ${fresh.slice(0,5).map(s=>esc(s.name)).join(', ')}${fresh.length>5?'…':''}`:''}${R.bad?`<br>${R.bad} line samajh nahi aayi, wo chhod di jayengi.`:''}</div>
  ${R.punches.length?`<p class="small">Pehle punch: ${R.punches.slice(0,4).map(p=>esc(p[0])+' '+dm(p[1].slice(0,10))+' '+p[1].slice(11)).join(', ')}</p>`:''}
  ${!HR.dated(imp.map)&&(imp.map.in!=null||imp.map.status!=null||imp.map.punches!=null)?`<label>Ye report kis din ki hai<input id="i-day" type="date" value="${imp.day}"></label>`:''}
  <details${R.punches.length||!R.days.length?'':' open'}><summary>Column sahi nahi hai to yahan badlein</summary><div class="form">${F.map(([k,n])=>`<label>${n}<select id="i-${k}" data-map="${k}">${opt(cols,imp.map[k]??'','Nahi hai')}</select></label>`).join('')}</div></details>`;
}

// ---- forms ----
const FORM={
  async login(f){const b=$('main button');b.disabled=true;try{await Store.login(f.get('pin'));show();}catch(e){toast(e.message,true);b.disabled=false;}},
  dept(f){const id=+f.get('id')||null;if(id&&f.get('close')){const n=M.staff(M.today).filter(e=>M.deptOn(e,M.today)===id||M.homeOn(e,M.today)===id).length;if(n)return toast(`Pehle is department ke ${n} staff ko dusri jagah allot karein.`,true);V.dept='';}
    save('dept',{id,name:f.get('name').trim(),active:!f.get('close')},'Department save ho gaya.');},
  allot(f){const to=+f.get('dept'),ids=f.getAll('emp').map(Number);if(!ids.length)return toast('Pehle staff chunein.',true);
    const es=ids.map(i=>M.emp.get(i)),a=es.filter(e=>e.dept_id==null),b=es.filter(e=>e.dept_id!=null);
    (async()=>{if(a.length&&!await save('emps',a.map(e=>({code:e.code,name:e.name,dept_id:to}))))return;if(b.length&&!await save('moves',b.map(e=>({emp_id:e.id,to_dept:to,day_from:today(),day_to:null,reason:'Allot'}))))return;toast(ids.length+' staff allot ho gaye.');})();},
  move(f){const ids=f.getAll('emp').map(Number),a=f.get('a'),b=f.get('perm')?null:f.get('b');if(!ids.length)return toast('Pehle staff chunein.',true);if(!f.get('perm')&&!b)return toast('Kab tak bhejna hai wo dalein, ya Permanent chunein.',true);if(b&&b<a)return toast('"Kab tak" ki tareekh "Kab se" ke baad honi chahiye.',true);
    save('moves',ids.map(emp_id=>({emp_id,to_dept:+f.get('to'),day_from:a,day_to:b,reason:f.get('reason')})),ids.length+' staff bhej diye.');},
  moveEnd(f){const m=M.d.moves.find(x=>x.id===+f.get('id'));if(f.get('day')>m.day_to)return toast('Ye tareekh pehle se tay '+dm(m.day_to)+' ke baad hai.',true);save('move_end',{id:m.id,day_to:f.get('day')},'Staff apne department me wapas.');},
  att(f){const g=k=>f.get(k)?f.get(k).replace('T',' ').slice(0,16):null,here='PH'.includes(f.get('status')),i=here?g('in'):null,o=here?g('out'):null;if(i&&o&&(o<=i||toMin(o)-toMin(i)>DAY))return toast('OUT ka samay IN ke baad aur 24 ghante ke andar hona chahiye.',true);
    save('att',[{emp_id:+f.get('id'),day:f.get('day'),status:f.get('status'),shift:f.get('shift'),in_at:i,out_at:o,ot_min:here?(f.get('ot')===''?null:+f.get('ot')):0,note:f.get('note')}],'Attendance save ho gayi.');},
  rates(f){const ids=f.getAll('emp').map(Number);if(!ids.length)return toast('Pehle staff chunein.',true);save('rates',ids.map(emp_id=>({emp_id,eff_from:f.get('eff_from'),kind:f.get('kind'),amount:+f.get('amount')})),ids.length+' staff ka rate save ho gaya.');},
  post(f){save('post',{id:+f.get('id')||null,name:f.get('name').trim(),dept_id:+f.get('dept'),need_d:+f.get('d'),need_n:+f.get('n'),active:!f.get('close')},'Zarurat save ho gayi.');},
  emp(f){const code=f.get('code').trim().toUpperCase(),old=M.d.emps.find(e=>e.code===code);if(old&&!$('#w-code').readOnly)return toast('Ye code pehle se '+old.name+' ka hai.',true);const left=f.get('left_on')||null;
    save('emps',[{code,name:f.get('name').trim(),dept_id:+f.get('dept_id')||null,designation:f.get('designation'),phone:f.get('phone'),shift:f.get('shift'),weekly_off:f.get('weekly_off')===''?null:+f.get('weekly_off'),joined:f.get('joined')||null,left_on:left,active:!left||left>today()}],'Staff save ho gaya.');},
  settings(f){const p={};for(const [k,v] of f){p[k]=['duty_day','duty_night','half_min'].includes(k)?Math.round(v*60):/start|end/.test(k)?v:+v;}p.off_ot=f.get('off_ot')?1:0;save('settings',p,'Setup save ho gaya. Hisab naye niyam se ban gaya.');},
  holiday(f){save('holiday',{day:f.get('day'),name:f.get('name')},'Holiday jud gaya.');},
  async pin(f){if(f.get('role')==='admin'){try{await Store.save('pin',{role:'admin',pin:f.get('pin')});DO.logout();toast('PIN badal gaya. Naye PIN se login karein.');}catch(e){fail(e);}return;}if(await save('pin',{role:f.get('role'),pin:f.get('pin')}))toast('PIN badal gaya.');},
  async import(){
    if(!imp||busy)return;busy=true;const R=imp.res,b=$('#dlg button');b.disabled=true;b.textContent='Dal raha hai…';
    try{if(imp.fresh.length)await Store.save('emps',imp.fresh.map(s=>({...s,active:true})));let n=0;if(R.punches.length)n=(await Store.save('punches',R.punches)).added;if(R.marks.length)await Store.save('marks',R.marks);
      if(R.days.length)V.day=R.days.at(-1);win=null;await ensure(...need());$('#dlg').close();draw();toast(R.punches.length?`${n} naye punch jude.${n<R.punches.length?' Baaki pehle se the.':''}`:'Staff list jud gayi.');}
    catch(e){b.disabled=false;b.textContent='Portal me dalein';fail(e);}finally{busy=false;}
  }
};

// ---- events ----
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-do],[data-set],[data-go],[data-dept]');if(!b)return;const d=b.dataset;
  if(d.do)DO[d.do](d);
  else if(d.set){V[d.set]=d.v;show();}
  else if(d.go!=null){V.st=d.go;V.dept='';V.find='';location.hash='hazri';}
  else if(d.dept){V.dept=d.dept;location.hash='departments';}
});
document.addEventListener('submit',e=>{e.preventDefault();const k=e.target.dataset.form;if(k)FORM[k](new FormData(e.target));});
document.addEventListener('input',e=>{
  if(e.target.id==='f-find'){V.find=e.target.value;draw();}
  if(e.target.id==='d-find'){const q=e.target.value.toLowerCase();for(const l of document.querySelectorAll('#dlg .list label'))l.hidden=!l.dataset.t.includes(q);}
});
document.addEventListener('change',e=>{
  const t=e.target,k=t.dataset.bind;
  if(k&&k!=='find'){
    if(k==='rdept'&&Object.keys(V.edits).length){t.value=V.rdept;return toast('Pehle roster ke badlav Save karein ya hatayein.',true);}
    const v=t.type==='checkbox'?t.checked:t.value;if(v===''&&/date|month/.test(t.type)){t.value=V[k];return;}
    const old=V[k];V[k]=v;if(V.from>V.to||HR.dayNo(V.to)-HR.dayNo(V.from)>180){V[k]=old;t.value=old;return toast('Tareekh sahi chunein, zyada se zyada 180 din.',true);}show();
  }
  if(t.id==='m-from'||t.id==='m-to'){const b=$('#m-list');b.dataset.shift='';moveList();}
  if(t.id==='m-perm')$('#m-b').disabled=t.checked;
  if(t.id==='d-all')for(const l of document.querySelectorAll('#dlg .list label'))if(!l.hidden)l.querySelector('input').checked=t.checked;
  if(t.id==='i-file'&&t.files[0])readImport(t.files[0]);
  if(t.id==='i-day'&&imp){imp.day=t.value;importView();}
  if(t.dataset.map&&imp){imp.map[t.dataset.map]=t.value===''?null:+t.value;importView();$('#i-out details').open=true;}
});
function route(){const h=location.hash.slice(1);const p=PAGES.some(x=>x[0]===h)?h:'aaj';if(p!==V.page){if(p!=='departments'&&V.page==='departments')V.dept='';if(p==='departments'&&V.dept==='none')V.dept='';scrollTo(0,0);}V.page=p;show();}
addEventListener('hashchange',route);
addEventListener('beforeunload',e=>{if(Object.keys(V.edits).length)e.preventDefault();});
// Keep the open day board fresh without disturbing someone who is typing.
setInterval(async()=>{if(document.hidden||busy||!Store.signedIn||!win||$('#dlg').open||V.page!=='aaj')return;try{const w=win;win=null;await ensure(...need()).catch(e=>{win=w;throw e;});draw();}catch(e){if(e.login)fail(e);}},300000);
route();
}
