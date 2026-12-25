// Pure calculations for the HR portal. No screen and no network code here, so it can be tested in Node.
(function(root){
const DAY=1440, pad=n=>String(n).padStart(2,'0');
// All times are plant-local minutes since 1970, written 'YYYY-MM-DD HH:MM'.
const dayNo=d=>Math.round(Date.UTC(+d.slice(0,4),+d.slice(5,7)-1,+d.slice(8,10))/864e5);
const dayStr=n=>{const x=new Date(n*864e5);return x.getUTCFullYear()+'-'+pad(x.getUTCMonth()+1)+'-'+pad(x.getUTCDate());};
const addDays=(d,n)=>dayStr(dayNo(d)+n);
const weekday=d=>(dayNo(d)+4)%7; // 0 = Sunday
const mins=t=>+t.slice(0,2)*60+ +t.slice(3,5);
const toMin=s=>dayNo(s)*DAY+mins(s.slice(11,16));
const fromMin=m=>dayStr(Math.floor(m/DAY))+' '+hhmm(((m%DAY)+DAY)%DAY);
const hhmm=m=>pad(Math.floor(m/60))+':'+pad(m%60);
function range(a,b){const o=[];for(let i=dayNo(a),e=dayNo(b);i<=e;i++)o.push(dayStr(i));return o;}

const DEFAULTS={day_start:'07:50',day_end:'18:30',night_start:'18:30',night_end:'04:30',duty_day:640,duty_night:600,
  ot_min:30,ot_round:30,half_min:300,ot_mult:2,month_days:26,base_hours:8,off_ot:1,wait_min:90};
const settings=s=>Object.assign({},DEFAULTS,s||{});

// Which shift does an IN time belong to? The nearer shift start wins; the night shift keeps the date it began on.
function shiftOf(t,cfg){
  const m=((t%DAY)+DAY)%DAY,d=mins(cfg.day_start),n=mins(cfg.night_start);
  const off=(a,b)=>((a-b+DAY*1.5)%DAY)-DAY/2;
  const od=off(m,d),on=off(m,n),shift=Math.abs(od)<=Math.abs(on)?'D':'N';
  const start=t-(shift==='D'?od:on);
  return {shift,start,day:dayStr(Math.floor(start/DAY)),late:shift==='D'?od:on};
}

// Turn raw machine punches into work sessions. A punch rarely says IN or OUT, and people miss punches,
// so every way of grouping them is scored and the cheapest one is used.
// punches: [{t,dir}] sorted by time; plan(day) gives 'D','N' or 'O'; now is minutes.
function sessions(punches,cfg,plan,now){
  const p=[];
  for(const x of punches){const l=p[p.length-1];if(l&&x.t-l.t<10){if(!l.dir)l.dir=x.dir;continue;}p.push({t:x.t,dir:x.dir||''});}
  const MAX=17*60,n=p.length,cost=Array(n+1).fill(Infinity),from=Array(n+1).fill(0);cost[0]=0;
  for(let j=1;j<=n;j++)for(let i=j;i>=1&&p[j-1].t-p[i-1].t<=MAX;i--){
    if(cost[i-1]===Infinity)continue;
    const a=p[i-1],b=p[j-1],span=b.t-a.t;let c=cost[i-1];
    const s=shiftOf(a.t,cfg);
    if(i===j)c+=(j===n&&now-a.t<MAX)?0:3;            // one lone punch: fine only while still at work
    else{const duty=s.shift==='D'?cfg.duty_day:cfg.duty_night;c+=Math.max(0,span-duty)/60*.05+(span<180?1:0);}
    c+=Math.abs(s.late)/60*.25;
    const pl=plan?plan(s.day):'';if((pl==='D'||pl==='N')&&pl!==s.shift)c+=.5;
    if(i>1&&a.t-p[i-2].t<240)c+=2;                   // a break is not a new duty
    if(a.dir==='O')c+=4;if(j>i&&b.dir==='I')c+=4;
    if(c<cost[j]){cost[j]=c;from[j]=i-1;}
  }
  const out=[];
  for(let j=n;j>0;j=from[j]){
    const a=p[from[j]],b=p[j-1],one=from[j]===j-1,s=shiftOf(a.t,cfg);
    if(one&&(a.dir==='O'||endFits(a.t,s,cfg,plan))){ // lone punch at going-home time: the IN is missing
      const e=endOf(a.t,cfg);out.unshift({day:e.day,shift:e.shift,in:null,out:a.t});
    }else out.unshift({day:s.day,shift:s.shift,in:a.t,out:one?null:b.t});
  }
  return out;
}
function endOf(t,cfg){
  const m=((t%DAY)+DAY)%DAY,gap=x=>Math.abs(((m-mins(x)+DAY*1.5)%DAY)-DAY/2),day=Math.floor(t/DAY);
  return gap(cfg.day_end)<=gap(cfg.night_end)?{shift:'D',day:dayStr(day)}:{shift:'N',day:dayStr(m<mins(cfg.night_start)?day-1:day)};
}
function endFits(t,s,cfg,plan){
  const e=endOf(t,cfg),pl=plan?plan(e.day):'';
  const m=((t%DAY)+DAY)%DAY,x=e.shift==='D'?cfg.day_end:cfg.night_end,gap=Math.abs(((m-mins(x)+DAY*1.5)%DAY)-DAY/2);
  return gap<=120&&pl===e.shift&&!(plan&&plan(s.day)===s.shift&&s.shift!==e.shift);
}

class Model{
  constructor(data,now){
    this.d=data;this.cfg=settings(data.settings);this.now=now;this.today=fromMin(now).slice(0,10);
    this.emp=new Map(data.emps.map(e=>[e.id,e]));this.dept=new Map(data.depts.map(x=>[x.id,x]));
    const group=(rows,f)=>{const m=new Map();for(const r of rows){const k=f(r);(m.get(k)||m.set(k,[]).get(k)).push(r);}return m;};
    this.ros=new Map(data.roster.map(r=>[r.emp_id+'|'+r.day,r.shift]));
    this.att=new Map(data.att.map(r=>[r.emp_id+'|'+r.day,r]));
    this.hol=new Map(data.holidays.map(h=>[h.day,h.name]));
    this.mov=group(data.moves.filter(m=>!m.cancelled).sort((a,b)=>a.id-b.id),m=>m.emp_id);
    this.rat=group((data.rates||[]).slice().sort((a,b)=>a.eff_from<b.eff_from?-1:a.eff_from>b.eff_from?1:a.id-b.id),r=>r.emp_id);
    this.ses=new Map();this.has=new Set();this.cache=new Map();
    const pun=group(data.punches,r=>r[0]);
    for(const [id,rows] of pun){
      const list=rows.map(r=>({t:toMin(r[1]),dir:r[2]||''})).sort((a,b)=>a.t-b.t);
      const e=this.emp.get(id);if(!e)continue;
      for(const s of sessions(list,this.cfg,d=>this.plan(e,d),now)){
        const k=id+'|'+s.day,o=this.ses.get(k);
        if(o){o.parts.push(s);if(s.in!=null&&(o.in==null||s.in<o.in))o.in=s.in;if(s.out!=null&&(o.out==null||s.out>o.out))o.out=s.out;}
        else this.ses.set(k,{...s,parts:[s]});
        this.has.add(s.day+s.shift);
      }
    }
    for(const r of data.att)if(r.status!=='L')this.has.add(r.day+(r.shift||'D'));
  }
  employed(e,day){return (!e.joined||e.joined<=day)&&(!e.left_on||day<e.left_on)&&(e.active||(e.left_on&&day<e.left_on));}
  plan(e,day){
    const r=this.ros.get(e.id+'|'+day);if(r)return r;
    if(this.hol.has(day)||e.weekly_off===weekday(day))return 'O';
    return e.shift||'D';
  }
  moveOn(e,day){let x=null;for(const m of this.mov.get(e.id)||[])if(m.day_from<=day&&(!m.day_to||day<=m.day_to))x=m;return x;}
  deptOn(e,day){const m=this.moveOn(e,day);return m?m.to_dept:e.dept_id;}
  // Department the person belongs to when no temporary move is running.
  homeOn(e,day){let h=e.dept_id;for(const m of this.mov.get(e.id)||[])if(!m.day_to&&m.day_from<=day)h=m.to_dept;return h;}
  // st: P present, H half day, A absent, L leave, O off, W shift not started yet, X no attendance data received
  at(e,day){
    const k=e.id+'|'+day;let v=this.cache.get(k);if(v)return v;
    const c=this.cfg,plan=this.plan(e,day),m=this.att.get(k),s=this.ses.get(k);
    v={e,day,plan,shift:plan==='O'?(e.shift||'D'):plan,dept:this.deptOn(e,day),st:'',in:null,out:null,work:0,ot:0,note:'',manual:!!m};
    const off=plan==='O';
    if(m){
      v.st=m.status;if(m.shift)v.shift=m.shift;v.note=m.note||'';
      v.in=m.in_at?toMin(m.in_at):null;v.out=m.out_at?toMin(m.out_at):null;
      if((v.st==='P'||v.st==='H')&&v.in!=null&&v.out!=null)this.hours(v,[{in:v.in,out:v.out}],off);
      if(m.ot_min!=null)v.ot=m.ot_min;
    }else if(s){
      v.st='P';v.shift=s.shift;v.in=s.in;v.out=s.out;
      this.hours(v,s.parts,off);
      if(s.in==null)v.flag='IN punch nahi mila';
      else if(s.out==null&&this.now-s.in>17*60)v.flag='OUT punch nahi mila';
      else if(s.out!=null&&!off&&v.work<c.half_min&&this.now-s.out>240)v.st='H';
    }else if(off)v.st='O';
    else{
      const start=dayNo(day)*DAY+mins(plan==='N'?c.night_start:c.day_start);
      v.st=this.now<start+c.wait_min?'W':this.has.has(day+plan)?'A':'X';
    }
    v.here=v.st==='P'||v.st==='H';
    this.cache.set(k,v);return v;
  }
  hours(v,parts,off){
    const c=this.cfg,start=dayNo(v.day)*DAY+mins(v.shift==='N'?c.night_start:c.day_start);let w=0;
    for(const p of parts)if(p.in!=null&&p.out!=null)w+=Math.max(0,p.out-(off?p.in:Math.max(p.in,start)));
    v.work=w;
    let ot=off&&+c.off_ot?w:w-(v.shift==='N'?c.duty_night:c.duty_day);
    if(ot<c.ot_min)ot=0;
    v.ot=Math.max(0,Math.floor(ot/c.ot_round)*c.ot_round);
  }
  rateOn(e,day){let r=null;for(const x of this.rat.get(e.id)||[])if(x.eff_from<=day)r=x;return r;}
  otRate(e,day){
    const r=this.rateOn(e,day),c=this.cfg;if(!r)return null;
    const v=r.kind==='ot'?+r.amount:r.kind==='day'?r.amount/c.base_hours*c.ot_mult:r.amount/c.month_days/c.base_hours*c.ot_mult;
    return Math.round(v*100)/100;
  }
  otAmount(v){if(!v.ot)return 0;const r=this.otRate(v.e,v.day);return r==null?null:v.ot/60*r;}
  staff(day){return this.d.emps.filter(e=>this.employed(e,day));}
  need(dept,shift){let n=0;for(const p of this.d.posts)if(p.active&&(dept==null||p.dept_id===dept))n+=shift==='D'?+p.need_d:shift==='N'?+p.need_n:+p.need_d+ +p.need_n;return n;}
  // One line per department for one day. shift '' = both.
  board(day,shift){
    const m=new Map(this.d.depts.filter(x=>x.active).map(x=>[x.id,{id:x.id,name:x.name}]));m.set(null,{id:null,name:'Department nahi diya'});
    for(const r of m.values())Object.assign(r,{total:0,P:0,A:0,L:0,O:0,W:0,X:0,D:0,N:0,ot:0,moved:0,need:r.id==null?0:this.need(r.id,shift),needD:r.id==null?0:this.need(r.id,'D'),needN:r.id==null?0:this.need(r.id,'N')});
    for(const e of this.staff(day)){
      const v=this.at(e,day);if(shift&&v.shift!==shift)continue;
      const r=m.get(v.dept)||m.get(null);r.total++;r[v.st==='H'?'P':v.st]++;if(v.here)r[v.shift]++;r.ot+=v.ot;if(this.homeOn(e,day)!==v.dept)r.moved++;
    }
    return [...m.values()].filter(r=>r.id!=null||r.total);
  }
  // Extra and short departments on one day, shift by shift.
  gaps(day){
    const out=[];
    for(const sh of ['D','N'])for(const r of this.board(day,sh)){
      if(r.id==null||r.W+r.X>0&&!r.P||!r.need)continue;
      out.push({dept:r.id,name:r.name,shift:sh,need:r.need,here:r.P,gap:r.P-r.need});
    }
    return out;
  }
  ot(from,to,dept){
    const by=new Map();
    for(const day of range(from,to>this.today?this.today:to))for(const e of this.staff(day)){
      const v=this.at(e,day);if(!v.ot||(dept!=null&&v.dept!==dept))continue;
      const r=by.get(e.id)||by.set(e.id,{e,min:0,amount:0,noRate:0,days:[]}).get(e.id),a=this.otAmount(v);
      r.min+=v.ot;if(a==null)r.noRate+=v.ot;else r.amount+=a;r.days.push({v,amount:a});
    }
    return [...by.values()].sort((a,b)=>b.min-a.min);
  }
  // How many people does each department really need on its roll, against how many it has?
  analyse(from,to){
    const c=this.cfg,end=to>this.today?this.today:to,rows=new Map();
    for(const x of this.d.depts)if(x.active)rows.set(x.id,{id:x.id,name:x.name,needD:this.need(x.id,'D'),needN:this.need(x.id,'N'),roll:0,due:0,came:0,slots:0,D:0,N:0,ot:0,otAmt:0,otRated:0,noRate:0});
    let used=0;
    for(const day of from>end?[]:range(from,end)){
      const vs=this.staff(day).map(e=>this.at(e,day));
      if(vs.some(v=>v.st==='W')||!vs.some(v=>v.here))continue;       // skip days with no or part data
      const due=vs.filter(v=>v.st!=='O').length,open=due>=vs.length*.3;  // plant closed (Sunday, holiday)
      if(open)used++;
      for(const v of vs){
        const r=rows.get(v.dept);if(!r)continue;
        r.ot+=v.ot;if(v.ot){const a=this.otAmount(v);if(a==null)r.noRate+=v.ot;else{r.otAmt+=a;r.otRated+=v.ot;}}
        if(!open||v.st==='X')continue;
        r.slots++;if(v.st!=='O')r.due++;if(v.here){r.came++;r[v.shift]++;}
      }
    }
    for(const e of this.staff(end)){const r=rows.get(this.deptOn(e,end));if(r)r.roll++;}
    const list=[...rows.values()];
    for(const r of list){
      r.need=r.needD+r.needN;r.set=r.need>0;r.data=r.slots>0;
      r.rate=r.data?r.came/r.slots:null;                        // share of the roll that is really on the floor on a working day
      r.attend=r.due?Math.min(1,r.came/r.due):null;
      r.avgD=used?r.D/used:0;r.avgN=used?r.N/used:0;
      r.want=r.set&&r.rate>0?Math.ceil(r.need/r.rate-.05):null;
      r.gap=r.want==null?null:r.roll-r.want;
      r.otMonth=used?r.ot/60/used*c.month_days:0;r.otCost=used?r.otAmt/used*c.month_days:0;
      r.perHour=r.otRated?r.otAmt/(r.otRated/60):0;
    }
    const extra=list.filter(r=>r.gap>0).map(r=>({r,n:r.gap})).sort((a,b)=>b.n-a.n);
    const short=list.filter(r=>r.gap<0).map(r=>({r,n:-r.gap})).sort((a,b)=>b.n-a.n);
    const moves=[];
    for(const s of short){let left=s.r.otMonth;for(const x of extra){
      const n=Math.min(s.n,x.n);if(!n)continue;s.n-=n;x.n-=n;
      const hours=Math.min(left,n*(c.duty_day+c.duty_night)/120*c.month_days*(s.r.rate||0));left-=hours;
      moves.push({from:x.r,to:s.r,n,hours,save:hours*s.r.perHour});
    }}
    const spareAll=list.reduce((a,r)=>a+Math.max(0,r.gap||0),0),hireAll=list.reduce((a,r)=>a+Math.max(0,-(r.gap||0)),0);
    const sum=f=>list.reduce((a,r)=>a+(f(r)||0),0);
    return {rows:list,moves,days:used,spareAll,hireAll,roll:sum(r=>r.roll),setRoll:sum(r=>r.want==null?0:r.roll),want:sum(r=>r.want),
      spare:extra.reduce((a,x)=>a+x.n,0),hire:short.reduce((a,x)=>a+x.n,0),save:moves.reduce((a,m)=>a+m.save,0),
      otMonth:sum(r=>r.otMonth),otCost:sum(r=>r.otCost),noRate:sum(r=>r.noRate),missing:list.filter(r=>!r.set).map(r=>r.name)};
  }
}

// ---- Reading an exported file from any attendance machine ----
const HEAD={
  dt:/^(date ?\/? ?(&|and)? ?time|punch ?(date ?)?time|log ?date ?(time)?|log ?time|check ?time|timestamp|event ?time|transaction ?time)$/,
  code:/^(e|emp|employee|staff|user|enroll|enrol|person|worker|ac|card|badge)?[ .-]*(code|id|no|number|num)[ .]*$|^(emp|employee|staff) ?(code|id|no)|^enn?roll/,
  name:/^(emp|employee|staff|user|person|worker|full|first)?[ .-]*name$|^employee$|^naam$/,
  dept:/^(dept|department|section|vibhag)/,
  date:/^(date|att.* ?date|punch ?date|shift ?date|work ?date|din|day)$/,
  in:/^((first ?|staff ?)?punch ?in( ?time)?|first ?in|in|in ?time|time ?in|check ?in|a\.? ?in ?time|actual ?in|arrival|clock ?in|in ?punch)$/,
  out:/^((last ?|staff ?)?punch ?out( ?time)?|last ?out|out|out ?time|time ?out|check ?out|a\.? ?out ?time|actual ?out|departure|clock ?out|out ?punch)$/,
  punches:/^(punch ?records?|punches|all ?punch|logs?)$/,
  dir:/^(direction|in ?\/? ?out( ?mode)?|i\/o|state|status ?type|punch ?type|att.* ?state)$/,
  status:/^(status|att.* ?status|attendance|p\/a)$/,
  time:/^time$/,shift:/^shift( ?name| ?code)?$/,desig:/^(designation|desig|post|role)$/,phone:/^(phone|mobile|contact)/
};
const clean=v=>String(v??'').replace(/[\s_]+/g,' ').trim();
function mapHead(rows){
  let best={row:-1,map:{},n:0};
  rows.slice(0,40).forEach((r,i)=>{
    const map={};(r||[]).forEach((c,j)=>{const t=clean(c).toLowerCase();if(!t)return;for(const k in HEAD)if(map[k]==null&&HEAD[k].test(t)){map[k]=j;break;}});
    const n=Object.keys(map).length;if(n>best.n&&(map.code!=null||map.name!=null))best={row:i,map,n};
  });
  return best;
}
function readDate(v,us){
  if(typeof v==='number'&&v>20000&&v<80000){const m=Math.round(v*DAY),d=dayStr(Math.floor(m/DAY)-25569);return {day:d,min:m%DAY};}
  const s=clean(v);let m,day=null;
  if(m=s.match(/(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/))day=[m[1],m[2],m[3]];
  else if(m=s.match(/(\d{1,2})[-\/. ]([A-Za-z]{3})[a-z]*[-\/. ,]+(\d{2,4})/)){const k='janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(m[2].toLowerCase());if(k>=0&&k%3===0)day=[m[3],k/3+1,m[1]];}
  else if(m=s.match(/(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})/))day=us?[m[3],m[1],m[2]]:[m[3],m[2],m[1]];
  if(!day||+day[1]<1||+day[1]>12||+day[2]<1||+day[2]>31)return null;
  const y=+day[0]<100?2000+ +day[0]:+day[0];
  const t=readTimes(s.slice(m.index+m[0].length));
  return {day:y+'-'+pad(+day[1])+'-'+pad(+day[2]),min:t.length?t[0].min:null};
}
function readTimes(v){
  if(typeof v==='number')return v>0&&v<1?[{min:Math.round(v*DAY)%DAY,dir:''}]:v>20000?[{min:Math.round(v*DAY)%DAY,dir:''}]:[];
  const out=[],re=/(\d{1,2})[:.](\d{2})(?::\d{2})?\s*([ap]\.?m\.?)?(?:\s*\(?\s*(in|out)\b)?/gi;let m;
  while(m=re.exec(String(v??''))){let h=+m[1];if(h>23||+m[2]>59)continue;const ap=(m[3]||'').toLowerCase()[0];if(ap==='p'&&h<12)h+=12;if(ap==='a'&&h===12)h=0;out.push({min:h*60+ +m[2],dir:m[4]?m[4][0].toUpperCase():''});}
  return out;
}
// A daily report often has its date only in the title. defDay is used for lines that carry no date of their own.
function titleDay(rows,head,name){
  for(const c of [...rows.slice(0,Math.max(0,head)).flat(),name]){if(typeof c!=='string')continue;const d=readDate(c);if(d)return d.day;}
  return '';
}
const dated=map=>['dt','date'].some(k=>map[k]!=null&&map[k]!=='');
function readFile(rows,head,map,defDay){
  const get=(r,k)=>map[k]==null||map[k]===''?'':r[map[k]],body=rows.slice(head+1),dc=map.dt??map.date;
  let us=false,eu=false;
  if(dc!=null&&dc!=='')for(const r of body){const m=clean(r&&r[dc]).match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.]\d{2,4}/);if(m){if(+m[1]>12)eu=true;if(+m[2]>12)us=true;}}
  us=us&&!eu;
  const staff=new Map(),punches=[],marks=[];let bad=0;const days=new Set();
  for(const r of body){
    if(!r||!r.some(x=>clean(x)))continue;
    const name=clean(get(r,'name')),code=(clean(get(r,'code'))||name).toUpperCase();
    if(!code||/^(total|page|department)\b/i.test(code)){bad++;continue;}
    if(!staff.has(code))staff.set(code,{code,name:name||code,dept:clean(get(r,'dept')),designation:clean(get(r,'desig')),phone:clean(get(r,'phone'))});
    const d1=readDate(get(r,'dt'),us),d2=readDate(get(r,'date'),us),day=(d1||d2||{}).day||(!dated(map)&&['in','out','punches','status','time'].some(k=>map[k]!=null&&map[k]!=='')?defDay:'');
    if(!day){if(map.dt!=null&&map.dt!==''||map.date!=null&&map.date!=='')bad++;continue;}
    const dt=clean(get(r,'dir')).toLowerCase(),dir=/^(i|in|0|check ?-?in|c\/in)\b/.test(dt)?'I':/^(o|out|1|check ?-?out|c\/out)\b/.test(dt)?'O':'';
    const base=dayNo(day)*DAY;let got=0;days.add(day);
    const put=(m,di)=>{punches.push([code,fromMin(m),di]);got++;};
    if(d1&&d1.min!=null)put(base+d1.min,dir);
    else for(const t of readTimes(get(r,'time')))put(base+t.min,dir);
    const list=readTimes(get(r,'punches'));
    if(list.length){let prev=-1,add=0;for(const t of list){if(t.min<prev)add+=DAY;prev=t.min;put(base+t.min+add,t.dir);}}
    else{
      const i=readTimes(get(r,'in'))[0],o=readTimes(get(r,'out'))[0],none=x=>!x||x.min===0;
      if(!none(i))put(base+i.min,'I');
      if(!none(o)&&!(i&&o.min===i.min))put(base+o.min+(i&&o.min<i.min?DAY:0),'O');
    }
    const st=clean(get(r,'status')).toUpperCase();
    if(!got&&/^(P|PRESENT|HD|½P|1\/2P|HALF ?DAY)$/.test(st))marks.push([code,day,st[0]==='P'?'P':'H']);
    else if(!got&&/^(L|LEAVE|CL|SL|PL|EL)$/.test(st))marks.push([code,day,'L']);
  }
  return {staff:[...staff.values()],punches,marks,bad,days:[...days].sort()};
}

root.HR={Model,DEFAULTS,settings,sessions,shiftOf,dayNo,dayStr,addDays,weekday,toMin,fromMin,hhmm,range,mapHead,titleDay,dated,readFile,readDate,readTimes,DAY};
})(typeof window==='undefined'?module.exports:window);
