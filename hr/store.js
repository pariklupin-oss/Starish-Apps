// Where data comes from: Store.login(pin), Store.load(from,to), Store.save(op,payload).
(function(){
const C=window.HR_CONFIG;
function live(){
  let token='';try{token=sessionStorage.getItem('hr_token')||'';}catch(e){}
  async function rpc(name,body){
    let r;try{r=await fetch(C.url+'/rest/v1/rpc/'+name,{method:'POST',headers:{'content-type':'application/json',apikey:C.key},body:JSON.stringify(body)});}
    catch(e){throw Error('Could not reach the server. Check the internet and try again.');}
    const j=await r.json().catch(()=>null);
    if(!r.ok)throw Error('Could not save or load: '+((j&&j.message)||r.status));
    if(j&&j.error){if(j.error==='login'){token='';const e=Error('Your login has ended. Enter the PIN again.');e.login=true;throw e;}throw Error(j.error);}
    return j;
  }
  return {demo:false,get signedIn(){return !!token;},
    async login(pin){const j=await rpc('hr_login',{p_pin:pin});token=j.token;try{sessionStorage.setItem('hr_token',token);}catch(e){}},
    logout(){token='';try{sessionStorage.removeItem('hr_token');}catch(e){}},
    file:id=>rpc('hr_file',{p_token:token,p_id:id}),
    load:(a,b)=>rpc('hr_load',{p_token:token,p_from:a,p_to:b}),
    async save(op,p){
      if(!Array.isArray(p)||p.length<=2000)return rpc('hr_save',{p_token:token,p_op:op,p});
      let added=0;for(let i=0;i<p.length;i+=2000)added+=(await rpc('hr_save',{p_token:token,p_op:op,p:p.slice(i,i+2000)})).added||0;return {ok:true,added};
    }};
}
function demo(){
  const S=sample(),today=()=>HR.fromMin(HR.plantNow()).slice(0,10);let id=9000;const files=new Map();
  const byCode=c=>S.emps.find(e=>e.code===String(c).trim().toUpperCase());
  const put=(rows,same,row)=>{const i=rows.findIndex(same);if(i<0)rows.push(row);else rows[i]=row;};
  const dept=n=>{n=String(n||'').trim();if(!n)return null;let d=S.depts.find(x=>x.name.toLowerCase()===n.toLowerCase());if(!d)S.depts.push(d={id:++id,name:n,active:true});return d.id;};
  const ops={
    dept(p){if(p.id==null){S.depts.find(x=>x.id===dept(p.name)).active=true;}else Object.assign(S.depts.find(x=>x.id===p.id),p);},
    emps(p){for(const x of p){let e=byCode(x.code);const {dept:dn,...r}=x;if(!e)S.emps.push(e={id:++id,code:x.code.trim().toUpperCase(),dept_id:null,designation:'',phone:'',shift:'D',weekly_off:0,joined:null,left_on:null,active:true});
      const old=e.dept_id;for(const k in r)if(k!=='code'&&r[k]!==''&&r[k]!==undefined)e[k]=r[k];e.dept_id=r.dept_id??old??dept(dn);}},
    post(p){if(p.id==null)S.posts.push({id:++id,active:true,...p});else Object.assign(S.posts.find(x=>x.id===p.id),p);},
    needs(p){for(const x of p)put(S.needs,a=>a.dept_id===x.dept_id&&a.day===x.day,x);},
    seats(p){for(const x of p)put(S.seats,a=>a.emp_id===x.emp_id&&a.day===x.day,x);},
    change(p){ops.roster(p.rows);ops.seats(p.seats);for(const x of p.log)S.changes.push({id:++id,role:'admin',on:HR.fromMin(HR.plantNow()),...x});},
    offday(p){ops.roster(p.rows.map(x=>({...x,day:p.day})));},
    incident(p){const n=++id;S.incidents.unshift({id:n,files:[],on:HR.fromMin(HR.plantNow()),notes:[],cancelled:'',cancelled_on:null,...p});S.incidents.sort((a,b)=>a.day<b.day?1:a.day>b.day?-1:b.id-a.id);return {id:n};},
    incident_file(p){const n=++id;files.set(n,p);S.incidents.find(x=>x.id===p.id).files.push({id:n,name:p.name,type:p.type,on:HR.fromMin(HR.plantNow())});},
    incident_file_hide(p){for(const x of S.incidents)x.files=x.files.filter(f=>f.id!==p.id);},
    incident_note(p){S.incidents.find(x=>x.id===p.id).notes.push({on:HR.fromMin(HR.plantNow()),kind:p.kind,text:p.text});},
    incident_cancel(p){Object.assign(S.incidents.find(x=>x.id===p.id),{cancelled:p.reason,cancelled_on:HR.fromMin(HR.plantNow())});},
    week_fix(p){ops.roster(p.rows);ops.seats(p.seats);S.weeks.push({week:p.week,on:today(),by:'admin'});},week_open(p){S.weeks=S.weeks.filter(w=>w.week!==p.week);},
    punches(p){const seen=new Set(S.punches.map(r=>r[0]+r[1]));let added=0;for(const [c,t,d] of p){const e=byCode(c);if(e&&!seen.has(e.id+t)){seen.add(e.id+t);S.punches.push([e.id,t,d]);added++;}}return {added};},
    marks(p){S.att=S.att.filter(a=>!(a.src==='file'&&p.days.includes(a.day)&&p.codes.includes(S.emps.find(e=>e.id===a.emp_id).code)));for(const [c,day,status] of p.rows){const e=byCode(c);if(e&&!S.att.some(a=>a.emp_id===e.id&&a.day===day))S.att.push({emp_id:e.id,day,status,shift:null,in_at:null,out_at:null,ot_min:null,note:'',src:'file'});}},
    days(p){for(const x of p){const e=byCode(x.code);if(!e)continue;let s=S.shifts.find(y=>y.name===x.name&&y.start_t===x.start&&y.end_t===x.end);if(!s)S.shifts.push(s={id:++id,name:x.name,start_t:x.start,end_t:x.end});put(S.days,r=>r[0]===e.id&&r[1]===x.day,[e.id,x.day,s.id]);}},
    att(p){for(const x of p)put(S.att,a=>a.emp_id===x.emp_id&&a.day===x.day,x);},
    att_del(p){S.att=S.att.filter(a=>!(a.emp_id===p.emp_id&&a.day===p.day));},
    roster(p){for(const x of p)put(S.roster,a=>a.emp_id===x.emp_id&&a.day===x.day,x);},
    moves(p){for(const x of p)S.moves.push({id:++id,cancelled:false,...x});},
    move_end(p){const m=S.moves.find(x=>x.id===p.id);if(p.day_to<m.day_from)m.cancelled=true;else m.day_to=p.day_to;},
    rates(p){for(const x of p)put(S.rates,a=>a.emp_id===x.emp_id&&a.eff_from===x.eff_from,{id:++id,...x});},
    settings(p){Object.assign(S.settings,p);},
    holiday(p){put(S.holidays,h=>h.day===p.day,p);},holiday_del(p){S.holidays=S.holidays.filter(h=>h.day!==p.day);},pin(){}
  };
  return {demo:true,signedIn:true,async file(n){return files.get(n);},async login(){},logout(){},
    async load(a,b){const inn=d=>d>=a&&d<=b;return JSON.parse(JSON.stringify({...S,role:'admin',punches:S.punches.filter(r=>inn(r[1].slice(0,10))),att:S.att.filter(r=>inn(r.day)),days:S.days.filter(r=>inn(r[1])),roster:S.roster.filter(r=>inn(r.day)),moves:S.moves.filter(m=>!m.cancelled)}));},
    async save(op,p){return {ok:true,...(ops[op](JSON.parse(JSON.stringify(p)))||{})};}};
}
// Made-up staff, so the portal can be tried before real data is loaded.
function sample(){
  let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647,pick=a=>a[Math.floor(rnd()*a.length)];
  const now=window.HR.plantNow(),today=HR.fromMin(now).slice(0,10);
  const S={depts:[],emps:[],posts:[],punches:[],att:[],roster:[],moves:[],rates:[],holidays:[],settings:{},shifts:[],days:[],needs:[],seats:[],weeks:[],changes:[],incidents:[]};
  const plan=[['Corrugation',26,[['Corrugation line',8,8],['Reel loading',2,2]],.1],['Printing',19,[['Printer 1',5,5],['Printer 2',4,4]],.35],['Punching',10,[['Flat punching',4,2],['Manual punching',2,0]],.1],
    ['Stitching & Pasting',21,[['Auto stitching',3,3],['Folder gluer',3,2],['Manual pasting',2,0]],.08],['Dispatch',8,[['Loading',5,4]],.4],['Quality',6,[['Line checking',2,2]],.1],['Maintenance',6,[['Breakdown team',2,2]],.15],['Store',5,[['RM store',2,1]],.05]];
  const A=['Ramesh','Suresh','Mahesh','Dinesh','Rajesh','Mukul','Anil','Sunil','Vijay','Ajay','Sanjay','Rakesh','Deepak','Pankaj','Manoj','Santosh','Ravi','Kiran','Asha','Sunita','Rekha','Geeta','Arjun','Naresh','Kailash'],B=['Kumar','Sharma','Yadav','Patel','Verma','Singh','Meena','Joshi','Saini','Gupta','Das','Nayak'];
  let n=100;
  plan.forEach(([name,count,posts,otp],i)=>{
    S.depts.push({id:i+1,name,active:true});const seats=[];posts.forEach((p,k)=>{const base={dept_id:i+1,machine:p[0],active:true},a={...base,id:i*10+k*2+1,sort:i*10+k*2+1,name:'Operator',need_d:Math.min(1,p[1]),need_n:Math.min(1,p[2])},b={...base,id:a.id+1,sort:a.id+1,name:'Helpers',need_d:p[1]-a.need_d,need_n:p[2]-a.need_n};S.posts.push(a,b);for(const x of [a,b])for(const s of ['D','N'])for(let c=s==='D'?x.need_d:x.need_n;c>0;c--)seats.push([s,x.id]);});
    const nd=posts.reduce((a,p)=>a+p[1],0),nn=posts.reduce((a,p)=>a+p[2],0);
    for(let k=0;k<count;k++){
      n++;const shift=k<Math.round(count*nd/(nd+nn))?'D':'N',e={id:n,code:'E'+n,name:A[(n*7)%25]+' '+B[(n*5)%12],dept_id:i+1,designation:k<2?'Supervisor':k%3?'Helper':'Operator',phone:'',shift,weekly_off:0,joined:null,left_on:null,active:true};
      S.emps.push(e);const at=seats.findIndex(x=>x[0]===shift);if(at>=0)S.seats.push({emp_id:n,day:HR.addDays(today,-60),post_id:seats.splice(at,1)[0][1]});if(n%17)S.rates.push({id:n,emp_id:n,eff_from:HR.addDays(today,-90),kind:k%4?'month':'ot',amount:k%4?pick([13000,14500,16000,18000]):pick([90,110,120])});
      for(let d=-48;d<=0;d++){
        const day=HR.addDays(today,d);if(HR.weekday(day)===0&&rnd()>.06)continue;if(rnd()<.085)continue;
        const base=HR.dayNo(day)*1440,late=Math.round(rnd()*rnd()*30)-12,over=rnd()<otp?60+Math.round(rnd()*4)*30:Math.round(rnd()*14);
        const a=base+(shift==='D'?470:1070)+late,b=base+(shift==='D'?1110:1710)+over+3;
        if(a<=now)S.punches.push([n,HR.fromMin(a),'']);if(b<=now&&rnd()>.008)S.punches.push([n,HR.fromMin(b),'']);
      }
    }
  });
  const inc=(id,emp_id,ago,kind,level,detail,reply,action)=>({id,emp_id,day:HR.addDays(today,-ago),on:HR.addDays(today,-ago)+' 19:10',time_t:'11:30',place:'Shop floor',kind,level,detail,witness:'Shift supervisor',reply,action,notes:[],files:[],cancelled:'',cancelled_on:null});
  S.incidents.push(inc(3,112,4,'Safety rule broken','Serious','Opened the machine guard while the machine was running.','Said the board was jammed and the line was waiting.','Written warning'),inc(2,130,16,'Left the work place','Minor','Was away from the machine for 40 minutes without telling anyone.','','Verbal warning'),inc(1,112,33,'Late coming or leaving early','Minor','Came 50 minutes late for the third time in the week.','Said the bus was late.','Verbal warning'));
  const y=HR.addDays(today,-1);S.att.push({emp_id:104,day:today,status:'L',shift:null,in_at:null,out_at:null,ot_min:null,note:'Family wedding'});
  S.moves.push({id:1,emp_id:160,to_dept:2,day_from:y,day_to:HR.addDays(today,2),reason:'Extra printing work',cancelled:false});
  // Workload changes from week to week.
  for(const [ago,k] of [[40,0],[14,1],[3,0]])S.depts.slice(0,4).forEach(d=>{const p=S.posts.filter(x=>x.dept_id===d.id),s=(f)=>p.reduce((a,x)=>a+x[f],0);S.needs.push({dept_id:d.id,day:HR.addDays(today,-ago),need_d:s('need_d')+k*(d.id%2?-2:1),need_n:s('need_n')+(k&&d.id===2?1:0)});});
  return S;
}
window.HR.plantNow=()=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return HR.toMin(`${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`);};
window.Store=C.mode==='live'?live():demo();
})();
