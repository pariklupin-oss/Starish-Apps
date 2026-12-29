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

const DEFAULTS={day_start:'07:50',day_end:'18:30',night_start:'17:50',night_end:'04:30',duty_day:640,duty_night:640,
  ot_min:30,ot_round:30,half_min:300,ot_mult:2,month_days:26,base_hours:8,off_ot:1,wait_min:90};
const settings=s=>Object.assign({},DEFAULTS,s||{});

const off=(m,x)=>((m-x+DAY*1.5)%DAY)-DAY/2,tod=t=>((t%DAY)+DAY)%DAY;
// A shift that starts between noon and 5 AM counts as night; the portal plans in two shifts, day and night.
const shiftClass=start=>mins(start)>=720||mins(start)<300?'N':'D';
const base=cfg=>[{cls:'D',s:mins(cfg.day_start),e:mins(cfg.day_end),duty:+cfg.duty_day},{cls:'N',s:mins(cfg.night_start),e:mins(cfg.night_end),duty:+cfg.duty_night}];
const ownShift=x=>({own:1,cls:shiftClass(x.start_t),s:mins(x.start_t),e:mins(x.end_t),duty:(mins(x.end_t)-mins(x.start_t)+DAY)%DAY});
// Which shift does an IN time belong to? The nearest start wins, with a lean towards the person's own shift.
// The night shift keeps the date it began on.
function shiftOf(t,cfg,own){
  let best=null;
  for(const c of own?[own,...base(cfg)]:base(cfg)){const late=off(tod(t),c.s),score=Math.abs(late)-(c.own?90:0);if(!best||score<best.score)best={c,late,score};}
  const start=t-best.late;return {shift:best.c.cls,start,day:dayStr(Math.floor(start/DAY)),late:best.late,duty:best.c.duty};
}
// The shift that ends nearest to a going-home time.
function endOf(t,cfg,own){
  let best=null;
  for(const c of own?[own,...base(cfg)]:base(cfg)){const gap=Math.abs(off(tod(t),c.e));if(!best||gap<best.gap)best={c,gap};}
  const c=best.c,length=(c.e-c.s+DAY)%DAY,start=t-off(tod(t),c.e)-length;
  return {shift:c.cls,day:dayStr(Math.floor(start/DAY)),gap:best.gap,start,duty:c.duty};
}

// Turn raw machine punches into work sessions. A punch rarely says IN or OUT, and people miss punches,
// so every way of grouping them is scored and the cheapest one is used.
// punches: [{t,dir}] sorted by time; plan(day) gives 'D','N' or 'O'; own(day) is the person's own shift or null; now is minutes.
function sessions(punches,cfg,plan,now,own){
  const p=[],mine=t=>own?own(dayStr(Math.floor(t/DAY))):null;
  for(const x of punches){const l=p[p.length-1];if(l&&x.t-l.t<10){if(x.dir&&!l.dir){l.dir=x.dir;l.t=x.t;}continue;}p.push({t:x.t,dir:x.dir||''});}
  const MAX=17*60,n=p.length,cost=Array(n+1).fill(Infinity),from=Array(n+1).fill(null);cost[0]=0;
  const S=p.map(x=>shiftOf(x.t,cfg,mine(x.t))),E=p.map(x=>endOf(x.t,cfg,mine(x.t)));
  const startCost=k=>{const h=S[k].late/60,pl=plan?plan(S[k].day):'';return Math.abs(h)*.25+Math.max(0,-h-1.5)*1.5+((pl==='D'||pl==='N')&&pl!==S[k].shift?.5:0)+(p[k].dir==='O'?4:0);};
  const set=(j,c,i,out)=>{if(c<cost[j]){cost[j]=c;from[j]={i,out};}};
  for(let j=1;j<=n;j++){
    const k=j-1,e=E[k],near=j>1&&p[k].t-p[k-1].t<240?2:0,pl=plan?plan(e.day):'';
    // a lone punch at going-home time: the IN is missing
    set(j,cost[k]+2+near+e.gap/60*.75+(pl&&pl!=='O'&&pl!==e.shift?.5:0)+(p[k].dir==='I'?4:0),k,true);
    for(let i=j;i>=1&&p[k].t-p[i-1].t<=MAX;i--){
      const a=i-1,span=p[k].t-p[a].t;let c=cost[a]+startCost(a);
      if(i===j)c+=j===n&&now-p[a].t<MAX?0:3;          // a lone IN is fine only while still at work
      else c+=Math.max(0,span-S[a].duty)/60*.05+(span<180?1:0)+(p[k].dir==='I'?4:0);
      if(i>1&&p[a].t-p[a-1].t<240)c+=2;               // a break is not a new duty
      set(j,c,a,false);
    }
  }
  const out=[];
  for(let j=n;j>0;j=from[j].i){
    const f=from[j],a=p[f.i],b=p[j-1];
    if(f.out)out.unshift({day:E[j-1].day,shift:E[j-1].shift,in:null,out:b.t,start:E[j-1].start,duty:E[j-1].duty});
    else out.unshift({day:S[f.i].day,shift:S[f.i].shift,in:a.t,out:f.i===j-1?null:b.t,start:S[f.i].start,duty:S[f.i].duty});
  }
  return out;
}

class Model{
  constructor(data,now){
    this.d=data;this.cfg=settings(data.settings);this.now=now;this.today=fromMin(now).slice(0,10);
    this.emp=new Map(data.emps.map(e=>[e.id,e]));this.dept=new Map(data.depts.map(x=>[x.id,x]));
    const group=(rows,f)=>{const m=new Map();for(const r of rows){const k=f(r);(m.get(k)||m.set(k,[]).get(k)).push(r);}return m;};
    // The weekday on which most of the staff is off. The plant counts as closed then, even though some people come to work.
    const wd=[0,0,0,0,0,0,0];for(const e of data.emps)if(e.active&&e.weekly_off!=null)wd[e.weekly_off]++;
    this.offDay=Math.max(...wd)>data.emps.filter(e=>e.active).length/2?wd.indexOf(Math.max(...wd)):null;
    this.got=new Set((data.days||[]).map(r=>r[1]));
    this.ros=new Map(data.roster.map(r=>[r.emp_id+'|'+r.day,r.shift]));
    this.rosBy=group(data.roster.filter(r=>r.shift!=='O').sort((a,b)=>a.day<b.day?-1:1),r=>r.emp_id);
    this.att=new Map(data.att.map(r=>[r.emp_id+'|'+r.day,r]));
    this.hol=new Map(data.holidays.map(h=>[h.day,h.name]));
    this.mov=group(data.moves.filter(m=>!m.cancelled).sort((a,b)=>a.id-b.id),m=>m.emp_id);
    this.rat=group((data.rates||[]).slice().sort((a,b)=>a.eff_from<b.eff_from?-1:a.eff_from>b.eff_from?1:a.id-b.id),r=>r.emp_id);
    this.shifts=new Map((data.shifts||[]).map(x=>[x.id,ownShift(x)]));this.shiftName=new Map((data.shifts||[]).map(x=>[x.id,x]));
    this.dsh=group((data.days||[]).slice().sort((a,b)=>a[1]<b[1]?-1:1),r=>r[0]);this.last=new Map();
    this.needs=group((data.needs||[]).slice().sort((a,b)=>a.day<b.day?-1:1),r=>r.dept_id);
    this.weeks=new Map((data.weeks||[]).map(w=>[w.week,w]));
    this.post=new Map(data.posts.map(p=>[p.id,p]));this.seats=group((data.seats||[]).slice().sort((a,b)=>a.day<b.day?-1:1),r=>r.emp_id);
    this.ses=new Map();this.has=new Set();this.cache=new Map();
    this.nightDept=new Set();this.nightIn=new Set();this.lastPunch=new Map();
    const nb=mins(this.cfg.night_start)+this.cfg.wait_min;
    const pun=group(data.punches,r=>r[0]);
    for(const [id,rows] of pun){
      const list=rows.map(r=>({t:toMin(r[1]),dir:r[2]||''})).sort((a,b)=>a.t-b.t);
      const e=this.emp.get(id);if(!e)continue;
      for(const p of list){
        // Punches between the evening and the next morning show that a report taken after the night shift began has been uploaded.
        const d=Math.floor((p.t-nb)/DAY);if(p.t-nb-d*DAY<=870)this.nightIn.add(dayStr(d));
        const c=dayStr(Math.floor(p.t/DAY));if(!(this.lastPunch.get(c)>p.t))this.lastPunch.set(c,p.t);
      }
      for(const s of sessions(list,this.cfg,d=>this.plan(e,d),now,d=>this.own(e,d))){
        const k=id+'|'+s.day,o=this.ses.get(k);
        if(o){o.parts.push(s);if(s.in!=null&&(o.in==null||s.in<o.in))o.in=s.in;if(s.out!=null&&(o.out==null||s.out>o.out))o.out=s.out;}
        else this.ses.set(k,{...s,parts:[s]});
        this.has.add(s.day+s.shift);if(s.shift==='N')this.nightDept.add(this.deptOn(e,s.day));(this.last.get(id)||this.last.set(id,[]).get(id)).push(s);
      }
    }
    for(const r of data.att)if(r.status!=='L'&&r.status!=='O')this.has.add(r.day+(r.shift||'D'));
  }
  closed(day){return this.hol.has(day)||weekday(day)===this.offDay;}
  // Past days in the last week for which no attendance report was uploaded.
  missing(){
    const first=[...this.got].sort()[0];if(!first)return [];
    return range(addDays(this.today,-7),addDays(this.today,-1)).filter(d=>d>=first&&!this.got.has(d)&&!this.hol.has(d));
  }
  // Past working days whose report was taken before the night shift began, so night staff and later OUT times are missing.
  partial(){
    return this.nightDept.size?range(addDays(this.today,-7),addDays(this.today,-1)).filter(d=>this.got.has(d)&&!this.closed(d)&&this.lastPunch.has(d)&&this.lastPunch.get(d)<toMin(d+' '+this.cfg.night_start)+this.cfg.wait_min):[];
  }
  // Shifts rotate by the week. On the first working day, someone who did not come by day may be on nights now, unless the roster says otherwise.
  mayRotate(e,day){return this.closed(addDays(day,-1))&&!this.closed(day)&&!this.ros.has(e.id+'|'+day)&&this.nightDept.has(this.deptOn(e,day));}
  employed(e,day){return (!e.joined||e.joined<=day)&&(!e.left_on||day<e.left_on)&&(e.active||(e.left_on&&day<e.left_on));}
  // The shift the attendance app gave this person that day, or the closest day on record.
  ownId(e,day){let x=null;for(const r of this.dsh.get(e.id)||[]){if(r[1]>day&&x)break;x=r;}return x?x[2]:null;}
  own(e,day){return this.shifts.get(this.ownId(e,day))||null;}
  // Without a roster entry, people are expected on the shift they last worked, so a changed shift needs no typing.
  plan(e,day){
    const r=this.ros.get(e.id+'|'+day);if(r)return r;
    if(this.hol.has(day)||e.weekly_off===weekday(day))return 'O';
    return this.usual(e,day);
  }
  // Sundays and holidays do not count here, because extra work on them may be in another shift.
  // The latest of: the shift last worked (within a week) and the shift last planned on the roster (within a month).
  usual(e,day){
    let l=null;for(const s of this.last.get(e.id)||[])if(s.day<day&&dayNo(day)-dayNo(s.day)<=7&&!this.closed(s.day))l=s;
    for(const r of this.rosBy.get(e.id)||[])if(r.day<day&&!this.closed(r.day)&&dayNo(day)-dayNo(r.day)<=31&&(!l||r.day>l.day))l=r;
    return l?l.shift:this.own(e,day)?.cls||e.shift||'D';
  }
  // The machine position a person works at. It stays in force until changed; a later transfer to another department suspends it.
  fixed(day){return this.weeks.get(addDays(day,-((weekday(day)+6)%7)))||null;}
  seatRow(e,day){let x=null;for(const r of this.seats.get(e.id)||[])if(r.day<=day)x=r;return x;}
  seat(e,day){
    const r=this.seatRow(e,day),p=r&&this.post.get(r.post_id),m=this.moveOn(e,day);
    return !p||!p.active||m&&m.day_from>=r.day&&m.to_dept!==p.dept_id?null:p;
  }
  moveOn(e,day){let x=null;for(const m of this.mov.get(e.id)||[])if(m.day_from<=day&&(!m.day_to||day<=m.day_to))x=m;return x;}
  deptOn(e,day){const m=this.moveOn(e,day);return m?m.to_dept:e.dept_id;}
  // Department the person belongs to when no temporary move is running.
  homeOn(e,day){let h=e.dept_id;for(const m of this.mov.get(e.id)||[])if(!m.day_to&&m.day_from<=day)h=m.to_dept;return h;}
  // st: P present, H half day, A absent, L leave, O off, W shift not started yet, X no attendance data received
  at(e,day){
    const k=e.id+'|'+day;let v=this.cache.get(k);if(v)return v;
    const c=this.cfg,plan=this.plan(e,day),s=this.ses.get(k),rest=this.hol.has(day)||e.weekly_off===weekday(day);let m=this.att.get(k);
    // Someone chosen for duty on a Sunday or holiday is due, even if the attendance app lists the day as a weekly off.
    if(m&&m.src==='file'&&m.status==='O'&&rest&&plan!=='O')m=null;
    v={e,day,plan,shift:plan==='O'?this.usual(e,day):plan,dept:this.deptOn(e,day),st:'',in:null,out:null,work:0,ot:0,note:'',manual:!!m&&m.src!=='file'};
    const free=plan==='O'||!!m&&m.status==='O',off=free||rest;  // free: need not come; off: the off-day overtime setting applies, planned or not
    if(m&&!(m.src==='file'&&s)){
      v.st=m.status;if(m.shift)v.shift=m.shift;v.note=m.note||'';
      v.in=m.in_at?toMin(m.in_at):null;v.out=m.out_at?toMin(m.out_at):null;
      if((v.st==='P'||v.st==='H')&&v.in!=null&&v.out!=null){const x=shiftOf(v.in,this.cfg,this.own(e,day)),y=x.shift===v.shift&&x.day===day?x:{start:v.in,duty:v.shift==='N'?c.duty_night:c.duty_day};this.hours(v,[{in:v.in,out:v.out,start:y.start,duty:y.duty}],off);}
      if(m.ot_min!=null)v.ot=m.ot_min;
    }else if(s){
      v.st='P';v.shift=s.shift;v.in=s.in;v.out=s.out;
      this.hours(v,s.parts,off);
      if(s.in==null)v.flag='IN punch missing';
      else if(s.out==null&&this.now-s.in>17*60)v.flag='OUT punch missing';
      else if(s.out!=null&&!off&&v.work<c.half_min&&this.now-s.out>240)v.st='H';
    }else if(free)v.st='O';
    else{
      const o=this.own(e,day),b=mins(plan==='N'?c.night_start:c.day_start);
      const start=dayNo(day)*DAY+(o&&o.cls===plan?(plan==='N'?Math.max(o.s,b):o.s):b);
      const night=this.nightIn.has(day);
      v.st=this.now<start+c.wait_min?'W':plan==='N'?(night&&(this.has.has(day+plan)||rest)?'A':'X'):this.has.has(day+plan)||rest&&this.got.has(day)?'A':'X';
      if(v.st==='A'&&plan==='D'&&!night&&this.mayRotate(e,day)){v.turn=true;v.st=this.now<dayNo(day)*DAY+mins(c.night_start)+c.wait_min?'W':'X';}
    }
    v.here=v.st==='P'||v.st==='H';
    this.cache.set(k,v);return v;
  }
  hours(v,parts,off){
    const c=this.cfg;let w=0;
    for(const p of parts)if(p.in!=null&&p.out!=null)w+=Math.max(0,p.out-(off?p.in:Math.max(p.in,p.start)));
    v.work=w;
    let ot=off&&+c.off_ot?w:w-parts[0].duty;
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
  // The requirement entered for a date stays in force until a later date changes it.
  // Working days and Sundays are separate: a Sunday number is used on later Sundays only, a holiday number on that day only.
  needRow(dept,day){
    const hol=this.hol.has(day),shut=this.closed(day);
    let x=null;for(const r of this.needs.get(dept)||[])if(r.day<=day&&(hol?r.day===day:this.closed(r.day)===shut&&!this.hol.has(r.day)))x=r;return x;
  }
  // Before the first dated entry, the standard numbers per machine are used.
  need(dept,shift,day){
    const pick=x=>shift==='D'?+x.need_d:shift==='N'?+x.need_n:+x.need_d+ +x.need_n,r=this.needRow(dept,day);if(r)return pick(r);
    if(this.closed(day))return 0;
    let n=0;for(const p of this.d.posts)if(p.active&&p.dept_id===dept)n+=pick(p);return n;
  }
  // One line per department for one day. shift '' = both.
  board(day,shift){
    const m=new Map(this.d.depts.filter(x=>x.active).map(x=>[x.id,{id:x.id,name:x.name}]));m.set(null,{id:null,name:'No department'});
    for(const r of m.values())Object.assign(r,{total:0,P:0,A:0,L:0,O:0,W:0,X:0,D:0,N:0,ot:0,moved:0,need:r.id==null?0:this.need(r.id,shift,day)});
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
    for(const x of this.d.depts)if(x.active)rows.set(x.id,{id:x.id,name:x.name,sumD:0,sumN:0,peak:0,roll:0,due:0,came:0,slots:0,D:0,N:0,ot:0,otAmt:0,otRated:0,noRate:0});
    let used=0;
    for(const day of from>end?[]:range(from,end)){
      const vs=this.staff(day).map(e=>this.at(e,day));
      if(vs.some(v=>v.st==='W')||!vs.some(v=>v.here)||vs.filter(v=>v.st==='X').length>vs.length*.2)continue;       // skip days with no or part data
      const open=!this.closed(day);  // Sundays and holidays say nothing about the normal requirement
      if(open){used++;for(const r of rows.values()){const a=this.need(r.id,'D',day),b=this.need(r.id,'N',day);r.sumD+=a;r.sumN+=b;r.peak=Math.max(r.peak,a+b);}}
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
      r.needD=used?r.sumD/used:0;r.needN=used?r.sumN/used:0;r.need=r.needD+r.needN;r.set=r.need>0;r.data=r.slots>0;
      r.rate=r.data?r.came/r.slots:null;                        // share of the roll that is really on the floor on a working day
      r.attend=r.due?Math.min(1,r.came/r.due):null;
      r.avgD=used?r.D/used:0;r.avgN=used?r.N/used:0;
      r.want=r.set&&r.rate>0?Math.ceil(r.need/r.rate-.05):null;r.wantPeak=r.want==null?null:Math.ceil(r.peak/r.rate-.05);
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
  status:/^(status|att.* ?status|attendance|p\/a)$/,wshift:/^(worked )?shift ?name$/,
  time:/^time$/,desig:/^(designation|desig|post|role)$/,phone:/^(phone|mobile|contact)/
};
const clean=v=>String(v??'').replace(/[\s_]+/g,' ').trim();
function mapHead(rows){
  let best={row:-1,map:{},n:0};
  rows.slice(0,40).forEach((r,i)=>{
    const map={};(r||[]).forEach((c,j)=>{const t=clean(c).toLowerCase().replace(/([a-z])-(?=[a-z])/g,'$1 ');if(!t)return;if(/^punch ?\d+$/.test(t)){(map.many||(map.many=[])).push(j);return;}for(const k in HEAD)if(map[k]==null&&HEAD[k].test(t)){map[k]=j;break;}});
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
  const staff=new Map(),punches=[],marks=[],shifts=[],gone=new Map();let bad=0;const idle=[],days=new Set(),twice=new Map();
  for(const r of body){
    if(!r||!r.some(x=>clean(x)))continue;
    const name=clean(get(r,'name')),code=(clean(get(r,'code'))||name).toUpperCase();
    if(!code||/^(total|page|department)\b/i.test(code)){bad++;continue;}
    if(/^deactivated/i.test(clean(get(r,'dept')))){gone.set(code,name||code);continue;}
    if(!staff.has(code))staff.set(code,{code,name:name||code,dept:clean(get(r,'dept')),designation:clean(get(r,'desig')),phone:clean(get(r,'phone'))});
    else if(staff.get(code).name!==(name||code))twice.set(code,[staff.get(code).name,name]);
    const d1=readDate(get(r,'dt'),us),d2=readDate(get(r,'date'),us),day=(d1||d2||{}).day||(!dated(map)&&['in','out','punches','status','time','many'].some(k=>map[k]!=null&&map[k]!=='')?defDay:'');
    if(!day){if(map.dt!=null&&map.dt!==''||map.date!=null&&map.date!=='')bad++;continue;}
    const dt=clean(get(r,'dir')).toLowerCase(),dir=/^(i|in|0|check ?-?in|c\/in)\b/.test(dt)?'I':/^(o|out|1|check ?-?out|c\/out)\b/.test(dt)?'O':'';
    const base=dayNo(day)*DAY;let got=0;days.add(day);
    const put=(m,di)=>{punches.push([code,fromMin(m),di]);got++;};
    if(d1&&d1.min!=null)put(base+d1.min,dir);
    else for(const t of readTimes(get(r,'time')))put(base+t.min,dir);
    const ws=clean(get(r,'wshift')).match(/^(.*?)\s*\((.+?)\s*-\s*(.+?)\)$/);
    if(ws){const a=readTimes(ws[2])[0],b=readTimes(ws[3])[0];if(a&&b)shifts.push({code,day,name:ws[1],start:hhmm(a.min),end:hhmm(b.min)});}
    const list=readTimes((map.many||[]).map(j=>clean(r[j])).join(' ; ')+' ; '+(typeof get(r,'punches')==='number'?'':get(r,'punches')));
    if(list.length){let prev=-1,add=0;for(const t of list){if(t.min<prev)add+=DAY;prev=t.min;put(base+t.min+add,t.dir);}}
    {
      const i=readTimes(get(r,'in'))[0],o=readTimes(get(r,'out'))[0],none=x=>!x||x.min===0;
      if(!none(i))put(base+i.min,'I');
      if(!none(o)&&!(i&&o.min===i.min))put(base+o.min+(i&&o.min<i.min?DAY:0),'O');
    }
    const st=clean(get(r,'status')).toUpperCase();if(st==='NOT MARKED'&&map.in!=null&&!got)idle.push(code+'|'+day);
    if(!got&&/^(P|PRESENT|HD|½P|1\/2P|HALF ?DAY)$/.test(st))marks.push([code,day,st[0]==='P'?'P':'H']);
    else if(/^(L|CL|SL|PL|EL|.*LEAVE.*)$/.test(st))marks.push([code,day,'L']);
    else if(/^(WO|WEEK(LY)? ?-?OFFS?|HOLIDAY|PH)$/.test(st))marks.push([code,day,'O']);
  }
  return {staff:[...staff.values()],punches,marks,shifts,idle,gone:[...gone].map(([code,name])=>({code,name})),twice:[...twice],bad,days:[...days].sort()};
}
// A workbook can hold the same people on several sheets (day summary and every punch). A marked IN or OUT beats a bare punch.
function mergeFiles(list){
  const m=list[0];
  for(const x of list.slice(1)){
    const have=new Set(m.staff.map(s=>s.code)),mk=new Set(m.marks.map(r=>r[0]+r[1]));
    m.staff.push(...x.staff.filter(s=>!have.has(s.code)));m.punches.push(...x.punches);m.marks.push(...x.marks.filter(r=>!mk.has(r[0]+r[1])));m.shifts.push(...x.shifts);
    m.days=[...new Set([...m.days,...x.days])].sort();
  }
  const p=new Map();for(const r of m.punches){const k=r[0]+'|'+r[1],o=p.get(k);if(!o||!o[2])p.set(k,r);}
  m.punches=[...p.values()];
  // PagarBook lists a night worker's going-home punch on the next date and calls that date Not Marked: such a lone punch is an OUT.
  const n={},lone=new Set(m.idle);for(const r of m.punches){const k=r[0]+'|'+r[1].slice(0,10);n[k]=(n[k]||0)+1;}
  for(const r of m.punches){const k=r[0]+'|'+r[1].slice(0,10);if(!r[2]&&n[k]===1&&lone.has(k))r[2]='O';}
  return m;
}

root.HR={Model,DEFAULTS,settings,sessions,shiftOf,dayNo,dayStr,addDays,weekday,toMin,fromMin,hhmm,range,mapHead,titleDay,dated,mergeFiles,shiftClass,readFile,readDate,readTimes,DAY};
})(typeof window==='undefined'?module.exports:window);
