{
const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const {addDays,weekday,range,hhmm,fromMin,toMin,DAY}=HR;
const WD=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'],MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const dm=d=>+d.slice(8)+' '+MON[+d.slice(5,7)-1],full=d=>WD[weekday(d)]+', '+dm(d)+' '+d.slice(0,4);
const rs=n=>'₹'+Math.round(n).toLocaleString('en-IN'),hr=m=>{m=Math.round(m);return Math.floor(m/60).toLocaleString('en-IN')+' hr'+(m%60?' '+m%60+' min':'');},clock=t=>t==null?'':fromMin(t).slice(11);
const SH={D:'Day',N:'Night',O:'Off'},ST={P:'Present',H:'Half day',A:'Absent',L:'Leave',O:'Weekly off',W:'Shift not started',X:'No data yet'};
const PAGES=[['aaj','Today'],['hazri','Attendance'],['departments','Departments'],['needed','Staff needed'],['transfer','Staff transfer'],['roster','Duty roster'],['overtime','Overtime'],['manpower','Manpower'],['staff','Staff'],['setup','Setup']];
const ADMIN_PAGES=[['discipline','Discipline']];
const today=()=>fromMin(HR.plantNow()).slice(0,10);
const monday=d=>addDays(d,-((weekday(d)+6)%7)),monthEnd=m=>addDays(m+'-01',+new Date(Date.UTC(+m.slice(0,4),+m.slice(5),0)).getUTCDate()-1);
const V={page:'aaj',day:today(),shift:'',dept:'',find:'',st:'',week:monday(today()),rview:'machine',mach:'',rdept:'',edits:{},month:today().slice(0,7),odept:'',from:addDays(today(),-29),to:today(),off:false,iemp:'',inc:'',ikind:'',iyear:'',icx:false};
let M=null,win=null,busy=false;

// ---- loading ----
// Punches from 9 days earlier are also read, so a night shift that began before the range is matched correctly.
async function ensure(a,b){
  if(win&&a>=win[0]&&b<=win[1])return;
  const f=[a,addDays(today(),-32)].sort()[0],t=[b,addDays(today(),14)].sort()[1];
  const span=HR.dayNo(t)-HR.dayNo(f)>185?[a,b]:[f,t];
  M=new HR.Model(await Store.load(addDays(span[0],-9),addDays(span[1],2)),HR.plantNow());win=span;
}
const need=()=>V.page==='overtime'||V.page==='roster'&&V.rview==='why'?[V.month+'-01',monthEnd(V.month)]:V.page==='roster'&&V.rview!=='machine'?[addDays(V.week,-7),addDays(V.week,6)]:V.page==='manpower'?[V.from,V.to]:[V.day<today()?V.day:today(),V.day>today()?V.day:today()];
async function show(){
  $('#demo').hidden=!Store.demo;
  if(!Store.signedIn)return login();
  $('#top').hidden=false;$('#out').hidden=Store.demo;installBtn();
  nav();
  try{if(!win)$('#main').innerHTML='<p class="wait">Loading…</p>';await ensure(...need());if(ADMIN_PAGES.some(x=>x[0]===V.page)&&!isAdmin()){V.page='aaj';history.replaceState(null,'','#aaj');}nav();draw();}catch(e){fail(e);}
}
// Pages for Admin only are added once the server has said who is logged in.
function nav(){
  const l=PAGES.slice();if(M&&isAdmin())l.splice(-1,0,...ADMIN_PAGES);
  $('#nav').innerHTML=l.map(([k,n])=>`<a href="#${k}"${k===V.page?' aria-current="page"':''}>${n}</a>`).join('');
  const cur=$('#nav [aria-current]');if(cur)$('#nav').scrollLeft=cur.offsetLeft-$('#nav').offsetLeft-40;
}
function draw(){
  const y=scrollY,f=document.activeElement,id=f&&f.id,pos=f&&f.selectionStart;
  $('#main').innerHTML=VIEW[V.page]();label();scrollTo(0,y);
  if(id){const n=document.getElementById(id);if(n&&n!==f){n.focus();try{n.setSelectionRange(pos,pos);}catch(e){}}}
}
function label(){for(const t of document.querySelectorAll('table.stack'))for(const r of t.tBodies[0].rows)[...r.cells].forEach((c,i)=>c.dataset.l=t.rows[0].cells[i]?.textContent||'');}
function login(){$('#top').hidden=true;$('#main').innerHTML=`<form class="login" data-form="login"><h1>Starish HR Portal</h1><label>PIN<input id="login-pin" name="pin" type="password" autocomplete="current-password" required autofocus></label><button>Login</button></form>`;}
function fail(e){console.error(e);if(e.login){win=null;M=null;$('#dlg').close();login();}else if(!win)$('#main').innerHTML=`<div class="note">${esc(e.message)}</div><button data-do="retry">Try again</button>`;toast(e.message,true);}
let tt;function toast(s,err){const t=$('#toast');t.textContent=s;t.className='on'+(err?' err':'');clearTimeout(tt);tt=setTimeout(()=>t.className='',err?6000:3000);}
async function save(op,p,msg){
  if(busy)return false;busy=true;
  try{const r=await Store.save(op,p);win=null;await ensure(...need());if($('#dlg').open)$('#dlg').close();draw();if(msg)toast(msg);return r;}
  catch(e){fail(e);return false;}finally{busy=false;}
}

// ---- small parts ----
const isAdmin=()=>M.d.role==='admin';
const depts=()=>M.d.depts.filter(d=>d.active);
const dname=id=>M.dept.get(id)?.name||'No department';
const opt=(list,v,first)=>(first!=null?`<option value="">${esc(first)}</option>`:'')+list.map(([k,n])=>`<option value="${esc(k)}"${String(k)===String(v)?' selected':''}>${esc(n)}</option>`).join('');
const dopt=(v,first)=>opt(depts().map(d=>[d.id,d.name]),v,first);
const seg=(key,list)=>`<div class="seg" role="group">${list.map(([k,n])=>`<button type="button" data-set="${key}" data-v="${k}" aria-pressed="${V[key]===k}">${n}</button>`).join('')}</div>`;
const dayPick=()=>`<button class="line" data-do="day" data-n="-1" aria-label="Previous day">‹</button><input type="date" id="f-day" data-bind="day" value="${V.day}" aria-label="Date"><button class="line" data-do="day" data-n="1" aria-label="Next day">›</button>`;
const shifts=()=>seg('shift',[['','Both shifts'],['D','Day'],['N','Night']]);
const tag=v=>`<span class="tag ${v.st}">${ST[v.st]}</span>`;
const hit=e=>{const q=V.find.trim().toLowerCase();return !q||(e.name+' '+e.code+' '+e.designation).toLowerCase().includes(q);};
const empty=(t,b)=>`<div class="note"><p>${t}</p>${b||''}</div>`;
const first=()=>empty('There is no staff in the portal yet. Upload the PagarBook Excel or CSV report, or a staff list. Departments and names are created for you.','<button data-do="import">Upload staff or attendance file</button> <button class="line" data-do="emp">Add one person by hand</button>');

// ---- pages ----
const VIEW={
aaj(){
  const b=M.board(V.day,V.shift),s=k=>b.reduce((a,r)=>a+r[k],0),max=Math.max(1,...b.map(r=>Math.max(r.total,r.need)));
  const isT=V.day===M.today,g=M.gaps(V.day).filter(x=>!V.shift||x.shift===V.shift),short=g.filter(x=>x.gap<0),extra=g.filter(x=>x.gap>0);
  const turn=M.staff(V.day).filter(e=>M.at(e,V.day).turn).length;
  if(!M.d.emps.length)return `<div class="bar"><h1>Today's attendance</h1></div>${first()}`;
  return `<div class="bar"><h1>${isT?"Today's attendance":'Attendance'} <small>${full(V.day)}</small></h1>${dayPick()}${shifts()}<button data-do="import">Upload PagarBook report</button></div>
  <p class="small">One PagarBook report has both Day and Night. Upload a day's report again the next morning to bring in its night shift and OUT times.</p>
  <div class="figs"><button data-go="P"><b>${s('P')}</b><span>Present</span></button><button data-go="A" class="${s('A')?'hot':''}"><b>${s('A')}</b><span>Absent</span></button><button data-go="L"><b>${s('L')}</b><span>Leave</span></button><button data-go="O"><b>${s('O')}</b><span>Weekly off</span></button><button data-go="W"><b>${s('W')}</b><span>Shift not started</span></button><button data-go=""><b>${s('total')}</b><span>Total staff</span></button></div>
  ${s('X')?`<div class="note y">No attendance data yet for ${s('X')} staff on ${full(V.day)}, so they are not counted as absent.${M.partial().includes(V.day)?` The report of ${dm(V.day)} was taken before the night shift began. Download the report of ${dm(V.day)} from PagarBook again and upload it.`:''} <button class="link" data-do="import">Upload PagarBook report</button></div>`:''}
  ${turn&&V.day===M.today?`<div class="note">${turn} staff did not come by day. The week has just started, so they may be on night shift now. They are not counted as absent until the night shift is known. To avoid this, make this week's <a href="#roster">duty roster</a>.</div>`:''}
  ${offNote(V.day)}${isT?missNote():''}
  <h2>By department</h2><div class="key"><span><i style="background:var(--okf)"></i>Present</span><span><i style="background:var(--badf)"></i>Absent</span><span><i style="background:var(--gold)"></i>Leave</span><span><i style="background:var(--rest)"></i>Off, shift not started or no data</span><span><i style="background:var(--ink);width:3px"></i>Staff needed <a href="#needed">Change</a></span></div>
  ${b.map(r=>{const w=n=>n?`width:${n/max*100}%`:'display:none',gap=r.P-r.need,wait=r.W+r.X>0;
    return `<div class="dept"><button class="link nm" data-dept="${r.id??''}">${esc(r.name)}</button><div class="track">${['P','A','L'].map(k=>`<i class="${k}" style="${w(r[k])}">${r[k]||''}</i>`).join('')}<i class="O" style="${w(r.O+r.W+r.X)}">${r.O+r.W+r.X||''}</i>${r.need?`<u style="left:calc(${r.need/max*100}% - 2px)"></u>`:''}</div><div class="small">${r.P} present, ${r.A} absent${r.need?`<br>${r.need} needed${wait?'':gap<0?`, <span class="bad">${-gap} short</span>`:gap?`, <span class="good">${gap} extra</span>`:', full'}`:''}</div></div>`;}).join('')}
  ${short.length?`<h2>Where staff is short</h2><table class="stack"><thead><tr><th>Department<th>Shift<th class="r">Needed<th class="r">Present<th class="r">Short<th></tr></thead><tbody>${short.map(x=>{const f=extra.filter(y=>y.shift===x.shift);return `<tr><td>${esc(x.name)}<td>${SH[x.shift]}<td class="r">${x.need}<td class="r">${x.here}<td class="r bad">${-x.gap}<td>${f.length?`<button class="line" data-do="move" data-from="${f[0].dept}" data-to="${x.dept}" data-shift="${x.shift}">Send from ${esc(f[0].name)} (${f[0].gap} extra)</button>`:'<small>No extra staff in this shift</small>'}</tr>`;}).join('')}</tbody></table>`:''}`;
},
hazri(){
  if(!M.d.emps.length)return `<div class="bar"><h1>Attendance</h1></div>${first()}`;
  const all=M.staff(V.day).map(e=>M.at(e,V.day)).filter(v=>(!V.shift||v.shift===V.shift)&&(!V.dept||String(v.dept??'none')===V.dept)&&hit(v.e)),vs=all.filter(v=>!V.st||v.st===V.st||V.st==='P'&&v.st==='H'||V.st==='F'&&v.flag);
  return `<div class="bar"><h1>Attendance <small>${full(V.day)}</small></h1>${dayPick()}<button data-do="import">Upload PagarBook report</button></div>
  <div class="bar"><input id="f-find" data-bind="find" type="search" placeholder="Name or code" value="${esc(V.find)}" aria-label="Name or code">
  <select id="f-dept" data-bind="dept" aria-label="Department">${dopt(V.dept,'All departments')}</select><select id="f-st" data-bind="st" aria-label="Status">${opt([...Object.entries(ST),['F','Punch missing']],V.st,'All statuses')}</select>${shifts()}</div>
  <p class="small">${vs.length} staff</p>
  <table class="stack"><thead><tr><th>Staff<th>Department<th>Shift<th>Status<th>IN<th>OUT<th class="r">Overtime<th></tr></thead><tbody>${vs.map(v=>`<tr><td>${esc(v.e.name)} <small>${esc(v.e.code)}</small><td>${esc(dname(v.dept))}<td>${SH[v.shift]}<td>${tag(v)}${v.manual?' <small>edited by hand</small>':''}${v.turn?' <small>may be on night shift</small>':''}${v.flag?`<small class="bad">${v.flag}</small>`:''}<td>${clock(v.in)}<td>${clock(v.out)}<td class="r">${v.ot?hr(v.ot):''}<td><button class="line" data-do="att" data-id="${v.e.id}" data-day="${V.day}">Edit</button></tr>`).join('')}</tbody></table>`;
},
departments(){
  const b=M.board(V.day,''),cur=V.dept&&M.dept.get(+V.dept);
  if(cur){
    const vs=M.staff(V.day).map(e=>M.at(e,V.day)).filter(v=>v.dept===cur.id),r=b.find(x=>x.id===cur.id)||{};
    return `<div class="bar"><h1>${esc(cur.name)} <small>${full(V.day)}</small></h1><button class="line" data-set="dept" data-v="">All departments</button><button class="line" data-do="dept" data-id="${cur.id}">Rename</button><button data-do="allot" data-id="${cur.id}">Assign staff</button></div>
    <div class="figs"><div><b>${r.P}</b><span>Present</span></div><div class="${r.A?'hot':''}"><b>${r.A}</b><span>Absent</span></div><div><b>${r.L}</b><span>Leave</span></div><div><b>${r.need}</b><span>Needed</span></div><div><b>${vs.length}</b><span>Total staff</span></div></div>
    <h2>Staff</h2><table class="stack"><thead><tr><th>Staff<th>Role<th>Shift<th>Status<th>IN<th></tr></thead><tbody>${vs.map(v=>`<tr><td>${esc(v.e.name)} <small>${esc(v.e.code)}</small><td>${esc(v.e.designation)}<td>${SH[v.shift]}<td>${tag(v)}<td>${clock(v.in)}<td>${M.homeOn(v.e,V.day)!==v.dept?`<small>From ${esc(dname(M.homeOn(v.e,V.day)))}</small>`:`<button class="line" data-do="move" data-id="${v.e.id}" data-from="${cur.id}">Send to another department</button>`}</tr>`).join('')}</tbody></table>`;
  }
  return `<div class="bar"><h1>Departments <small>${full(V.day)}</small></h1><button data-do="dept">New department</button></div>
  ${b.length?`<table class="stack"><thead><tr><th>Department<th class="r">Total staff<th class="r">Present<th class="r">Absent<th class="r">Leave<th class="r">Off or not started<th class="r">Needed<th></tr></thead><tbody>${b.map(r=>`<tr><td>${esc(r.name)}${r.moved?`<small>${r.moved} from other departments</small>`:''}<td class="r">${r.total}<td class="r good">${r.P}<td class="r ${r.A?'bad':''}">${r.A}<td class="r">${r.L}<td class="r">${r.O+r.W+r.X}<td class="r">${r.need||''}<td>${r.id==null?'<a href="#staff">View staff</a>':`<button class="line" data-set="dept" data-v="${r.id}">Open</button> <button class="line" data-do="allot" data-id="${r.id}">Assign staff</button>`}</tr>`).join('')}</tbody></table>`:empty('Create your first department, then assign staff to it.')}`;
},
needed(){
  const shut=M.closed(V.day);
  const r=depts().map(d=>({d,row:M.needRow(d.id,V.day),D:M.need(d.id,'D',V.day),N:M.need(d.id,'N',V.day),on:M.staff(V.day).filter(e=>M.deptOn(e,V.day)===d.id).map(e=>M.plan(e,V.day))}));
  const inp=(x,k)=>`<input id="q-${k}-${x.d.id}" name="${k}-${x.d.id}" type="number" min="0" max="999" step="1" inputmode="numeric" value="${x[k]}" aria-label="${esc(x.d.name)}, ${SH[k]}" class="num" required>`,c=(x,k)=>x.on.filter(p=>p===k).length;
  return `<div class="bar"><h1>Staff needed <small>${full(V.day)}</small></h1>${dayPick()}</div>
  <p>${shut?(M.hol.has(V.day)?'This is a holiday. Numbers entered here are used on this day only.':'This is the weekly off day. Enter only the departments that work today. The numbers stay the same for later Sundays, and working days keep their own numbers.'):'Enter how many people each department needs on this date. The numbers stay the same for the following working days until you change them, so change only the departments whose work has changed.'}</p>
  ${r.length?`<form data-form="needed"><table class="stack"><thead><tr><th>Department<th class="r">Day needed<th class="r">Day staff on duty list<th class="r">Night needed<th class="r">Night staff on duty list<th>In force since</tr></thead><tbody>${r.map(x=>`<tr><td>${esc(x.d.name)}<td class="r">${inp(x,'D')}<td class="r">${c(x,'D')}<td class="r">${inp(x,'N')}<td class="r">${c(x,'N')}<td>${x.row?dm(x.row.day):x.D+x.N?'Standard':'<span class="mute">Not entered</span>'}</tr>`).join('')}</tbody></table><div class="acts stick"><button>Save for ${dm(V.day)} onwards</button></div></form>`:first()}`;
},
transfer(){
  const t=M.today,ms=M.d.moves.filter(m=>M.emp.has(m.emp_id)),on=ms.filter(m=>m.day_to&&m.day_to>=t),old=ms.filter(m=>!on.includes(m)).slice(-30).reverse(),g=M.gaps(t);
  const from=m=>{const e=M.emp.get(m.emp_id);let d=e.dept_id;for(const x of M.mov.get(e.id)||[])if(!x.day_to&&x.day_from<=m.day_from&&x.id<m.id)d=x.to_dept;return d;};
  const row=(m,act)=>{const e=M.emp.get(m.emp_id);return `<tr><td>${esc(e.name)} <small>${esc(e.code)}</small><td>${esc(dname(from(m)))}<td>${esc(dname(m.to_dept))}<td>${dm(m.day_from)}${m.day_to?' to '+dm(m.day_to):' onwards, permanent'}<td>${esc(m.reason)}<td>${act?`<button class="line" data-do="moveEnd" data-id="${m.id}">Bring back</button>`:''}</tr>`;};
  const tb=(l,a)=>`<table class="stack"><thead><tr><th>Staff<th>Own department<th>Sent to<th>Dates<th>Reason<th></tr></thead><tbody>${l.map(m=>row(m,a)).join('')}</tbody></table>`;
  const ex=g.filter(x=>x.gap>0),sh=g.filter(x=>x.gap<0);
  return `<div class="bar"><h1>Staff transfer</h1><button data-do="move">Send staff</button></div>
  <div class="note"><p><b>Short today:</b> ${sh.map(x=>`${esc(x.name)} ${SH[x.shift]} (${-x.gap})`).join(', ')||'none'}</p><p><b>Extra today:</b> ${ex.map(x=>`${esc(x.name)} ${SH[x.shift]} (${x.gap})`).join(', ')||'none'}</p></div>
  <h2>Working in another department now</h2>${on.length?tb(on,true):'<p class="mute">No one is working in another department right now.</p>'}
  ${old.length?`<h2>Past and permanent transfers</h2>${tb(old)}`:''}`;
},
roster(){
  if(V.rview==='machine')return byMachine();
  if(V.rview==='plan')return fullWeek();
  if(V.rview==='why')return changes();
  const ds=range(V.week,addDays(V.week,6)),d=+V.rdept||depts()[0]?.id,fx=M.fixed(V.week);
  if(!d)return `<div class="bar"><h1>Duty roster</h1></div>${first()}`;V.rdept=String(d);
  const es=M.staff(ds[6]).filter(e=>ds.some(x=>M.deptOn(e,x)===d)),get=(e,x)=>V.edits[e.id+'|'+x]||M.plan(e,x),n=Object.keys(V.edits).length;
  const cnt=(x,s)=>es.filter(e=>M.deptOn(e,x)===d&&get(e,x)===s&&M.att.get(e.id+'|'+x)?.status!=='L').length;
  const foot=(s,nm)=>`<tr><th>${nm} on duty</th>${ds.map(x=>{const c=cnt(x,s),w=M.need(d,s,x);return `<td class="${w&&c<w&&c+cnt(x,s==='D'?'N':'D')>0?'bad':''}">${c}${w?` <small>of ${w} needed</small>`:''}</td>`;}).join('')}</tr>`;
  return `<div class="bar"><h1><span class="co">Starish Autopac </span>Duty roster <small>${esc(dname(d))}, ${dm(ds[0])} to ${dm(ds[6])}</small></h1><select id="f-rdept" data-bind="rdept" aria-label="Department">${dopt(d)}</select><button class="line" data-do="week" data-n="-7" aria-label="Previous week">‹</button><button class="line" data-do="week" data-n="0">This week</button><button class="line" data-do="week" data-n="7" aria-label="Next week">›</button></div>
  <div class="bar">${fx?'':'<button class="line" data-do="rfill" data-v="copy">Copy last week</button><button class="line" data-do="rfill" data-v="swap">Swap day and night</button>'}${Store.demo?'':'<button class="line" data-do="print">Print</button>'}${rosterTabs()}${n?`<button data-do="rsave">Save (${n} changes)</button><button class="line" data-do="rcancel">Discard changes</button>`:''}</div>
  ${fx?fixedNote(fx):'<p class="small noprint">Tap a box to choose Day, Night or Off, then save.</p>'}
  ${es.length?`<div class="scroll"><table class="ros"><thead><tr><th>Staff</th>${ds.map(x=>`<th${x===M.today?' class="good"':''}>${WD[weekday(x)]}<br>${dm(x)}</th>`).join('')}</tr></thead><tbody>${es.map(e=>`<tr><td>${esc(e.name)}<small>${esc(e.code)}</small></td>${ds.map(x=>{const k=e.id+'|'+x,p=get(e,x);if(M.deptOn(e,x)!==d)return '<td><small>other dept.</small></td>';return `<td><button class="cell ${p}${V.edits[k]?' new':''}" data-do="rcell" data-k="${k}" aria-label="${esc(e.name)}, ${dm(x)}, ${SH[p]}">${p==='O'?'Off':SH[p]}</button>${M.att.get(k)?.status==='L'?'<small>Leave</small>':''}</td>`;}).join('')}</tr>`).join('')}</tbody><tfoot>${foot('D','Day')}${foot('N','Night')}</tfoot></table></div>`:empty('This department has no staff yet.','<button data-do="allot" data-id="'+d+'">Assign staff</button>')}`;
},
overtime(){
  const a=V.month+'-01',b=monthEnd(V.month),l=M.ot(a,b,V.odept?+V.odept:null),min=l.reduce((s,r)=>s+r.min,0),amt=l.reduce((s,r)=>s+r.amount,0),nr=l.filter(r=>r.noRate);
  const c=M.cfg;
  return `<div class="bar"><h1>Overtime <small>${MON[+V.month.slice(5)-1]} ${V.month.slice(0,4)}</small></h1><input type="month" id="f-month" data-bind="month" value="${V.month}" aria-label="Month"><select id="f-odept" data-bind="odept" aria-label="Department">${dopt(V.odept,'All departments')}</select><button data-do="rates">Add rate</button>${Store.demo?'':'<button class="line" data-do="otcsv">Download for Excel</button>'}</div>
  <div class="figs"><div><b>${Math.round(min/60).toLocaleString('en-IN')}</b><span>Overtime hours</span></div><div class="hot"><b>${rs(amt)}</b><span>Overtime amount</span></div><div><b>${l.length}</b><span>Staff with overtime</span></div></div>
  <p class="small">Overtime is the time worked beyond the full length of the person's PagarBook shift. If the shift is not known, it counts after ${hr(c.duty_day)} in the day and ${hr(c.duty_night)} at night. ${+c.off_ot?'All work on a weekly off or holiday is overtime. ':''}<a href="#setup">Change rules</a></p>
  ${nr.length?`<div class="note y">${nr.length} staff have no rate, so their amount is not in the total: ${nr.slice(0,6).map(r=>esc(r.e.name)).join(', ')}${nr.length>6?' and '+(nr.length-6)+' more':''}. <button class="link" data-do="rates">Add rate</button></div>`:''}
  ${l.length?`<table class="stack"><thead><tr><th>Staff<th>Department<th class="r">Days<th class="r">Overtime<th class="r">Rate per hour<th class="r">Amount<th></tr></thead><tbody>${l.map(r=>{const q=M.otRate(r.e,b<M.today?b:M.today);return `<tr><td>${esc(r.e.name)} <small>${esc(r.e.code)}</small><td>${esc(dname(r.days.at(-1).v.dept))}<td class="r">${r.days.length}<td class="r">${hr(r.min)}<td class="r">${q==null?`<button class="link" data-do="rate" data-id="${r.e.id}">Add rate</button>`:'₹'+q}<td class="r"><b>${r.noRate&&!r.amount?'':rs(r.amount)}</b><td><button class="line" data-do="otdays" data-id="${r.e.id}">Day by day</button></tr>`;}).join('')}</tbody></table>`:empty('No overtime found for this month.')}`;
},
manpower(){
  const A=M.analyse(V.from,V.to),rows=A.rows.filter(r=>r.set).sort((a,b)=>(b.gap??0)-(a.gap??0)),mx=Math.max(1,...rows.map(r=>Math.abs(r.gap||0))),diff=A.setRoll-A.want;
  const head=!A.days?'Attendance data is needed for this analysis':!rows.length?'First enter how many people each department needs':diff>0?`The plant has ${diff} more staff than it needs`:diff<0?`The plant is short of ${-diff} staff`:'The plant has exactly the staff it needs';
  return `<div class="bar"><h1>${head}</h1><input type="date" id="f-from" data-bind="from" value="${V.from}" aria-label="From date"><input type="date" id="f-to" data-bind="to" value="${V.to}" aria-label="To date"></div>
  ${rows.length&&A.days?`<div class="figs"><div class="hot"><b>${A.want}</b><span>Staff needed</span></div><div><b>${A.setRoll}</b><span>Staff on roll</span></div><div><b>${A.spareAll}</b><span>Extra in some departments</span></div><div><b>${A.hireAll}</b><span>Short in some departments</span></div><div><b>${rs(A.otCost)}</b><span>Overtime per month</span></div></div>
  <p class="small">Based on attendance from ${A.days} working days. "Staff needed" also covers normal absence, leave and days off, so that every machine stays fully manned. Where the requirement changed between days, the average is used; the busiest day is in Full details.</p>
  <h2>Where staff is short or extra</h2>${rows.map(r=>`<div class="need"><b>${esc(r.name)}</b><div class="two"><span>${r.gap<0?-r.gap+' short':''}<i style="width:${r.gap<0?-r.gap/mx*75:0}%"></i></span><span><i style="width:${r.gap>0?r.gap/mx*75:0}%"></i>${r.gap>0?r.gap+' extra':r.gap===0?'exact':''}</span></div><small>${r.want==null?'no data':`${r.want} needed, ${r.roll} on roll`}</small></div>`).join('')}
  <h2>What to do</h2>${A.moves.length?`<table class="stack"><thead><tr><th>Suggestion<th class="r">Overtime that could be cut per month<th class="r">Saving per month<th></tr></thead><tbody>${A.moves.map(m=>`<tr><td>Move ${m.n} staff from ${esc(m.from.name)} to ${esc(m.to.name)}<td class="r">${hr(Math.round(m.hours)*60)}<td class="r good">${m.save?rs(m.save):''}<td><button class="line" data-do="move" data-from="${m.from.id}" data-to="${m.to.id}">Choose staff</button></tr>`).join('')}</tbody></table>`:'<p>There is no useful move between departments right now.</p>'}
  <p>${A.spare>A.hire?`${A.spare-A.hire} staff would still be extra. Pause new hiring, and use them to cover leave or for new work.`:A.hire>A.spare?`Even after using the extra staff, the plant would be short of ${A.hire-A.spare}. That many need to be hired.`:''}${A.save?` Estimated saving: ${rs(A.save)} per month, if the moved staff replace that overtime.`:''}</p>
  <h2>Full details</h2><div class="scroll"><table><thead><tr><th>Department<th class="r">Day needed (avg)<th class="r">Day present (avg)<th class="r">Night needed (avg)<th class="r">Night present (avg)<th class="r">On roll for busiest day<th class="r">Attendance<th class="r">Overtime per month</tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.name)}<td class="r">${+r.needD.toFixed(1)}<td class="r ${r.avgD<r.needD-.5?'bad':''}">${r.avgD.toFixed(1)}<td class="r">${+r.needN.toFixed(1)}<td class="r ${r.avgN<r.needN-.5?'bad':''}">${r.avgN.toFixed(1)}<td class="r">${r.wantPeak??''}<td class="r">${r.attend==null?'':Math.round(r.attend*100)+'%'}<td class="r">${hr(Math.round(r.otMonth)*60)}</tr>`).join('')}</tbody></table></div>`:empty(!A.days?'No attendance found for these dates. This analysis appears once PagarBook reports are uploaded.':'Enter the people needed by day and by night on the Staff needed page. The real requirement is worked out from that.','<a class="btn" href="#needed">Enter staff needed</a>')}
  ${A.missing.length&&rows.length?`<div class="note">These departments are left out because their requirement is not entered: ${A.missing.map(esc).join(', ')}</div>`:''}
  <p class="small">A department with no entry on the <a href="#needed">Staff needed</a> page uses the numbers set for its machine positions in the <a href="#roster">Duty roster</a>.</p>`;
},
staff(){
  const l=M.d.emps.filter(e=>(V.off||e.active)&&hit(e)&&(!V.dept||String(M.deptOn(e,M.today)??'none')===V.dept));
  return `<div class="bar"><h1>Staff <small>${M.d.emps.filter(e=>e.active).length} people</small></h1><button data-do="emp">New staff</button><button class="line" data-do="import">Upload from Excel</button></div>
  <div class="bar"><input id="f-find" data-bind="find" type="search" placeholder="Name or code" value="${esc(V.find)}" aria-label="Name or code"><select id="f-dept" data-bind="dept" aria-label="Department">${dopt(V.dept,'All departments')}<option value="none"${V.dept==='none'?' selected':''}>No department</option></select><label class="chk"><input type="checkbox" id="f-off" data-bind="off"${V.off?' checked':''}>Include staff who left</label></div>
  ${l.length?`<table class="stack"><thead><tr><th>Staff<th>Department<th>Role<th>Shift<th>Weekly off<th class="r">Overtime rate<th></tr></thead><tbody>${l.map(e=>{const q=M.otRate(e,M.today);return `<tr><td>${esc(e.name)} <small>${esc(e.code)}${e.active?'':', left'}</small><td>${esc(dname(M.deptOn(e,M.today)))}<td>${esc(e.designation)}<td>${SH[e.shift]}<td>${e.weekly_off==null?'None':WD[e.weekly_off]}<td class="r"><button class="link" data-do="rate" data-id="${e.id}">${q==null?'Add rate':'₹'+q+' per hour'}</button><td><button class="line" data-do="emp" data-id="${e.id}">Edit</button></tr>`;}).join('')}</tbody></table>`:first()}`;
},
discipline(){
  const all=M.d.incidents||[],E=x=>M.emp.get(x.emp_id),e=V.iemp?M.emp.get(+V.iemp):null,ok=all.filter(x=>!x.cancelled);
  if(e){
    const mine=all.filter(x=>x.emp_id===e.id&&(!V.inc||x.id===+V.inc)&&(!x.cancelled||V.icx)),n=k=>mine.filter(x=>!x.cancelled&&x.level===k).length;
    return `<div class="bar"><h1><span class="co">Starish Autopac </span>${V.inc?'Incident record':'Discipline record'} <small>${esc(e.name)}, ${esc(e.code)}</small></h1><button class="line" data-do="incBack">${V.inc?'All incidents of this person':'Back to the list'}</button>${Store.demo||V.inc&&!mine[0]?'':`<button${V.inc?'':' class="line"'} data-do="print">${V.inc?'Print form for signature':'Print or save PDF'}</button>`}${V.inc?'':`<button data-do="incident" data-emp="${e.id}">Record incident</button>`}</div>
    <p>${esc([dname(M.deptOn(e,M.today)),e.designation].filter(Boolean).join(', '))}${V.inc?'':`. ${mine.filter(x=>!x.cancelled).length} incidents: ${n('Very serious')} very serious, ${n('Serious')} serious, ${n('Minor')} minor.`}</p>
    ${!V.inc&&all.some(x=>x.emp_id===e.id&&x.cancelled)?`<label class="chk noprint"><input type="checkbox" id="f-icx" data-bind="icx"${V.icx?' checked':''}>Show cancelled entries</label>`:''}
    ${mine.map(x=>`<section class="inc${x.cancelled?' off':''}"><h2>${full(x.day)}${x.time_t?', '+x.time_t:''}: ${esc(x.kind)} <small>${x.level}</small></h2><dl>${[['What happened',x.detail],['Place',x.place],['Witness',x.witness],["Employee's explanation",x.reply],['Action taken',x.action],...x.notes.map(q=>[q.kind,(q.text?q.text+' ':'')+'('+stamp(q.on)+')']),['Recorded on',stamp(x.on)],['Cancelled',x.cancelled&&x.cancelled+' ('+stamp(x.cancelled_on)+')']].filter(r=>r[1]).map(r=>`<dt>${esc(r[0])}<dd>${esc(r[1])}`).join('')}<dt>Signed page<dd>${x.files.map(q=>`<span class="noprint"><button class="link" data-do="pageView" data-id="${q.id}">View ${q.type==='application/pdf'?'PDF':'photo'}</button> </span>uploaded ${stamp(q.on)}`).join('<br>')||'<span class="bad">Not uploaded yet</span>'}</dl>
      ${x.cancelled?'':`<div class="acts noprint"><button class="line" data-do="incNote" data-id="${x.id}">Add explanation or action</button><button class="line" data-do="pageAdd" data-id="${x.id}">Upload signed page</button>${V.inc?'':`<button class="line" data-do="incOne" data-id="${x.id}" data-emp="${e.id}">Open form and signed page</button>`}<button class="link" data-do="incCancel" data-id="${x.id}">Cancel this entry</button></div>`}</section>`).join('')||empty('No incident is recorded for this person.')}
    ${V.inc&&mine[0]?sheet(mine[0]):mine.length?'<div id="sign"><span>Employee ____________________</span><span>Witness ____________________</span><span>For the company ____________________</span></div>':''}`;
  }
  const l=ok.filter(x=>hit(E(x))&&(!V.dept||String(M.deptOn(E(x),M.today)??'none')===V.dept)&&(!V.ikind||x.kind===V.ikind)&&(!V.iyear||x.day.startsWith(V.iyear))),by=new Map();
  for(const x of l){const r=by.get(x.emp_id)||by.set(x.emp_id,{e:E(x),n:0,s:0,last:x}).get(x.emp_id);r.n++;if(x.level!=='Minor')r.s++;}
  return `<div class="bar"><h1>Discipline <small>Only Admin can see this page</small></h1><button data-do="incident">Record incident</button>${ok.length?'<button class="line" data-do="incXlsx">Download Excel</button>':''}${Store.demo?'':'<button class="line" data-do="print">Print blank form</button>'}</div>
  ${ok.length?`<div class="bar"><input id="f-find" data-bind="find" type="search" placeholder="Name or code" value="${esc(V.find)}" aria-label="Name or code"><select id="f-dept" data-bind="dept" aria-label="Department">${dopt(V.dept,'All departments')}</select><select id="f-ikind" data-bind="ikind" aria-label="Type of incident">${opt([...new Set(ok.map(x=>x.kind))].map(k=>[k,k]),V.ikind,'All types')}</select><select id="f-iyear" data-bind="iyear" aria-label="Year">${opt([...new Set(ok.map(x=>x.day.slice(0,4)))].map(k=>[k,k]),V.iyear,'All years')}</select></div>
  ${l.length?`<h2>By person</h2><table class="stack"><thead><tr><th>Staff<th>Department<th class="r">Incidents<th class="r">Serious or very serious<th>Latest<th></tr></thead><tbody>${[...by.values()].sort((a,b)=>b.s-a.s||b.n-a.n).map(r=>`<tr><td>${esc(r.e.name)} <small>${esc(r.e.code)}${r.e.active?'':', left'}</small><td>${esc(dname(M.deptOn(r.e,M.today)))}<td class="r">${r.n}<td class="r">${r.s}<td>${dm(r.last.day)} ${r.last.day.slice(0,4)}<td><button class="line" data-do="incWho" data-emp="${r.e.id}">Full record</button></tr>`).join('')}</tbody></table>
  <h2>All incidents</h2><table class="stack"><thead><tr><th>Date<th>Staff<th>Type<th>What happened<th>Action taken<th>Signed page<th></tr></thead><tbody>${l.map(x=>{const a=[x.action,...x.notes.filter(q=>q.kind==='Action taken').map(q=>q.text)].filter(Boolean).at(-1);return `<tr><td>${dm(x.day)} ${x.day.slice(0,4)}<td>${esc(E(x).name)} <small>${esc(E(x).code)}</small><td>${esc(x.kind)}<small>${x.level}</small><td>${esc(x.detail)}<td>${esc(a||'None yet')}<td>${x.files.length?'Uploaded':'<span class="bad">Pending</span>'}<td><button class="line" data-do="incOne" data-id="${x.id}" data-emp="${x.emp_id}">Open</button></tr>`;}).join('')}</tbody></table>`:'<p>No incident matches this search.</p>'}`
  :empty('No incident has been recorded yet. Record each one on the day it happens, with what was seen and what the employee said, so that it can be shown at the appraisal.')}${sheet(null)}`;
},
setup(){
  const c=M.cfg,i=(k,l,t,x)=>`<label>${l}<input id="s-${k}" name="${k}" type="${t}" value="${esc(c[k])}" ${x||'min="0" step="any"'} required></label>`,h=(k,l)=>`<label>${l}<input id="s-${k}" name="${k}" type="number" value="${+(c[k]/60).toFixed(2)}" min="1" max="24" step="any" required></label>`;
  return `<div class="bar"><h1>Setup</h1></div><form data-form="settings"><h2>Shift times</h2><div class="form">${i('day_start','Day starts','time',' ')}${i('day_end','Day ends','time',' ')}${i('night_start','Night starts','time',' ')}${i('night_end','Night ends','time',' ')}</div>
  <p class="small">These times apply only to staff whose shift was not in the PagarBook report.</p><h2>Overtime rules</h2><div class="form">${h('duty_day','Overtime after how many hours by day')}${h('duty_night','Overtime after how many hours by night')}${i('ot_min','Smallest overtime counted (minutes)','number')}${i('ot_round','Round down to (minutes)','number','min="1" step="1"')}${i('ot_mult','Multiplier on salary-based rate','number','min="0.5" max="5" step="any"')}${i('month_days','Working days in a month','number','min="1" max="31" step="any"')}${i('base_hours','Hours in a day, for the rate','number','min="1" max="24" step="any"')}${h('half_min','Half day if worked less than (hours)')}</div>
  <label class="chk"><input type="checkbox" id="s-off_ot" name="off_ot"${+c.off_ot?' checked':''}>Count all work on a weekly off or holiday as overtime</label><div class="acts"><button>Save</button></div></form>
  <h2>Holiday</h2><form class="form" data-form="holiday"><label>Date<input id="h-day" type="date" name="day" required></label><label>Name<input id="h-name" name="name" placeholder="For example, Holi"></label><button>Add holiday</button></form>
  ${M.d.holidays.map(x=>`<p>${full(x.day)} ${esc(x.name)} <button class="link" data-do="holDel" data-day="${x.day}">Remove</button></p>`).join('')}
  ${Store.demo?'':`<h2>${isAdmin()?'Change PIN':'Change your PIN'}</h2><form class="form" data-form="pin">${isAdmin()?'<label>Whose PIN<select id="p-role" name="role"><option value="admin">Admin</option><option value="supervisor">Supervisor</option></select></label>':'<input type="hidden" name="role" value="supervisor">'}<label>New PIN (at least 6 characters)<input id="p-pin" name="pin" type="password" minlength="6" autocomplete="new-password" required></label><button>Change PIN</button></form>`}`;
}};

const rosterTabs=()=>seg('rview',[['machine','One day'],['plan','Full week'],['week','Staff by day'],['why','Changes']]);
const posts=()=>M.d.posts.filter(p=>p.active).sort((a,b)=>a.sort-b.sort||a.id-b.id),mname=p=>p.machine||dname(p.dept_id);
const seatText=p=>p?mname(p)+': '+p.name:'';
// Who works at which part of each machine, by day and by night.
function byMachine(){
  const day=V.day,fx=M.fixed(day),ps=posts(),names=[...new Set(ps.map(mname))],AWAY={A:'absent',L:'leave',O:'off'};if(!names.includes(V.mach))V.mach='';
  const open=!M.closed(day); // on a Sunday or holiday only the people on duty are shown, and nobody is missing
  const at=new Map(),used=new Set(ps.map(p=>p.dept_id)),rest=[];
  for(const e of M.staff(day)){const p=M.seat(e,day),v=M.at(e,day);if(!open&&v.st==='O')continue;if(p)(at.get(p.id)||at.set(p.id,[]).get(p.id)).push(v);else if(used.has(v.dept)||!open)rest.push(v);}
  const who=v=>`<span class="who${AWAY[v.st]?' away':''}">${esc(v.e.name)} <small>${esc([v.e.code,v.e.designation].filter(Boolean).join(', '))}</small>${AWAY[v.st]?` <b>${AWAY[v.st]}</b>`:''}</span>`;
  const cell=(p,s)=>{const l=(at.get(p.id)||[]).filter(v=>v.shift===s),n=s==='D'?p.need_d:p.need_n,gap=n-l.filter(v=>!AWAY[v.st]).length;
    return `<td><div>${l.map(who).join('')}${open&&n&&gap>0?`<span class="bad">${gap} more needed</span>`:''}${!n&&!l.length?'<span class="mute">Not running</span>':''}</div>`;};
  const shown=names.filter(n=>!V.mach||n===V.mach);
  return `<div class="bar"><h1><span class="co">Starish Autopac </span>Duty roster <small>${full(day)}</small></h1>${dayPick()}${rosterTabs()}</div>
  <div class="bar"><select id="f-mach" data-bind="mach" aria-label="Machine">${opt(names.map(n=>[n,n]),V.mach,'All machines')}</select>${Store.demo?'':'<button class="line" data-do="print">Print</button>'}<button class="line" data-do="post">Add machine or position</button></div>
  ${offNote(day)}${!open?'':fx?fixedNote(fx):'<p class="small noprint">Tap Change to choose who works at a position and in which shift. To make and fix the roster of a whole week, open Full week.</p>'}
  ${ps.length?shown.filter(n=>open||ps.some(p=>mname(p)===n&&at.has(p.id))).map(n=>{const l=ps.filter(p=>mname(p)===n&&(open||at.has(p.id))),c=s=>l.reduce((a,p)=>a+(at.get(p.id)||[]).filter(v=>v.shift===s&&!AWAY[v.st]).length,0),w=k=>l.reduce((a,p)=>a+p[k],0);
    return `<section class="mach"><h2>${esc(n)} <small>${open?`Day ${c('D')} of ${w('need_d')}, Night ${c('N')} of ${w('need_n')}`:`Day ${c('D')}, Night ${c('N')}`}</small></h2><table class="stack crew"><thead><tr><th>Position<th>Day<th>Night<th></tr></thead><tbody>${l.map(p=>`<tr><td>${esc(p.name)}${cell(p,'D')}${cell(p,'N')}<td class="noprint">${fx||!open?'':`<button class="line" data-do="seat" data-id="${p.id}" data-day="${day}" aria-label="Change ${esc(n)}, ${esc(p.name)}">Change</button>`}</tr>`).join('')}</tbody></table></section>`;}).join(''):empty('No machine has been added yet. Add each machine and its positions, then choose who works there.','<button data-do="post">Add machine or position</button>')}
  ${rest.length&&!V.mach?`<h2>${open?'Not placed on any machine':'Also on duty'}</h2><p>${rest.map(v=>`${esc(v.e.name)} <small>${esc(v.e.code)}, ${esc(dname(v.dept))}, ${SH[v.shift]}</small>`).join('; ')}</p>`:''}`;
}

// On a Sunday or holiday: how many came, whether the report is there, and who is planned.
function offNote(day){
  if(!M.closed(day))return '';
  const vs=M.staff(day).map(e=>M.at(e,day)),here=vs.filter(v=>v.here).length,plan=vs.filter(v=>v.plan!=='O').length,name=M.hol.get(day)||(M.hol.has(day)?'Holiday':['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][weekday(day)]);
  const none=day<=M.today&&M.got.size>0&&!M.got.has(day);
  return `<div class="note noprint${none?' y':''}"><b>${esc(name)}, ${M.hol.has(day)?'holiday':'weekly off day'}.</b> ${none?`No PagarBook report has been uploaded for ${dm(day)}, so the portal does not know yet who came.${here?` ${here} staff are marked present so far.`:''} <button class="link" data-do="import">Upload PagarBook report</button>`:day>M.today?`${plan} staff planned for duty.`:`${here} staff came to work${plan?`, ${plan} were planned`:''}. Everyone else is off, not absent.`}${day>=today()?` <button class="link" data-do="offday" data-day="${day}">Choose who works</button>`:''}</div>`;
}
const missNote=()=>{const l=M.missing(),h=M.partial(),n=l=>l.map(d=>WD[weekday(d)]+' '+dm(d)).join(', ');return (h.length?`<div class="note y">The report of ${n(h)} was taken before the night shift began, so night staff and some OUT times are missing. Download it from PagarBook again and upload it. <button class="link" data-do="import">Upload PagarBook report</button></div>`:'')+(l.length?`<div class="note y">No PagarBook report uploaded for ${n(l)}. <button class="link" data-do="import">Upload PagarBook report</button></div>`:'');};
const fixedNote=w=>`<div class="note noprint"><b>The roster of this week is fixed</b> (${dm(w.on)}, ${w.by==='admin'?'Admin':'Supervisor'}). <button class="link" data-do="weekOpen" data-week="${w.week}">Open for changes</button></div>`;
const weekName=w=>`${dm(w)} to ${dm(addDays(w,6))} ${addDays(w,6).slice(0,4)}`;
// First day of the week that can still be planned, or null when the week is over.
const weekStart=w=>addDays(w,6)<today()?null:w<today()?today():w;
// The whole week for every person: at which position, in which shift and on which days.
function weekPlan(w){
  const ds=range(w,addDays(w,6)),out=[];
  for(const e of M.staff(ds[6])){
    const days=ds.map(d=>{const v=M.at(e,d);return {d,off:v.st==='O',leave:v.st==='L',shift:v.shift,post:M.seat(e,d),dept:v.dept};});
    out.push({e,days,work:days.filter(x=>!x.off)});
  }
  return out;
}
const KINDS=['Late coming or leaving early','Absent without informing','Left the work place','Sleeping on duty','Did not follow instructions','Fight, threat or abusive language','Safety rule broken','Careless work or damage','Theft or dishonesty','Alcohol, tobacco or drugs','Phone use on duty','Other'];
const ACTIONS=['Verbal warning','Written warning','Asked for a written explanation','Suspended','Sent home for the day','Other action'];
const stamp=t=>dm(t.slice(0,10))+' '+t.slice(0,4)+', '+t.slice(11);
// The A4 form that the employee signs. Hindi stands beside English because it is for the shop floor. Without an incident it is a blank form.
function sheet(x){
  const e=x&&M.emp.get(x.emp_id),v=t=>x?esc(t||''):'',row=(...c)=>`<tr>${c.map(([en,hi,t,span])=>`<th>${en}<small>${hi}</small><td${span?` colspan="${span}"`:''}>${v(t)}`).join('')}</tr>`;
  const box=(en,hi,t,h)=>`<div class="bx" style="min-height:${h}mm"><b>${en} <small>${hi}</small></b><p>${v(t)}</p></div>`,said=x?[x.reply,...x.notes.filter(q=>/explanation/.test(q.kind)).map(q=>q.text)].filter(Boolean).join('\n'):'',did=x?[x.action,...x.notes.filter(q=>q.kind==='Action taken').map(q=>q.text)].filter(Boolean).join('\n'):'';
  const sig=(en,hi)=>`<div><i></i><b>${en}</b><small>${hi}</small><small>Date / तारीख: ______________</small></div>`;
  return `<section class="sheet"><header><b>Starish Autopac</b><h2>Incident Report <small>घटना रिपोर्ट</small></h2><span>No. ${x?'INC-'+x.id:'____________'}</span></header>
  <table>${row(['Employee name','कर्मचारी का नाम',e?.name],['Employee code','कोड',e?.code])}${row(['Department','विभाग',e&&dname(M.deptOn(e,x.day))],['Role','पद',e?.designation])}${row(['Date of incident','घटना की तारीख',x&&dm(x.day)+' '+x.day.slice(0,4)],['Time','समय',x?.time_t])}${row(['Place or machine','स्थान या मशीन',x?.place],['How serious','गंभीरता',x?.level])}${row(['Type of incident','घटना का प्रकार',x?.kind,3])}${row(['Witness','गवाह',x?.witness,3])}</table>
  ${box('What happened','क्या हुआ',x?.detail,38)}${box("Employee's explanation",'कर्मचारी का स्पष्टीकरण',said,38)}${box('Action taken','की गई कार्रवाई',did,18)}
  <p class="told">This report was read out and explained to me. My signature shows that I have been told about it. It does not mean that I agree with it.<br>यह रिपोर्ट मुझे पढ़कर सुनाई और समझाई गई है। मेरे हस्ताक्षर का अर्थ है कि मुझे इसकी जानकारी दी गई है। इसका अर्थ यह नहीं है कि मैं इससे सहमत हूँ।</p>
  <div class="sig">${sig('Employee','कर्मचारी')}${sig('Witness','गवाह')}${sig('Supervisor','सुपरवाइज़र')}${sig('For the company','कंपनी की ओर से')}</div>
  <p class="told">☐ Employee refused to sign / कर्मचारी ने हस्ताक्षर करने से मना किया</p></section>`;
}
// Photos are made smaller before they are sent, so that a phone picture uploads quickly and stays readable.
async function readPage(file){
  let blob=file,type=file.type;
  if(type!=='application/pdf'){
    const img=await createImageBitmap(file).catch(()=>{throw Error('This file cannot be read. Use a JPG or PNG photo, or a PDF.');}),k=Math.min(1,1800/Math.max(img.width,img.height)),c=document.createElement('canvas');
    c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0,c.width,c.height);
    type='image/jpeg';blob=await new Promise(ok=>c.toBlob(ok,type,.82));
  }
  if(blob.size>4e6)throw Error('The PDF is larger than 4 MB. Upload a photo or a smaller PDF.');
  const data=await new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result.split(',')[1]);r.onerror=()=>no(Error('The file could not be read.'));r.readAsDataURL(blob);});
  return {name:file.name,type,data};
}
const REASONS=['Absent or on leave','Extra workload','Weekly shift rotation','Machine breakdown or no job','Skill or training','Staff request','Performance or discipline','Roster correction','Other'];
const why=()=>`<div class="form"><label>Reason for the change<select id="y-reason" name="reason" required>${opt(REASONS.map(r=>[r,r]),'','Choose a reason')}</select></label><label>Details (needed for Other)<input id="y-note" name="note" maxlength="200" placeholder="For example, who is absent"></label></div>`;
const whyOk=f=>f.get('reason')!=='Other'||f.get('note').trim()?{reason:f.get('reason'),note:f.get('note').trim()}:(toast('Write the details of the reason.',true),null);
// Every roster change with its reason, and what the reasons add up to.
const changeRows=()=>M.d.changes.filter(c=>c.day.slice(0,7)===V.month&&M.emp.has(c.emp_id)).sort((a,b)=>b.id-a.id);
const postName=id=>id==null?'':seatText(M.post.get(id));
const changeText=c=>[c.from_post!==c.to_post?(postName(c.from_post)||'Not placed')+' to '+(postName(c.to_post)||'not placed'):'',c.from_shift!==c.to_shift?SH[c.from_shift]+' to '+SH[c.to_shift]:''].filter(Boolean).join('; ');
const changeDays=c=>c.days?c.days>1?c.days+' days from '+dm(c.day):dm(c.day):dm(c.day)+' onwards';
function changes(){
  const l=changeRows(),count=f=>{const m=new Map();for(const c of l){const k=f(c);if(k)m.set(k,(m.get(k)||0)+1);}return [...m].sort((a,b)=>b[1]-a[1]);};
  const bars=x=>{const top=x[0]?.[1]||1;return x.map(([k,n])=>`<div class="tally"><span>${esc(k)}</span><i style="width:${n/top*100}%"></i><b>${n}</b></div>`).join('');};
  const mach=c=>{const p=M.post.get(c.from_post??c.to_post);return p?mname(p):dname(M.emp.get(c.emp_id).dept_id);},people=count(c=>M.emp.get(c.emp_id).name+' ('+M.emp.get(c.emp_id).code+')');
  return `<div class="bar"><h1><span class="co">Starish Autopac </span>Roster changes <small>${MON[+V.month.slice(5)-1]} ${V.month.slice(0,4)}</small></h1><input type="month" id="f-month" data-bind="month" value="${V.month}" aria-label="Month">${rosterTabs()}</div>
  ${l.length?`<div class="bar">${Store.demo?'':'<button class="line" data-do="print">Print or save PDF</button><button class="line" data-do="whyXlsx">Download Excel</button>'}</div>
  <div class="cols"><section><h2>By reason</h2>${bars(count(c=>c.reason))}</section><section><h2>By machine</h2>${bars(count(mach).slice(0,9))}</section><section><h2>Staff changed most often</h2>${bars(people.slice(0,9))}</section></div>
  <h2>All changes</h2><table class="stack"><thead><tr><th>Date<th>Staff<th>Change<th>Reason<th>Saved</tr></thead><tbody>${l.map(c=>{const e=M.emp.get(c.emp_id);return `<tr><td>${changeDays(c)}<td>${esc(e.name)} <small>${esc(e.code)}</small><td>${esc(changeText(c))}<td>${esc(c.reason)}${c.note?`<small>${esc(c.note)}</small>`:''}<td>${dm(c.on.slice(0,10))} ${c.on.slice(11)}<small>${c.role==='admin'?'Admin':'Supervisor'}</small></tr>`;}).join('')}</tbody></table>`:empty('No roster change has been saved for this month. Whenever someone is moved to another position or shift, the reason is asked and shown here.')}`;
}
const dayList=l=>l.map(x=>WD[weekday(x.d)]).join(', ');
function fullWeek(){
  const w=V.week,fx=M.fixed(w),start=weekStart(w),ps=posts(),names=[...new Set(ps.map(mname))],P=weekPlan(w),at=new Map(),used=new Set(ps.map(p=>p.dept_id));if(!names.includes(V.mach))V.mach='';
  // The day most people are off is said once at the top; other off days are shown beside the name.
  const offs=range(w,addDays(w,6)).filter((d,i)=>P.filter(r=>r.days[i].off).length>P.length/2);
  for(const r of P)for(const x of r.work)if(x.post){const k=x.post.id+x.shift,m=at.get(k)||at.set(k,new Map()).get(k);(m.get(r)||m.set(r,[]).get(r)).push(x);}
  const who=(r,l)=>{const off=r.days.filter(x=>x.off&&!offs.includes(x.d)),lv=l.filter(x=>x.leave),sun=l.filter(x=>offs.includes(x.d)),n=[l.length<r.work.length?dayList(l)+' only':sun.length?'also '+dayList(sun):'',off.length?dayList(off)+' off':'',lv.length?dayList(lv)+' leave':''].filter(Boolean).join('; ');return `<span class="who">${esc(r.e.name)} <small>${esc([r.e.code,r.e.designation].filter(Boolean).join(', '))}</small>${n?` <em>${n}</em>`:''}</span>`;};
  const list=(p,s)=>[...(at.get(p.id+s)||[])],shown=names.filter(n=>!V.mach||n===V.mach),can=start&&!fx;
  // Average people per working day, so someone placed for two days does not count as a whole person.
  const cnt=(p,s)=>{const n=7-offs.length;return n?Math.round(list(p,s).reduce((a,[,l])=>a+l.filter(x=>!offs.includes(x.d)).length,0)/n*10)/10:0;};
  const cell=(p,s)=>{const l=list(p,s),n=s==='D'?p.need_d:p.need_n,gap=Math.floor(n-cnt(p,s));return `<td><div>${l.map(x=>who(...x)).join('')}${gap>0?`<span class="bad">${gap} more needed</span>`:''}${!n&&!l.length?'<span class="mute">Not running</span>':''}</div>`;};
  const rest=P.filter(r=>r.work.length&&!r.work.some(x=>x.post)&&used.has(r.work[0].dept));
  return `<div class="bar"><h1><span class="co">Starish Autopac </span>Duty roster <small>${weekName(w)}</small></h1><button class="line" data-do="week" data-n="-7" aria-label="Previous week">‹</button><button class="line" data-do="week" data-n="0">This week</button><button class="line" data-do="week" data-n="7" aria-label="Next week">›</button>${rosterTabs()}</div>
  <div class="bar">${can?`<button data-do="weekMake">1. Make this week's roster</button><button data-do="weekFix">2. Fix this week</button>`:''}<select id="f-mach" data-bind="mach" aria-label="Machine">${opt(names.map(n=>[n,n]),V.mach,'All machines')}</select>${Store.demo?'':'<button class="line" data-do="print">Print or save PDF</button><button class="line" data-do="weekXlsx">Download Excel</button>'}</div>
  ${fx?fixedNote(fx):start?'<p class="small noprint">First make the roster: keep the shifts of last week, or swap Day and Night. Then correct names with Change. When it is right, fix the week so that nobody can change it by mistake.</p>':'<p class="small noprint">This week is over. It can be printed, but not changed.</p>'}
  ${offs.map(d=>{const on=P.filter(r=>r.work.some(x=>x.d===d));return `<p><b>${WD[weekday(d)]} ${dm(d)}${M.hol.get(d)?' ('+esc(M.hol.get(d))+')':''}:</b> off, ${on.length?`except ${on.length} on duty: ${on.map(r=>`${esc(r.e.name)} <small>${esc(r.e.code)}, ${SH[r.work.find(x=>x.d===d).shift]}</small>`).join('; ')}`:'nobody planned for duty'}${d>=today()?` <button class="link noprint" data-do="offday" data-day="${d}">Choose who works</button>`:''}</p>`;}).join('')}
  ${ps.length?shown.map(n=>{const l=ps.filter(p=>mname(p)===n),c=s=>+l.reduce((a,p)=>a+cnt(p,s),0).toFixed(1),q=k=>l.reduce((a,p)=>a+p[k],0);
    return `<section class="mach"><h2>${esc(n)} <small>Day ${c('D')} of ${q('need_d')}, Night ${c('N')} of ${q('need_n')}</small></h2><table class="stack crew"><thead><tr><th>Position<th>Day<th>Night<th></tr></thead><tbody>${l.map(p=>`<tr><td>${esc(p.name)}${cell(p,'D')}${cell(p,'N')}<td class="noprint">${can?`<button class="line" data-do="seat" data-id="${p.id}" data-day="${start}" aria-label="Change ${esc(n)}, ${esc(p.name)}">Change</button>`:''}</tr>`).join('')}</tbody></table></section>`;}).join(''):empty('No machine has been added yet. Add each machine and its positions, then choose who works there.','<button data-do="post">Add machine or position</button>')}
  ${rest.length&&!V.mach?`<h2>Not placed on any machine</h2><p>${rest.map(r=>`${esc(r.e.name)} <small>${esc(r.e.code)}, ${esc(dname(r.work[0].dept))}, ${SH[r.work[0].shift]}</small>`).join('; ')}</p>`:''}
  <div id="sign"><span>Prepared by ____________________</span><span>Approved by ____________________</span></div>`;
}

// ---- dialogs ----
function dialog(title,body,form,btn){const d=$('#dlg');d.innerHTML=`<form data-form="${form||''}"><h2>${esc(title)}</h2>${body}<div class="acts">${btn?`<button>${btn}</button>`:''}<button type="button" class="line" data-do="close">${btn?'Cancel':'Close'}</button></div></form>`;label();if(!d.open)d.showModal();}
const pickList=(l,f)=>`<input id="d-find" type="search" placeholder="Search name or code" aria-label="Search"><div class="list">${l.map(e=>`<label class="chk" data-t="${esc((e.name+' '+e.code).toLowerCase())}"><input type="checkbox" name="emp" value="${e.id}">${esc(e.name)}<small>${f(e)}</small></label>`).join('')||'<p class="mute">No staff found.</p>'}</div>`;
const pay=(r,x)=>`<div class="form"><label>How to set the rate<select id="r-kind" name="kind">${opt([['ot','Direct overtime rate per hour'],['month','From monthly salary'],['day','From daily wage']],r?.kind||'ot')}</select></label><label>Amount (₹)<input id="r-amount" name="amount" type="number" min="0" step="any" value="${r?.amount??''}" required></label><label>From which date<input id="r-from" name="eff_from" type="date" value="${x}" required></label></div><p class="small">For a salary or daily wage, the hourly rate is worked out and multiplied by ${M.cfg.ot_mult}. You can change this in Setup.</p>`;
let imp=null;
const DO={
  close(){$('#dlg').close();},retry:show,print(){print();},
  logout(){Store.logout();win=null;M=null;Object.assign(V,{iemp:'',inc:'',ikind:'',iyear:'',icx:false});login();},
  incWho(d){V.iemp=d.emp;V.inc='';draw();scrollTo(0,0);},
  incOne(d){V.iemp=d.emp;V.inc=d.id;draw();scrollTo(0,0);},
  incBack(){if(V.inc)V.inc='';else V.iemp='';draw();scrollTo(0,0);},
  incident(d){
    const e=d.emp&&M.emp.get(+d.emp),l=M.staff(M.today).slice().sort((a,b)=>a.name.localeCompare(b.name));
    dialog('Record incident',`${e?`<p><b>${esc(e.name)}</b> ${esc(e.code)}</p><input type="hidden" name="emp" value="${e.id}">`:pickList(l,x=>esc(x.code+', '+dname(M.deptOn(x,M.today)))).replaceAll('type="checkbox"','type="radio"')}
    <div class="form"><label>Date<input type="date" id="x-day" name="day" value="${today()}" max="${today()}" required></label><label>Time<input type="time" id="x-time" name="time_t"></label><label>Type<select id="x-kind" name="kind" required>${opt(KINDS.map(k=>[k,k]),'','Choose the type')}</select></label><label>How serious<select id="x-level" name="level">${opt(['Minor','Serious','Very serious'].map(k=>[k,k]),'Minor')}</select></label></div>
    <label>What happened<textarea id="x-detail" name="detail" rows="3" required placeholder="Write only what was seen or can be proved"></textarea></label>
    <div class="form"><label>Place or machine<input id="x-place" name="place"></label><label>Witness names<input id="x-witness" name="witness"></label></div>
    <label>Employee's explanation<textarea id="x-reply" name="reply" rows="2" placeholder="What the employee said. It can be added later."></textarea></label>
    <label>Action taken<select id="x-action" name="action">${opt(ACTIONS.map(k=>[k,k]),'','None yet')}</select></label>
    <p class="small">A saved incident cannot be changed or deleted. You can add to it later, or cancel it with a reason.</p>`,'incident','Save incident');
  },
  pageAdd(d){dialog('Upload signed page',`<input type="hidden" name="id" value="${d.id}"><p>Take a clear photo of the signed form, or choose a scan or PDF of it.</p><label>Photo or PDF<input id="x-file" name="file" type="file" accept="image/*,application/pdf" required></label>`,'pageAdd','Upload');},
  async pageView(d){
    try{const f=await Store.file(+d.id),url=URL.createObjectURL(new Blob([Uint8Array.from(atob(f.data.replace(/\s/g,'')),c=>c.charCodeAt(0))],{type:f.type}));
      dialog('Signed page',`${f.type==='image/jpeg'?`<img class="page" src="${url}" alt="Signed incident form">`:''}<p><a href="${url}" download="${esc(f.name||'signed-page')}">Download ${f.type==='image/jpeg'?'photo':'PDF'}</a> <button type="button" class="link" data-do="pageHide" data-id="${d.id}">Remove, this is a wrong page</button></p>`);
      $('#dlg').addEventListener('close',()=>setTimeout(()=>URL.revokeObjectURL(url),60000),{once:true});}catch(e){fail(e);}
  },
  pageHide(d){dialog('Remove this page',`<input type="hidden" name="id" value="${d.id}"><p>The page will no longer be shown with this incident.</p>`,'pageHide','Remove page');},
  incNote(d){dialog('Add to this incident',`<input type="hidden" name="id" value="${d.id}"><label>What are you adding<select id="x-nkind" name="kind">${opt(["Employee's explanation",'Action taken','Employee was told and signed','Employee refused to sign','Other note'].map(k=>[k,k]),'')}</select></label><label>Details<textarea id="x-text" name="text" rows="3"></textarea></label>`,'incNote','Save');},
  incCancel(d){dialog('Cancel this entry',`<input type="hidden" name="id" value="${d.id}"><p>Use this only for a wrong entry. It leaves the record and the counts, but stays stored with your reason.</p><label>Reason<input id="x-why" name="reason" required></label>`,'incCancel','Cancel entry');},
  async incXlsx(){try{await xlsx();const s=XLSX.utils.aoa_to_sheet([['Date','Time','Code','Name','Department','Type','How serious','What happened','Place','Witness',"Employee's explanation",'Action taken','Added later','Signed page','Recorded on'],...M.d.incidents.filter(x=>!x.cancelled).map(x=>{const e=M.emp.get(x.emp_id);return [x.day,x.time_t,e.code,e.name,dname(M.deptOn(e,M.today)),x.kind,x.level,x.detail,x.place,x.witness,x.reply,x.action,x.notes.map(q=>q.on+' '+q.kind+(q.text?': '+q.text:'')).join('\n'),x.files.length?'Uploaded':'Pending',x.on];})]);s['!cols']=[11,7,9,24,18,26,12,50,18,22,40,20,40,12,17].map(wch=>({wch}));const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,s,'Discipline');XLSX.writeFile(wb,'discipline-record-'+today()+'.xlsx');}catch(e){fail(e);}},
  day(d){if(dirty())return toast('Save the changed numbers first.',true);V.day=addDays(V.day,+d.n);show();},
  week(d){if(Object.keys(V.edits).length)return toast('Save or discard the roster changes first.',true);V.week=+d.n?addDays(V.week,+d.n):monday(today());show();},
  rcell(d){if(M.fixed(V.week))return toast('The roster of this week is fixed.',true);const cur=V.edits[d.k]||plan(d.k),nx={D:'N',N:'O',O:'D'}[cur];if(nx===plan(d.k))delete V.edits[d.k];else V.edits[d.k]=nx;draw();},
  rfill(d){for(const x of range(V.week,addDays(V.week,6)))for(const e of M.staff(x)){if(M.deptOn(e,x)!==+V.rdept||x<today()||M.fixed(x))continue;const k=e.id+'|'+x;let p=M.plan(e,addDays(x,-7));if(M.hol.has(x)||M.hol.has(addDays(x,-7)))p=M.hol.has(x)?'O':M.plan(e,x);if(d.v==='swap')p={D:'N',N:'D',O:'O'}[p];if(p===M.plan(e,x))delete V.edits[k];else V.edits[k]=p;}draw();toast(Object.keys(V.edits).length?'Check it, then save. Past days are not changed.':"This week's roster is already the same.");},
  weekMake(){
    const start=weekStart(V.week),by=new Map();for(const e of M.staff(start)){const d=M.deptOn(e,start);if(d==null)continue;const r=by.get(d)||by.set(d,{D:0,N:0}).get(d);r[M.usual(e,start)]++;}
    dialog('Make roster, '+weekName(V.week),`<p>Choose for each department whether people keep the shift they have now, or Day and Night change places.</p><label>All departments that have a night shift<select id="k-all"><option value="">Choose for all</option><option value="same">Same shift</option><option value="swap">Swap day and night</option></select></label><table class="pick"><thead><tr><th>Department<th class="r">Day now<th class="r">Night now<th>In this week</tr></thead><tbody>${depts().filter(d=>by.has(d.id)).map(d=>{const r=by.get(d.id);return `<tr><td>${esc(d.name)}<td class="r">${r.D}<td class="r">${r.N}<td>${r.N&&r.D?`<select name="k-${d.id}" class="k" aria-label="${esc(d.name)}">${opt([['same','Same'],['swap','Swap']],'same')}</select>`:'<small>Same shift</small>'}</tr>`;}).join('')}</tbody></table><p class="small">${start>V.week?`Only the days from ${dm(start)} are changed. `:''}Weekly offs and holidays stay off. Shifts already planned for this week are replaced.</p>`,'weekMake','Make roster');
  },
  async whyXlsx(){try{await xlsx();const s=XLSX.utils.aoa_to_sheet([['Date','Days','Code','Name','Department','From position','To position','From shift','To shift','Reason','Details','Saved on','Saved by'],...changeRows().map(c=>{const e=M.emp.get(c.emp_id);return [c.day,c.days||'Onwards',e.code,e.name,dname(e.dept_id),postName(c.from_post),postName(c.to_post),SH[c.from_shift]||'',SH[c.to_shift]||'',c.reason,c.note,c.on,c.role];})]);s['!cols']=[12,9,10,28,18,36,36,10,10,28,34,17,11].map(wch=>({wch}));const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,s,'Changes');XLSX.writeFile(wb,'roster-changes-'+V.month+'.xlsx');}catch(e){fail(e);}},
  weekFix(){dialog('Fix the roster of '+weekName(V.week)+'?','<p>Every shift and machine position of this week is saved as it is now. After that nobody can change it by mistake, until someone presses Open for changes.</p>','weekFix','Fix this week');},
  weekOpen(d){save('week_open',{week:d.week},'The week is open for changes. Fix it again when you are done.');},
  async weekXlsx(){
    try{
      await xlsx();const w=V.week,P=weekPlan(w),order=posts(),rows=[['Starish Autopac, duty roster '+weekName(w)],[M.fixed(w)?'Fixed on '+dm(M.fixed(w).on):'Not fixed yet'],[],['Machine','Position','Shift','Code','Name','Role','Days']];
      for(const p of order){if(V.mach&&mname(p)!==V.mach)continue;for(const s of ['D','N'])for(const r of P){const l=r.work.filter(x=>x.post===p&&x.shift===s&&!x.leave);if(l.length)rows.push([mname(p),p.name,SH[s],r.e.code,r.e.name,r.e.designation,dayList(l)]);}}
      const grid=[['Code','Name','Department','Machine and position',...range(w,addDays(w,6)).map(d=>WD[weekday(d)]+' '+dm(d))]];
      for(const r of P){const at=[...new Set(r.work.map(x=>x.post).filter(Boolean))];if(V.mach&&!at.some(p=>mname(p)===V.mach))continue;grid.push([r.e.code,r.e.name,dname(r.days[0].dept),at.map(seatText).join('; '),...r.days.map(x=>x.off?'Off':x.leave?'Leave':SH[x.shift])]);}
      const wb=XLSX.utils.book_new(),add=(a,n,c)=>{const s=XLSX.utils.aoa_to_sheet(a);s['!cols']=c.map(wch=>({wch}));XLSX.utils.book_append_sheet(wb,s,n);};
      add(rows,'By machine',[30,34,8,10,30,22,32]);add(grid,'By staff',[10,30,20,46,11,11,11,11,11,11,11]);XLSX.writeFile(wb,'duty-roster-'+w+'.xlsx');
    }catch(e){fail(e);}
  },
  offday(d){
    const day=d.day,last=addDays(day,-7),came=e=>M.closed(last)&&M.at(e,last).here,on=e=>M.plan(e,day)!=='O',l=M.staff(day).sort((a,b)=>on(b)-on(a)||came(b)-came(a)||dname(M.deptOn(a,day)).localeCompare(dname(M.deptOn(b,day))));
    dialog('Who works on '+full(day),`<p class="small">Tick everyone who has to come. If they do not come, they are shown as absent. Anyone who comes without being ticked is still counted as present.</p>${l.some(came)?`<p><button type="button" class="line" data-do="offSame">Tick those who came on ${dm(last)}</button></p>`:''}<input type="hidden" name="day" value="${day}">${pickList(l,e=>{const s=on(e)?M.plan(e,day):M.usual(e,day);return `<select name="sh-${e.id}" aria-label="Shift of ${esc(e.name)}">${opt([['D','Day'],['N','Night']],s)}</select>${esc(dname(M.deptOn(e,day)))}${came(e)?', <i data-came>came last time</i>':''}`;})}`,'offday','Save');
    for(const e of l)if(on(e)){const c=$(`#dlg input[value="${e.id}"][name=emp]`);c.checked=c.defaultChecked=true;}
  },
  offSame(){for(const l of document.querySelectorAll('#dlg .list label'))if(l.querySelector('[data-came]'))l.querySelector('input').checked=true;},
  rcancel(){V.edits={};draw();},
  rsave(){const n=new Set(Object.keys(V.edits).map(k=>k.split('|')[0])).size;dialog('Save roster changes',`<p>${n} staff will have a changed shift or day off.</p>${why()}`,'rsave','Save');},
  dept(d){const x=M.dept.get(+d.id);dialog(x?'Edit department':'New department',`<input type="hidden" name="id" value="${x?.id??''}"><label>Name<input id="d-name" name="name" required value="${esc(x?.name)}"></label>${x?`<label class="chk"><input type="checkbox" name="close">Close this department</label>`:''}`,'dept','Save');},
  allot(d){const id=+d.id,l=M.staff(M.today).filter(e=>M.homeOn(e,M.today)!==id).sort((a,b)=>(a.dept_id!=null)-(b.dept_id!=null));dialog('Assign staff to '+dname(id),`<p class="small">This becomes their own department. To lend someone for a few days, use Staff transfer.</p><input type="hidden" name="dept" value="${id}">${pickList(l,e=>esc(dname(M.homeOn(e,M.today))))}`,'allot','Assign');},
  move(d){
    const from=d.from||(d.id?M.deptOn(M.emp.get(+d.id),M.today):'')||'';
    dialog('Send staff to another department',`<div class="form"><label>From department<select id="m-from" name="from">${dopt(from,'All departments')}</select></label><label>To department<select id="m-to" name="to" required>${dopt(d.to||'','Choose')}</select></label><label>From date<input id="m-a" name="a" type="date" value="${M.today}" required></label><label>To date<input id="m-b" name="b" type="date" value="${M.today}"></label></div><label class="chk"><input type="checkbox" id="m-perm" name="perm">Permanent transfer</label><div id="m-list" data-one="${d.id||''}" data-shift="${d.shift||''}"></div><label>Reason<input id="m-why" name="reason" placeholder="For example, extra workload"></label>`,'move','Send');moveList();
  },
  moveEnd(d){const m=M.d.moves.find(x=>x.id===+d.id),e=M.emp.get(m.emp_id);dialog('Bring back '+e.name,`<input type="hidden" name="id" value="${m.id}"><label>Last day in ${esc(dname(m.to_dept))}<input id="e-day" name="day" type="date" value="${addDays(M.today,-1)}" required></label><p class="small">If you keep yesterday's date, they count in their own department from today.</p>`,'moveEnd','Bring back');},
  att(d){
    const e=M.emp.get(+d.id),v=M.at(e,d.day),st='PHALO'.includes(v.st)?v.st:'P',lo=t=>t==null?'':fromMin(t).replace(' ','T');
    dialog(e.name+', '+dm(d.day),`<input type="hidden" name="id" value="${e.id}"><input type="hidden" name="day" value="${d.day}"><div class="form"><label>Status<select id="a-st" name="status">${opt([['P',ST.P],['H',ST.H],['A',ST.A],['L',ST.L],['O',ST.O]],st)}</select></label><label>Shift<select id="a-sh" name="shift">${opt([['D','Day'],['N','Night']],v.shift)}</select></label><label>IN<input id="a-in" name="in" type="datetime-local" value="${lo(v.in)}"></label><label>OUT<input id="a-out" name="out" type="datetime-local" value="${lo(v.out)}"></label><label>Overtime minutes (leave blank to calculate)<input id="a-ot" name="ot" type="number" min="0" max="1440" value="${M.att.get(e.id+'|'+d.day)?.ot_min??''}"></label><label>Note<input id="a-note" name="note" value="${esc(v.note)}"></label></div>${v.manual?`<p><button type="button" class="link" data-do="attDel" data-id="${e.id}" data-day="${d.day}">Remove the hand edit and use PagarBook data</button></p>`:''}`,'att','Save');
  },
  attDel(d){save('att_del',{emp_id:+d.id,day:d.day},'PagarBook data restored.');},
  otdays(d){const r=M.ot(V.month+'-01',monthEnd(V.month),V.odept?+V.odept:null).find(x=>x.e.id===+d.id);dialog('Overtime: '+r.e.name,`<table class="stack"><thead><tr><th>Day<th>IN<th>OUT<th class="r">Overtime<th class="r">Amount<th></tr></thead><tbody>${r.days.map(({v,amount})=>`<tr><td>${dm(v.day)} ${SH[v.shift]}${v.plan==='O'?' <small>worked on day off</small>':''}<td>${clock(v.in)}<td>${clock(v.out)}<td class="r">${hr(v.ot)}<td class="r">${amount==null?'no rate':rs(amount)}<td><button type="button" class="line" data-do="att" data-id="${r.e.id}" data-day="${v.day}">Edit</button></tr>`).join('')}</tbody></table>`);},
  otcsv(){const l=M.ot(V.month+'-01',monthEnd(V.month),V.odept?+V.odept:null),q=x=>{x=String(x);if(/^[=+\-@]/.test(x))x="'"+x;return '"'+x.replace(/"/g,'""')+'"';},rows=[['Code','Name','Department','Date','Shift','IN','OUT','Overtime hours','Rate','Amount']];for(const r of l)for(const {v,amount} of r.days)rows.push([r.e.code,r.e.name,dname(v.dept),v.day,SH[v.shift],clock(v.in),clock(v.out),(v.ot/60).toFixed(2),M.otRate(r.e,v.day)??'',amount==null?'':amount.toFixed(2)]);const u=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(q).join(',')).join('\r\n')],{type:'text/csv'}));Object.assign(document.createElement('a'),{href:u,download:'overtime-'+V.month+'.csv'}).click();setTimeout(()=>URL.revokeObjectURL(u),5000);},
  rate(d){const e=M.emp.get(+d.id),l=(M.rat.get(e.id)||[]).slice().reverse();dialog('Overtime rate: '+e.name,`<input type="hidden" name="emp" value="${e.id}">${pay(l[0],l.length?M.today:M.today.slice(0,8)+'01')}${l.length?`<h3>Rate history</h3>${l.map(r=>`<p class="small">From ${full(r.eff_from)}: ₹${esc(r.amount)} ${{ot:'per hour',day:'per day',month:'per month'}[r.kind]}</p>`).join('')}`:''}`,'rates','Save');},
  rates(){const l=M.staff(M.today).filter(e=>!V.odept||M.deptOn(e,M.today)===+V.odept).sort((a,b)=>(M.otRate(a,M.today)!=null)-(M.otRate(b,M.today)!=null));dialog('Set rate for several staff',`${pay(null,M.today.slice(0,8)+'01')}<label class="chk"><input type="checkbox" id="d-all">Select everyone shown below</label>${pickList(l,e=>{const q=M.otRate(e,M.today);return q==null?'no rate':'₹'+q+' per hour';})}`,'rates','Save');},
  post(d){const p=M.post.get(+d.id),ps=posts();dialog(p?'Edit position':'Add machine or position',`<input type="hidden" name="id" value="${p?.id??''}"><div class="form"><label>Machine or section<input id="n-mach" name="machine" list="n-list" required value="${esc(p?mname(p):V.mach)}"></label><label>Position<input id="n-name" name="name" required value="${esc(p?.name)}" placeholder="For example, Feeding"></label><label>Department<select id="n-dept" name="dept" required>${dopt(p?.dept_id||ps.find(x=>mname(x)===V.mach)?.dept_id||'','Choose')}</select></label><label>People needed by day<input id="n-d" name="d" type="number" min="0" max="999" required value="${p?.need_d??1}"></label><label>People needed by night<input id="n-n" name="n" type="number" min="0" max="999" required value="${p?.need_n??1}"></label></div><datalist id="n-list">${[...new Set(ps.map(mname))].map(n=>`<option value="${esc(n)}">`).join('')}</datalist>${p?'<label class="chk"><input type="checkbox" name="close">Remove this position from the roster</label>':''}`,'post','Save');},
  seat(d){
    if(d.day)V.day=d.day;
    const p=M.post.get(+d.id),here=e=>M.seat(e,V.day)?.id===p.id,own=e=>M.deptOn(e,V.day)===p.dept_id;
    const l=M.staff(V.day).sort((a,b)=>here(b)-here(a)||own(b)-own(a)||!!M.seat(a,V.day)-!!M.seat(b,V.day));
    dialog(seatText(p),`<p class="small">Needed: ${p.need_d} by day, ${p.need_n} by night. <button type="button" class="link" data-do="post" data-id="${p.id}">Edit position</button></p><input type="hidden" name="post" value="${p.id}">${pickList(l,e=>{const s=M.seat(e,V.day);const sh=M.at(e,V.day).shift;return (V.day<M.today||M.closed(V.day)?SH[sh]+', ':`<span>${SH[sh]}, </span><select name="sh-${e.id}" data-was="${sh}" aria-label="Shift of ${esc(e.name)}">${opt([['D','Day'],['N','Night']],sh)}</select>`)+esc(s?s.id===p.id?'works here':'now at '+seatText(s):own(e)?'not placed':dname(M.deptOn(e,V.day)));})}<label>For how long<select id="s-for" name="for">${opt([['on','From '+dm(V.day)+' onwards'],['one','Only on '+dm(V.day)]],'on')}</select></label><p class="small">This applies to the position and to a changed shift.</p>${why()}`,'seat','Save');
    for(const e of l)if(here(e)){const c=$(`#dlg input[value="${e.id}"][name=emp]`);c.checked=c.defaultChecked=true;}
  },
  emp(d){const e=M.emp.get(+d.id);dialog(e?'Edit staff':'New staff',`<div class="form"><label>Code (PagarBook Staff ID)<input id="w-code" name="code" required value="${esc(e?.code)}"${e?' readonly':''}></label><label>Name<input id="w-name" name="name" required value="${esc(e?.name)}"></label>${e?.dept_id!=null?`<label>Department<input readonly value="${esc(dname(M.deptOn(e,M.today)))}, change it with a transfer"></label>`:`<label>Department<select id="w-dept" name="dept_id">${dopt('','Later')}</select></label>`}<label>Role<input id="w-des" name="designation" value="${esc(e?.designation)}"></label><label>Mobile<input id="w-ph" name="phone" type="tel" value="${esc(e?.phone)}"></label><label>Usual shift<select id="w-sh" name="shift">${opt([['D','Day'],['N','Night']],e?.shift||'D')}</select></label><label>Weekly off<select id="w-off" name="weekly_off">${opt(WD.map((x,i)=>[i,x]),e?e.weekly_off??'':0,'None')}</select></label><label>Joining date<input id="w-join" name="joined" type="date" value="${e?.joined||''}"></label>${e?`<label>Leaving date<input id="w-left" name="left_on" type="date" value="${e.left_on||''}"></label>`:''}</div>${e&&M.ownId(e,M.today)?(x=>`<p class="small">Shift in PagarBook: ${esc(x.name)}, ${x.start_t} to ${x.end_t}</p>`)(M.shiftName.get(M.ownId(e,M.today))):''}`,'emp','Save');},
  holDel(d){save('holiday_del',{day:d.day},'Holiday removed.');},
  import(){imp=null;dialog('Upload PagarBook report',`<p>Choose the Daily Attendance Report downloaded from PagarBook (Excel or CSV). The portal finds the code, name, date and IN/OUT times itself, and you can correct them. You can also upload just a staff list.</p><p class="small">Every morning upload two reports: <b>yesterday's</b> (to bring in OUT times and overtime) and <b>today's</b>. On Monday also upload <b>Sunday's</b>, so that everyone who came on Sunday is counted. Uploading the same file again does not count anything twice.</p><label>File<input id="i-file" type="file" accept=".xlsx,.xls,.csv,.txt"></label><div id="i-out"></div>`,'import','Upload to portal');$('#dlg button').disabled=true;}
};
const dirty=()=>V.page==='needed'&&[...document.querySelectorAll('.num')].some(i=>i.value!==i.defaultValue);
const plan=k=>M.plan(M.emp.get(+k.split('|')[0]),k.split('|')[1]);
function moveList(){
  const box=$('#m-list'),f=$('#m-from').value,to=$('#m-to').value,one=+box.dataset.one,sh=box.dataset.shift,rank={P:0,H:0,W:1};
  const l=M.staff(M.today).map(e=>M.at(e,M.today)).filter(v=>(!f||v.dept===+f)&&String(v.dept)!==to&&(!sh||v.shift===sh)).sort((a,b)=>(rank[a.st]??2)-(rank[b.st]??2));
  box.innerHTML=pickList(l.map(v=>v.e),e=>{const v=M.at(e,M.today);return SH[v.shift]+', '+ST[v.st];});if(one){const c=box.querySelector(`input[value="${one}"]`);if(c)c.checked=true;}
}
let lib;const xlsx=()=>lib||(lib=new Promise((ok,no)=>{const s=Object.assign(document.createElement('script'),{src:'xlsx.full.min.js',onload:ok,onerror:()=>{lib=null;no(Error('The Excel reader did not load. Try again.'));}});document.head.append(s);}));
async function readImport(file){
  try{
    await xlsx();const wb=XLSX.read(new Uint8Array(await file.arrayBuffer()),{type:'array',raw:/\.(csv|txt)$/i.test(file.name)});
    const found=wb.SheetNames.map(n=>{const rows=XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,raw:true,defval:''});return {rows,h:HR.mapHead(rows)};}).filter(x=>x.h.row>=0).sort((a,b)=>b.h.n-a.h.n),best=found[0];
    if(!best)throw Error('No code or name column was found in this file. Please check that it is the PagarBook Daily Attendance Report.');
    imp={rows:best.rows,head:best.h.row,map:best.h.map,day:HR.titleDay(best.rows,best.h.row,file.name),more:found.slice(1).filter(x=>x.h.map.code!=null&&(x.h.map.many||x.h.map.punches!=null||x.h.map.dt!=null))};importView();
  }catch(e){imp=null;$('#dlg button').disabled=true;$('#i-out').innerHTML=`<div class="note">${esc(e.message)}</div>`;}
}
function importView(){
  const R=imp.res=HR.mergeFiles([HR.readFile(imp.rows,imp.head,imp.map,imp.day),...imp.more.map(x=>HR.readFile(x.rows,x.h.row,x.h.map,imp.day))]),cols=(imp.rows[imp.head]||[]).map((c,i)=>[i,String(c).trim()||'Column '+(i+1)]);
  const fresh=R.staff.filter(s=>!M.d.emps.some(e=>e.code===s.code)),F=[['code','Code'],['name','Name'],['dept','Department'],['dt','Date and time together'],['date','Date'],['time','Time'],['in','IN'],['out','OUT'],['punches','All punches in one column'],['dir','IN or OUT marker'],['status','Status']];
  imp.fresh=fresh;imp.left=R.gone.filter(g=>M.d.emps.some(e=>e.code===g.code&&e.active));
  const ok=R.staff.length>0&&!R.twice.length;$('#dlg button').disabled=!ok;
  $('#i-out').innerHTML=`<div class="note"><b>${R.staff.length} staff, ${R.punches.length} punch${R.marks.length?`, ${R.marks.length} on leave, off or without times`:''}</b>${R.days.length?`<br>${R.days.length>1?full(R.days[0])+' to ':''}${full(R.days.at(-1))}`:'<br>No attendance found here, only a staff list.'}${fresh.length?`<br>${fresh.length} new staff will be added: ${fresh.slice(0,5).map(s=>esc(s.name)).join(', ')}${fresh.length>5?'…':''}`:''}${R.gone.length?`<br>${R.gone.length} deactivated staff skipped${imp.left.length?`; ${imp.left.length} of them will be marked as left in the portal`:''}.`:''}${R.twice.length?`<br><span class="bad">Two people share the same code. Correct it in PagarBook first: ${R.twice.slice(0,4).map(t=>esc(t[0]+' ('+t[1].join(', ')+')')).join('; ')}</span>`:''}${R.bad?`<br>${R.bad} lines could not be read and will be skipped.`:''}</div>
  ${R.punches.length?`<p class="small">First punches: ${R.punches.slice(0,4).map(p=>esc(p[0])+' '+dm(p[1].slice(0,10))+' '+p[1].slice(11)).join(', ')}</p>`:''}
  ${!HR.dated(imp.map)&&(imp.map.in!=null||imp.map.status!=null||imp.map.punches!=null)?`<label>Which date is this report for<input id="i-day" type="date" value="${imp.day}"></label>`:''}
  <details${R.punches.length||!R.days.length?'':' open'}><summary>Columns not right? Change them here</summary><div class="form">${F.map(([k,n])=>`<label>${n}<select id="i-${k}" data-map="${k}">${opt(cols,imp.map[k]??'','Not in file')}</select></label>`).join('')}</div></details>`;
}

// ---- forms ----
const FORM={
  async login(f){const b=$('main button');b.disabled=true;try{await Store.login(f.get('pin'));show();}catch(e){toast(e.message,true);b.disabled=false;}},
  dept(f){const id=+f.get('id')||null;if(id&&f.get('close')){const n=M.staff(M.today).filter(e=>M.deptOn(e,M.today)===id||M.homeOn(e,M.today)===id).length;if(n)return toast(`First assign the ${n} staff of this department elsewhere.`,true);V.dept='';}
    save('dept',{id,name:f.get('name').trim(),active:!f.get('close')},'Department saved.');},
  allot(f){const to=+f.get('dept'),ids=f.getAll('emp').map(Number);if(!ids.length)return toast('Choose staff first.',true);
    const es=ids.map(i=>M.emp.get(i)),a=es.filter(e=>e.dept_id==null),b=es.filter(e=>e.dept_id!=null);
    (async()=>{if(a.length&&!await save('emps',a.map(e=>({code:e.code,name:e.name,dept_id:to}))))return;if(b.length&&!await save('moves',b.map(e=>({emp_id:e.id,to_dept:to,day_from:today(),day_to:null,reason:'Assigned'}))))return;toast(ids.length+' staff assigned.');})();},
  move(f){const ids=f.getAll('emp').map(Number),a=f.get('a'),b=f.get('perm')?null:f.get('b');if(!ids.length)return toast('Choose staff first.',true);if(!f.get('perm')&&!b)return toast('Enter the end date, or choose Permanent.',true);if(b&&b<a)return toast('The end date must be on or after the start date.',true);
    save('moves',ids.map(emp_id=>({emp_id,to_dept:+f.get('to'),day_from:a,day_to:b,reason:f.get('reason')})),ids.length+' staff sent.');},
  moveEnd(f){const m=M.d.moves.find(x=>x.id===+f.get('id'));if(f.get('day')>m.day_to)return toast('This date is after the planned end, '+dm(m.day_to)+'.',true);save('move_end',{id:m.id,day_to:f.get('day')},'Staff is back in their own department.');},
  att(f){const g=k=>f.get(k)?f.get(k).replace('T',' ').slice(0,16):null,here='PH'.includes(f.get('status')),i=here?g('in'):null,o=here?g('out'):null;if(i&&o&&(o<=i||toMin(o)-toMin(i)>DAY))return toast('OUT must be after IN and within 24 hours.',true);
    save('att',[{emp_id:+f.get('id'),day:f.get('day'),status:f.get('status'),shift:f.get('shift'),in_at:i,out_at:o,ot_min:here?(f.get('ot')===''?null:+f.get('ot')):0,note:f.get('note')}],'Attendance saved.');},
  rates(f){const ids=f.getAll('emp').map(Number);if(!ids.length)return toast('Choose staff first.',true);save('rates',ids.map(emp_id=>({emp_id,eff_from:f.get('eff_from'),kind:f.get('kind'),amount:+f.get('amount')})),'Rate saved for '+ids.length+' staff.');},
  needed(f){const p=depts().map(d=>({dept_id:d.id,day:V.day,need_d:+f.get('D-'+d.id),need_n:+f.get('N-'+d.id)})).filter(x=>x.need_d!==M.need(x.dept_id,'D',V.day)||x.need_n!==M.need(x.dept_id,'N',V.day));if(!p.length)return toast('Nothing has changed.');save('needs',p,p.length+(p.length>1?' departments':' department')+' saved from '+dm(V.day)+'.');},
  post(f){
    const id=+f.get('id')||null,machine=f.get('machine').trim(),l=posts().filter(p=>p.id!==id),same=l.filter(p=>mname(p).toLowerCase()===machine.toLowerCase()),old=M.post.get(id);
    const sort=old&&mname(old).toLowerCase()===machine.toLowerCase()?old.sort:same.length?same.at(-1).sort:(l.at(-1)?.sort||0)+10;
    save('post',{id,machine:same.length?mname(same[0]):machine,sort,name:f.get('name').trim(),dept_id:+f.get('dept'),need_d:+f.get('d'),need_n:+f.get('n'),active:!f.get('close')},'Position saved.');},
  offday(f){
    const day=f.get('day'),on=new Set(f.getAll('emp').map(Number)),rows=[];
    for(const e of M.staff(day)){const s=on.has(e.id)?f.get('sh-'+e.id):'O';if(s!==M.plan(e,day))rows.push({emp_id:e.id,shift:s});}
    if(!rows.length)return toast('Nothing has changed.');save('offday',{day,rows},on.size+' staff on duty on '+dm(day)+'.');},
  async pageAdd(f){
    const file=f.get('file'),b=$('#dlg .acts button');if(!file?.size)return toast('Choose the photo or PDF.',true);
    b.disabled=true;b.textContent='Uploading…';
    try{const p=await readPage(file);if(await save('incident_file',{id:+f.get('id'),...p},'Signed page uploaded.'))return;}catch(e){toast(e.message,true);}
    b.disabled=false;b.textContent='Upload';},
  pageHide(f){save('incident_file_hide',{id:+f.get('id')},'Page removed.');},
  async incident(f){
    if(!f.get('emp'))return toast('Choose the employee first.',true);if(!f.get('detail').trim())return toast('Write what happened.',true);
    const emp=+f.get('emp'),p={emp_id:emp};for(const k of ['day','time_t','place','kind','level','detail','witness','reply','action'])p[k]=f.get(k).trim();
    const r=await save('incident',p,'Incident saved. Print the form and take the signature.');if(r){V.iemp=String(emp);V.inc=String(r.id);draw();scrollTo(0,0);}},
  incNote(f){const kind=f.get('kind'),text=f.get('text').trim();if(!text&&!/sign/.test(kind))return toast('Write the details.',true);save('incident_note',{id:+f.get('id'),kind,text},'Added to the incident.');},
  async incCancel(f){if(!f.get('reason').trim())return toast('Write the reason.',true);if(await save('incident_cancel',{id:+f.get('id'),reason:f.get('reason').trim()},'Entry cancelled.')){V.inc='';draw();}},
  weekMake(f){
    const w=V.week,start=weekStart(w),rows=[];
    for(const e of M.staff(start))for(const d of range(start,addDays(w,6))){
      if(!M.employed(e,d)||M.ses.has(e.id+'|'+d)||M.closed(d)&&M.ros.has(e.id+'|'+d))continue; // already worked, or already chosen for Sunday duty
      const now=M.usual(e,start),swap=f.get('k-'+M.deptOn(e,start))==='swap';
      rows.push({emp_id:e.id,day:d,shift:M.hol.has(d)||e.weekly_off===weekday(d)?'O':swap?{D:'N',N:'D'}[now]:now});
    }
    save('roster',rows,'Roster made. Check it, then fix the week.');},
  async rsave(f){
    const y=whyOk(f);if(!y)return;const rows=Object.entries(V.edits).map(([k,shift])=>({emp_id:+k.split('|')[0],day:k.split('|')[1],shift})),log=new Map();
    for(const r of rows.sort((a,b)=>a.day<b.day?-1:1)){const e=M.emp.get(r.emp_id),was=M.plan(e,r.day),k=r.emp_id+was+r.shift,s=M.seat(e,r.day)?.id??null;if(log.has(k))log.get(k).days++;else log.set(k,{emp_id:r.emp_id,day:r.day,days:1,from_post:s,to_post:s,from_shift:was,to_shift:r.shift,...y});}
    const old=V.edits;V.edits={};if(!await save('change',{rows,seats:[],log:[...log.values()]},'Roster saved.')){V.edits=old;if(win)draw();}},
  weekFix(){
    const w=V.week,start=weekStart(w),rows=[],seats=[];
    for(const e of M.staff(addDays(w,6))){
      for(const d of range(start,addDays(w,6)))if(M.employed(e,d)&&!M.ses.has(e.id+'|'+d))rows.push({emp_id:e.id,day:d,shift:M.plan(e,d)});
      const s=M.seatRow(e,start);if(s)seats.push({emp_id:e.id,day:start,post_id:s.post_id});
    }
    save('week_fix',{week:w,rows,seats},'The roster of this week is fixed.');},
  async seat(f){
    const post=+f.get('post'),on=new Set(f.getAll('emp').map(Number)),day=V.day,next=addDays(day,1),one=f.get('for')==='one',seats=[],shifts=[],late=[],log=[];
    for(const e of M.staff(day)){
      const was=M.seat(e,day)?.id===post,v=M.at(e,day),sh=f.get('sh-'+e.id);
      if(was!==on.has(e.id)){
        seats.push({emp_id:e.id,day,post_id:was?null:post});
        // For one day only: the next day goes back to what it was, unless that day already has its own entry.
        if(one&&!M.fixed(next)&&M.seatRow(e,next)?.day!==next)seats.push({emp_id:e.id,day:next,post_id:M.seatRow(e,day)?.post_id??null});
      }
      const turn=on.has(e.id)&&sh&&sh!==v.shift;
      if(was!==on.has(e.id)||turn)log.push({emp_id:e.id,day,days:one?1:0,from_post:M.seat(e,day)?.id??null,to_post:on.has(e.id)?post:null,from_shift:v.shift,to_shift:turn?sh:v.shift});
      if(!turn)continue;
      const put=(d,shift)=>M.fixed(d)||shifts.push({emp_id:e.id,day:d,shift}),began=M.ses.has(e.id+'|'+day);
      if(began&&one)return toast(e.name+' has already worked on '+dm(day)+'. Change the shift from another date.',true);
      if(began)late.push(e.name);
      if(one){put(day,sh);const back=range(next,addDays(day,7)).find(d=>M.plan(e,d)!=='O');if(back&&!M.ros.has(e.id+'|'+back))put(back,M.plan(e,back));continue;}
      // Seven days are written. After that the latest shift carries on by itself, as everywhere in the portal.
      const from=began?next:day,till=addDays(from,6);
      for(const d of range(from,till))if(M.plan(e,d)!=='O'||d===day)put(d,sh);
      for(const k of M.ros.keys()){const [id,d]=k.split('|');if(+id===e.id&&d>till&&M.ros.get(k)!=='O')put(d,sh);}
    }
    if(!seats.length&&!shifts.length)return toast('Nothing has changed.');
    const y=whyOk(f);if(!y)return;
    if(!await save('change',{rows:shifts,seats,log:log.map(x=>({...x,...y}))}))return;
    toast(late.length?`Saved. ${late.join(', ')} already worked on ${dm(day)}, so the new shift starts on ${dm(next)}.`:'Duty roster saved.');},
  emp(f){const code=f.get('code').trim().toUpperCase(),old=M.d.emps.find(e=>e.code===code);if(old&&!$('#w-code').readOnly)return toast('This code already belongs to '+old.name+'.',true);const left=f.get('left_on')||null;
    save('emps',[{code,name:f.get('name').trim(),dept_id:+f.get('dept_id')||null,designation:f.get('designation'),phone:f.get('phone'),shift:f.get('shift'),weekly_off:f.get('weekly_off')===''?null:+f.get('weekly_off'),joined:f.get('joined')||null,left_on:left,active:!left||left>today()}],'Staff saved.');},
  settings(f){const p={};for(const [k,v] of f){p[k]=['duty_day','duty_night','half_min'].includes(k)?Math.round(v*60):/start|end/.test(k)?v:+v;}p.off_ot=f.get('off_ot')?1:0;save('settings',p,'Setup saved. All figures now use the new rules.');},
  holiday(f){save('holiday',{day:f.get('day'),name:f.get('name')},'Holiday added.');},
  async pin(f){if(f.get('role')===M.d.role){try{await Store.save('pin',{role:M.d.role,pin:f.get('pin')});DO.logout();toast('PIN changed. Log in with the new PIN.');}catch(e){fail(e);}return;}if(await save('pin',{role:f.get('role'),pin:f.get('pin')}))toast('PIN changed.');},
  async import(){
    if(!imp||busy)return;busy=true;const R=imp.res,b=$('#dlg button');b.disabled=true;b.textContent='Uploading…';
    try{const cls=new Map(R.shifts.map(s=>[s.code,HR.shiftClass(s.start)]));if(imp.fresh.length)await Store.save('emps',imp.fresh.map(s=>({...s,shift:cls.get(s.code)||'D',active:true})));
      if(imp.left.length)await Store.save('emps',imp.left.map(g=>({...g,active:false,left_on:R.days.at(-1)||today()})));if(R.shifts.length)await Store.save('days',R.shifts);let n=0;if(R.punches.length)n=(await Store.save('punches',R.punches)).added;if(R.days.length)await Store.save('marks',{codes:R.staff.map(s=>s.code),days:R.days,rows:R.marks});
      if(R.days.length)V.day=R.days.at(-1);win=null;await ensure(...need());$('#dlg').close();draw();toast(R.punches.length?`${n} new punches added.${n<R.punches.length?' The rest were already there.':''}`:'Staff list added.');}
    catch(e){b.disabled=false;b.textContent='Upload to portal';fail(e);}finally{busy=false;}
  }
};

// ---- install as an app ----
let ask=null;
// Inside the Starish Apps menu, or when already opened as an app, there is nothing to install.
const canInstall=()=>!Store.demo&&window.top===window&&!matchMedia('(display-mode: standalone)').matches&&!navigator.standalone;
const installBtn=()=>{$('#install').hidden=!canInstall();};
addEventListener('beforeinstallprompt',e=>{e.preventDefault();ask=e;});
addEventListener('appinstalled',()=>{ask=null;$('#install').hidden=true;toast('HR Portal is installed.');});
DO.install=async()=>{
  if(ask){const a=ask;ask=null;a.prompt();await a.userChoice;return;}
  dialog('Install HR Portal','<p><b>Computer (Chrome):</b> open the menu ⋮ at the top right, then Cast, save and share, then Install page as app.</p><p><b>Computer (Edge):</b> open the menu …, then More tools, then Apps, then Install this site as an app.</p><p><b>Android (Chrome):</b> open the menu ⋮, then Add to Home screen, then Install.</p><p><b>iPhone (Safari):</b> tap Share, then Add to Home Screen.</p>');
};

// ---- events ----
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-do],[data-set],[data-go],[data-dept]');if(!b)return;const d=b.dataset;
  if(d.do)DO[d.do](d);
  else if(d.set){if(d.set==='rview'&&Object.keys(V.edits).length)return toast('Save or discard the roster changes first.',true);V[d.set]=d.v;show();}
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
    if(k==='day'&&dirty()){t.value=V.day;return toast('Save the changed numbers first.',true);}
    if(k==='rdept'&&Object.keys(V.edits).length){t.value=V.rdept;return toast('Save or discard the roster changes first.',true);}
    const v=t.type==='checkbox'?t.checked:t.value;if(v===''&&/date|month/.test(t.type)){t.value=V[k];return;}
    const old=V[k];V[k]=v;if(V.from>V.to||HR.dayNo(V.to)-HR.dayNo(V.from)>180){V[k]=old;t.value=old;return toast('Choose valid dates, up to 180 days apart.',true);}show();
  }
  if(t.id==='m-from'||t.id==='m-to'){const b=$('#m-list');b.dataset.shift='';moveList();}
  if(t.id==='m-perm')$('#m-b').disabled=t.checked;
  if(t.id==='k-all'&&t.value)for(const s of document.querySelectorAll('#dlg .k'))s.value=t.value;
  if(t.id==='d-all')for(const l of document.querySelectorAll('#dlg .list label'))if(!l.hidden)l.querySelector('input').checked=t.checked;
  if(t.id==='i-file'&&t.files[0])readImport(t.files[0]);
  if(t.id==='i-day'&&imp){imp.day=t.value;importView();}
  if(t.dataset.map&&imp){imp.map[t.dataset.map]=t.value===''?null:+t.value;importView();$('#i-out details').open=true;}
});
function route(){const h=location.hash.slice(1);const p=[...PAGES,...ADMIN_PAGES].some(x=>x[0]===h)?h:'aaj';if(p!==V.page){V.iemp=V.inc='';if(p!=='departments'&&V.page==='departments')V.dept='';if(p==='departments'&&V.dept==='none')V.dept='';scrollTo(0,0);}V.page=p;show();}
addEventListener('hashchange',route);
addEventListener('beforeunload',e=>{if(Object.keys(V.edits).length||dirty())e.preventDefault();});
// Keep the open day board fresh without disturbing someone who is typing.
setInterval(async()=>{if(document.hidden||busy||!Store.signedIn||!win||$('#dlg').open||V.page!=='aaj')return;try{const w=win;win=null;await ensure(...need()).catch(e=>{win=w;throw e;});draw();}catch(e){if(e.login)fail(e);}},300000);
route();
}
