-- Starish HR Portal: database. Every name starts with hr_, nothing else in the project is touched.
-- Tables are closed to the public key. The portal works only through hr_login, hr_load and hr_save.
create table if not exists hr_dept(id bigint generated always as identity primary key, name text not null, active boolean not null default true);
create unique index if not exists hr_dept_name on hr_dept(lower(name));
create table if not exists hr_emp(id bigint generated always as identity primary key, code text not null unique, name text not null,
  dept_id bigint references hr_dept, designation text not null default '', phone text not null default '',
  shift text not null default 'D' check(shift in('D','N')), weekly_off int check(weekly_off between 0 and 6),
  joined date, left_on date, active boolean not null default true);
create table if not exists hr_post(id bigint generated always as identity primary key, dept_id bigint not null references hr_dept, name text not null,
  need_d int not null default 0 check(need_d between 0 and 999), need_n int not null default 0 check(need_n between 0 and 999), active boolean not null default true);
-- A position belongs to a machine or section, for example JF Machine: Feeding. sort is its place on the duty roster.
alter table hr_post add column if not exists machine text not null default '';
alter table hr_post add column if not exists sort int not null default 0;
create table if not exists hr_punch(emp_id bigint not null references hr_emp, at timestamp not null, dir text not null default '' check(dir in('','I','O')), primary key(emp_id,at));
create index if not exists hr_punch_at on hr_punch(at);
create table if not exists hr_att(emp_id bigint not null references hr_emp, day date not null, status text not null check(status in('P','H','A','L')),
  shift text check(shift in('D','N')), in_at timestamp, out_at timestamp, ot_min int check(ot_min between 0 and 1440), note text not null default '', primary key(emp_id,day));
create table if not exists hr_roster(emp_id bigint not null references hr_emp, day date not null, shift text not null check(shift in('D','N','O')), primary key(emp_id,day));
create table if not exists hr_move(id bigint generated always as identity primary key, emp_id bigint not null references hr_emp, to_dept bigint not null references hr_dept,
  day_from date not null, day_to date, reason text not null default '', cancelled boolean not null default false, created_at timestamptz not null default now(), check(day_to is null or day_to>=day_from));
create table if not exists hr_rate(id bigint generated always as identity primary key, emp_id bigint not null references hr_emp, eff_from date not null,
  kind text not null check(kind in('ot','day','month')), amount numeric not null check(amount>=0), unique(emp_id,eff_from));
-- src 'file' is a status read from the attendance app; a hand entry has '' and always wins.
alter table hr_att add column if not exists src text not null default '';
alter table hr_att drop constraint if exists hr_att_status_check;
alter table hr_att add constraint hr_att_status_check check(status in('P','H','A','L','O'));
-- Shift names and times as the attendance app has them, and who was on which one each day.
create table if not exists hr_shift(id bigint generated always as identity primary key, name text not null, start_t text not null check(start_t~'^\d\d:\d\d$'), end_t text not null check(end_t~'^\d\d:\d\d$'), unique(name,start_t,end_t));
create table if not exists hr_day(emp_id bigint not null references hr_emp, day date not null, shift_id bigint not null references hr_shift, primary key(emp_id,day));
create index if not exists hr_day_day on hr_day(day);
-- People needed in a department from this day on, until a later row changes it.
create table if not exists hr_need(dept_id bigint not null references hr_dept, day date not null, need_d int not null check(need_d between 0 and 999), need_n int not null check(need_n between 0 and 999), primary key(dept_id,day));
-- Where a person works from this day on, until a later row changes it. An empty post_id means not placed.
create table if not exists hr_seat(emp_id bigint not null references hr_emp, day date not null, post_id bigint references hr_post, primary key(emp_id,day));
-- A week (its Monday) whose duty roster is fixed. Nobody can change its shifts or positions until it is opened again.
create table if not exists hr_week(week date primary key check(extract(isodow from week)=1), fixed_at timestamptz not null default now(), by_role text not null);
-- Why someone was moved on the duty roster. days is how many roster days it covered; 0 means from that day onwards.
create table if not exists hr_change(id bigint generated always as identity primary key, at timestamptz not null default now(), role text not null, emp_id bigint not null references hr_emp, day date not null, days int not null default 0,
  from_post bigint references hr_post, to_post bigint references hr_post, from_shift text, to_shift text, reason text not null check(trim(reason)<>''), note text not null default '');
create index if not exists hr_change_day on hr_change(day);
-- Discipline record. Only Admin can read or write it. A saved incident is never changed or deleted: later facts go into notes, a wrong entry is cancelled with a reason.
create table if not exists hr_incident(id bigint generated always as identity primary key, at timestamptz not null default now(), emp_id bigint not null references hr_emp, day date not null, time_t text not null default '' check(time_t~'^(\d\d:\d\d)?$'),
  place text not null default '', kind text not null check(trim(kind)<>''), level text not null check(level in('Minor','Serious','Very serious')), detail text not null check(trim(detail)<>''), witness text not null default '',
  reply text not null default '', action text not null default '', notes jsonb not null default '[]', cancelled text not null default '', cancelled_at timestamptz);
-- The signed page of an incident, as a photo or PDF. A wrong upload is hidden, not deleted.
create table if not exists hr_incident_file(id bigint generated always as identity primary key, incident_id bigint not null references hr_incident, at timestamptz not null default now(), name text not null default '', type text not null check(type in('image/jpeg','application/pdf')), data bytea not null check(length(data) between 1 and 4000000), removed boolean not null default false);
create index if not exists hr_incident_file_inc on hr_incident_file(incident_id);
create index if not exists hr_incident_emp on hr_incident(emp_id,day);
create table if not exists hr_holiday(day date primary key, name text not null default '');
create table if not exists hr_setting(key text primary key, value jsonb not null);
create table if not exists hr_pin(role text primary key check(role in('admin','supervisor')), hash text not null);
create table if not exists hr_session(hash text primary key, role text not null, until timestamptz not null);
create table if not exists hr_fail(at timestamptz not null default now());
create table if not exists hr_audit(id bigint generated always as identity primary key, at timestamptz not null default now(), role text, op text, p jsonb);

do $$ declare t text; begin
  foreach t in array array['hr_dept','hr_emp','hr_post','hr_punch','hr_att','hr_roster','hr_move','hr_rate','hr_shift','hr_day','hr_need','hr_seat','hr_week','hr_change','hr_incident','hr_incident_file','hr_holiday','hr_setting','hr_pin','hr_session','hr_fail','hr_audit'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from anon, authenticated',t);
  end loop; end $$;

-- Run from the SQL editor: select hr_set_pin('admin','new-pin');
create or replace function hr_set_pin(p_role text, p_pin text) returns text language plpgsql security definer set search_path to 'public','extensions' as $$
begin
  if length(coalesce(p_pin,''))<6 then raise exception 'PIN must be at least 6 characters'; end if;
  insert into hr_pin values(p_role,crypt(p_pin,gen_salt('bf'))) on conflict(role) do update set hash=excluded.hash;
  delete from hr_session where role=p_role; if p_role='admin' then delete from hr_fail where true; end if; return 'PIN set';
end $$;

create or replace function hr_role(p_token text) returns text language sql stable security definer set search_path to 'public','extensions' as
$$ select role from hr_session where hash=encode(digest(coalesce(p_token,''),'sha256'),'hex') and until>now() $$;

create or replace function hr_login(p_pin text) returns jsonb language plpgsql security definer set search_path to 'public','extensions' as $$
declare r text; tok text;
begin
  delete from hr_fail where at<now()-interval '1 day'; delete from hr_session where until<now();
  if (select count(*) from hr_fail where at>now()-interval '15 minutes')>=10 then return jsonb_build_object('error','Too many wrong PINs. Try again in 15 minutes.'); end if;
  select role into r from hr_pin where hash=crypt(coalesce(p_pin,''),hash) order by role limit 1;
  if r is null then insert into hr_fail default values; return jsonb_build_object('error','Wrong PIN.'); end if;
  tok:=encode(gen_random_bytes(24),'hex');
  insert into hr_session values(encode(digest(tok,'sha256'),'hex'),r,now()+interval '12 hours');
  return jsonb_build_object('token',tok,'role',r);
end $$;

create or replace function hr_load(p_token text, p_from date, p_to date) returns jsonb language plpgsql stable security definer set search_path to 'public','extensions' as $$
declare r text:=hr_role(p_token);
begin
  if r is null then return jsonb_build_object('error','login'); end if;
  if p_to-p_from>200 then return jsonb_build_object('error','The date range is too long.'); end if;
  return jsonb_build_object('role',r,
   'depts',(select coalesce(jsonb_agg(to_jsonb(d) order by name),'[]') from hr_dept d),
   'emps',(select coalesce(jsonb_agg(to_jsonb(e) order by name),'[]') from hr_emp e),
   'posts',(select coalesce(jsonb_agg(to_jsonb(x) order by id),'[]') from hr_post x),
   'punches',(select coalesce(jsonb_agg(jsonb_build_array(emp_id,to_char(at,'YYYY-MM-DD HH24:MI'),dir)),'[]') from hr_punch where at>=p_from and at<p_to+1),
   'att',(select coalesce(jsonb_agg(jsonb_build_object('emp_id',emp_id,'day',day,'status',status,'shift',shift,'in_at',to_char(in_at,'YYYY-MM-DD HH24:MI'),'out_at',to_char(out_at,'YYYY-MM-DD HH24:MI'),'ot_min',ot_min,'note',note,'src',src)),'[]') from hr_att where day between p_from and p_to),
   'needs',(select coalesce(jsonb_agg(to_jsonb(x)),'[]') from hr_need x where day<=p_to and (day>=p_from
     -- before the range: the latest entry for working days and the latest one for Sundays
     or day=(select max(y.day) from hr_need y where y.dept_id=x.dept_id and y.day<p_from and (extract(isodow from y.day)=7)=(extract(isodow from x.day)=7) and not exists(select 1 from hr_holiday h where h.day=y.day)))),
   'seats',(select coalesce(jsonb_agg(to_jsonb(x)),'[]') from hr_seat x where day<=p_to and day>=coalesce((select max(y.day) from hr_seat y where y.emp_id=x.emp_id and y.day<=p_from),p_from)),
   'weeks',(select coalesce(jsonb_agg(jsonb_build_object('week',week,'on',to_char(fixed_at at time zone 'Asia/Kolkata','YYYY-MM-DD'),'by',by_role)),'[]') from hr_week),
   'changes',(select coalesce(jsonb_agg(to_jsonb(x)-'at'||jsonb_build_object('on',to_char(at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI')) order by id),'[]') from hr_change x where day between p_from and p_to),
   'shifts',(select coalesce(jsonb_agg(to_jsonb(x)),'[]') from hr_shift x),
   'days',(select coalesce(jsonb_agg(jsonb_build_array(emp_id,day,shift_id)),'[]') from hr_day where day between p_from and p_to),
   'roster',(select coalesce(jsonb_agg(to_jsonb(x)),'[]') from hr_roster x where day between p_from and p_to),
   'moves',(select coalesce(jsonb_agg(to_jsonb(x) order by id),'[]') from hr_move x where not cancelled),
   'holidays',(select coalesce(jsonb_agg(to_jsonb(x) order by day),'[]') from hr_holiday x),
   'settings',(select coalesce(jsonb_object_agg(key,value),'{}') from hr_setting),
   'rates',(select coalesce(jsonb_agg(to_jsonb(x)),'[]') from hr_rate x))
   ||case when r='admin' then jsonb_build_object('incidents',(select coalesce(jsonb_agg(to_jsonb(x)-'at'-'cancelled_at'||jsonb_build_object('on',to_char(at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI'),'cancelled_on',to_char(cancelled_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI'),'files',(select coalesce(jsonb_agg(jsonb_build_object('id',f.id,'name',f.name,'type',f.type,'on',to_char(f.at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI')) order by f.id),'[]') from hr_incident_file f where f.incident_id=x.id and not f.removed)) order by day desc,id desc),'[]') from hr_incident x)) else '{}' end;
end $$;

create or replace function hr_save(p_token text, p_op text, p jsonb) returns jsonb language plpgsql security definer set search_path to 'public','extensions' as $$
declare r text:=hr_role(p_token); n int:=0; res jsonb:='{}';
begin
  if r is null then return jsonb_build_object('error','login'); end if;
  if r<>'admin' and p_op='pin' and p->>'role' is distinct from r then return jsonb_build_object('error','Only Admin can change this PIN.'); end if;
  if r<>'admin' and p_op like 'incident%' then return jsonb_build_object('error','Unknown op'); end if;
  if p_op in('roster','seats','change') and exists(select 1 from jsonb_array_elements(case when p_op='change' then (p->'rows')||(p->'seats') else p end) x join hr_week w on w.week=date_trunc('week',(x->>'day')::date)::date) then return jsonb_build_object('error','The roster of this week is fixed. Open it for changes first.'); end if;
  case p_op
  when 'dept' then
    if p->>'id' is null then insert into hr_dept(name) values(trim(p->>'name')) on conflict(lower(name)) do update set active=true;
    else update hr_dept set name=trim(p->>'name'),active=coalesce((p->>'active')::boolean,active) where id=(p->>'id')::bigint; end if;
  when 'emps' then -- rows match on code; keys that are not sent keep their old value
    insert into hr_dept(name) select distinct on(lower(trim(x->>'dept'))) trim(x->>'dept') from jsonb_array_elements(p) x where trim(coalesce(x->>'dept',''))<>'' on conflict do nothing;
    insert into hr_emp as e(code,name,dept_id,designation,phone,shift,weekly_off,joined,left_on,active)
    select upper(trim(x->>'code')),trim(x->>'name'),coalesce((x->>'dept_id')::bigint,(select id from hr_dept where lower(name)=lower(trim(x->>'dept')))),
      coalesce(x->>'designation',''),coalesce(x->>'phone',''),coalesce(x->>'shift','D'),case when x?'weekly_off' then (x->>'weekly_off')::int else 0 end,
      (x->>'joined')::date,(x->>'left_on')::date,coalesce((x->>'active')::boolean,true) from jsonb_array_elements(p) x
    on conflict(code) do nothing;
    update hr_emp e set name=trim(x->>'name'),dept_id=coalesce((x->>'dept_id')::bigint,e.dept_id,(select id from hr_dept where lower(name)=lower(trim(x->>'dept')))),
      designation=coalesce(nullif(x->>'designation',''),e.designation),phone=coalesce(nullif(x->>'phone',''),e.phone),
      shift=coalesce(x->>'shift',e.shift),weekly_off=case when x?'weekly_off' then (x->>'weekly_off')::int else e.weekly_off end,
      joined=case when x?'joined' then (x->>'joined')::date else e.joined end,left_on=case when x?'left_on' then (x->>'left_on')::date else e.left_on end,
      active=coalesce((x->>'active')::boolean,e.active) from jsonb_array_elements(p) x where e.code=upper(trim(x->>'code'));
  when 'post' then
    if p->>'id' is null then insert into hr_post(dept_id,machine,name,need_d,need_n,sort) values((p->>'dept_id')::bigint,trim(coalesce(p->>'machine','')),trim(p->>'name'),(p->>'need_d')::int,(p->>'need_n')::int,coalesce((p->>'sort')::int,0));
    else update hr_post set name=trim(p->>'name'),machine=trim(coalesce(p->>'machine',machine)),dept_id=coalesce((p->>'dept_id')::bigint,dept_id),sort=coalesce((p->>'sort')::int,sort),need_d=(p->>'need_d')::int,need_n=(p->>'need_n')::int,active=coalesce((p->>'active')::boolean,active) where id=(p->>'id')::bigint; end if;
  when 'needs' then
    insert into hr_need select (x->>'dept_id')::bigint,(x->>'day')::date,(x->>'need_d')::int,(x->>'need_n')::int from jsonb_array_elements(p) x on conflict(dept_id,day) do update set need_d=excluded.need_d,need_n=excluded.need_n;
  when 'seats' then
    insert into hr_seat select (x->>'emp_id')::bigint,(x->>'day')::date,(x->>'post_id')::bigint from jsonb_array_elements(p) x on conflict(emp_id,day) do update set post_id=excluded.post_id;
  when 'change' then -- {rows,seats,log}: shifts, positions and the reason, saved together
    insert into hr_roster select (x->>'emp_id')::bigint,(x->>'day')::date,x->>'shift' from jsonb_array_elements(p->'rows') x on conflict(emp_id,day) do update set shift=excluded.shift;
    insert into hr_seat select (x->>'emp_id')::bigint,(x->>'day')::date,(x->>'post_id')::bigint from jsonb_array_elements(p->'seats') x on conflict(emp_id,day) do update set post_id=excluded.post_id;
    insert into hr_change(role,emp_id,day,days,from_post,to_post,from_shift,to_shift,reason,note) select r,(x->>'emp_id')::bigint,(x->>'day')::date,(x->>'days')::int,(x->>'from_post')::bigint,(x->>'to_post')::bigint,x->>'from_shift',x->>'to_shift',x->>'reason',coalesce(x->>'note','') from jsonb_array_elements(p->'log') x;
  when 'offday' then -- {day,rows:[{emp_id,shift}]}: who works on a Sunday or holiday. Allowed in a fixed week too, because it is decided late.
    if extract(isodow from (p->>'day')::date)<>7 and not exists(select 1 from hr_holiday where day=(p->>'day')::date) then return jsonb_build_object('error','This is a normal working day.'); end if;
    insert into hr_roster select (x->>'emp_id')::bigint,(p->>'day')::date,x->>'shift' from jsonb_array_elements(p->'rows') x on conflict(emp_id,day) do update set shift=excluded.shift;
  when 'week_fix' then -- {week,rows:[roster],seats:[...]}: saves the whole week and closes it in one step
    if exists(select 1 from hr_week where week=(p->>'week')::date) then return jsonb_build_object('error','This week is already fixed.'); end if;
    if exists(select 1 from jsonb_array_elements((p->'rows')||(p->'seats')) x where (x->>'day')::date not between (p->>'week')::date and (p->>'week')::date+6) then return jsonb_build_object('error','A date is outside this week.'); end if;
    insert into hr_roster select (x->>'emp_id')::bigint,(x->>'day')::date,x->>'shift' from jsonb_array_elements(p->'rows') x on conflict(emp_id,day) do update set shift=excluded.shift;
    insert into hr_seat select (x->>'emp_id')::bigint,(x->>'day')::date,(x->>'post_id')::bigint from jsonb_array_elements(p->'seats') x on conflict(emp_id,day) do update set post_id=excluded.post_id;
    insert into hr_week(week,by_role) values((p->>'week')::date,r);
  when 'week_open' then delete from hr_week where week=(p->>'week')::date;
  when 'punches' then -- [[code,'YYYY-MM-DD HH:MM','I'|'O'|''],...]; sending the same file twice adds nothing
    with ins as (insert into hr_punch as h select distinct on(e.id,(x->>1)::timestamp) e.id,(x->>1)::timestamp,coalesce(x->>2,'') from jsonb_array_elements(p) x join hr_emp e on e.code=upper(trim(x->>0)) order by e.id,(x->>1)::timestamp,coalesce(x->>2,'') desc
      on conflict(emp_id,at) do update set dir=excluded.dir where excluded.dir<>'' and h.dir<>excluded.dir returning (xmax=0) fresh)
    select count(*) into n from ins where fresh; res:=jsonb_build_object('added',n);
  when 'marks' then -- {codes,days,rows:[[code,day,status]]}: the newest file replaces what older files said, never a hand entry
    delete from hr_att where src='file' and day in(select d::date from jsonb_array_elements_text(p->'days') d) and emp_id in(select e.id from hr_emp e join jsonb_array_elements_text(p->'codes') c on e.code=upper(trim(c)));
    insert into hr_att(emp_id,day,status,src) select distinct on(e.id,x->>1) e.id,(x->>1)::date,x->>2,'file' from jsonb_array_elements(p->'rows') x join hr_emp e on e.code=upper(trim(x->>0)) on conflict do nothing;
  when 'days' then -- [{code,day,name,start,end}]
    insert into hr_shift(name,start_t,end_t) select distinct x->>'name',x->>'start',x->>'end' from jsonb_array_elements(p) x on conflict do nothing;
    insert into hr_day select distinct on(e.id,x->>'day') e.id,(x->>'day')::date,s.id from jsonb_array_elements(p) x join hr_emp e on e.code=upper(trim(x->>'code')) join hr_shift s on s.name=x->>'name' and s.start_t=x->>'start' and s.end_t=x->>'end' on conflict(emp_id,day) do update set shift_id=excluded.shift_id;
  when 'att' then
    insert into hr_att(emp_id,day,status,shift,in_at,out_at,ot_min,note) select (x->>'emp_id')::bigint,(x->>'day')::date,x->>'status',x->>'shift',(x->>'in_at')::timestamp,(x->>'out_at')::timestamp,(x->>'ot_min')::int,coalesce(x->>'note','') from jsonb_array_elements(p) x
    on conflict(emp_id,day) do update set status=excluded.status,shift=excluded.shift,in_at=excluded.in_at,out_at=excluded.out_at,ot_min=excluded.ot_min,note=excluded.note,src='';
  when 'att_del' then delete from hr_att where emp_id=(p->>'emp_id')::bigint and day=(p->>'day')::date;
  when 'roster' then
    insert into hr_roster select (x->>'emp_id')::bigint,(x->>'day')::date,x->>'shift' from jsonb_array_elements(p) x on conflict(emp_id,day) do update set shift=excluded.shift;
  when 'moves' then
    insert into hr_move(emp_id,to_dept,day_from,day_to,reason) select (x->>'emp_id')::bigint,(x->>'to_dept')::bigint,(x->>'day_from')::date,(x->>'day_to')::date,coalesce(x->>'reason','') from jsonb_array_elements(p) x;
  when 'move_end' then -- last working day in the other department; before the start day means cancel
    update hr_move set cancelled=(p->>'day_to')::date<day_from,day_to=case when (p->>'day_to')::date<day_from then day_to else (p->>'day_to')::date end where id=(p->>'id')::bigint;
  when 'rates' then
    insert into hr_rate(emp_id,eff_from,kind,amount) select (x->>'emp_id')::bigint,(x->>'eff_from')::date,x->>'kind',(x->>'amount')::numeric from jsonb_array_elements(p) x
    on conflict(emp_id,eff_from) do update set kind=excluded.kind,amount=excluded.amount;
  when 'settings' then
    insert into hr_setting select key,value from jsonb_each(p) on conflict(key) do update set value=excluded.value;
  when 'holiday' then insert into hr_holiday values((p->>'day')::date,coalesce(p->>'name','')) on conflict(day) do update set name=excluded.name;
  when 'holiday_del' then delete from hr_holiday where day=(p->>'day')::date;
  when 'incident' then
    if (p->>'day')::date>(now() at time zone 'Asia/Kolkata')::date then return jsonb_build_object('error','The date of the incident is in the future.'); end if;
    insert into hr_incident(emp_id,day,time_t,place,kind,level,detail,witness,reply,action) values((p->>'emp_id')::bigint,(p->>'day')::date,coalesce(p->>'time_t',''),coalesce(p->>'place',''),p->>'kind',p->>'level',p->>'detail',coalesce(p->>'witness',''),coalesce(p->>'reply',''),coalesce(p->>'action','')) returning jsonb_build_object('id',id) into res;
  when 'incident_file' then -- {id,name,type,data}: data is base64
    if length(coalesce(p->>'data',''))>5400000 then return jsonb_build_object('error','The file is too large. Use a file under 4 MB.'); end if;
    if not exists(select 1 from hr_incident where id=(p->>'id')::bigint and cancelled='') then return jsonb_build_object('error','This incident was cancelled.'); end if;
    insert into hr_incident_file(incident_id,name,type,data) values((p->>'id')::bigint,left(coalesce(p->>'name',''),200),p->>'type',decode(p->>'data','base64'));
  when 'incident_file_hide' then update hr_incident_file set removed=true where id=(p->>'id')::bigint;
  when 'incident_note' then -- {id,kind,text}
    if trim(coalesce(p->>'kind',''))='' then return jsonb_build_object('error','Choose what you are adding.'); end if;
    update hr_incident set notes=notes||jsonb_build_object('on',to_char(now() at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI'),'kind',p->>'kind','text',coalesce(p->>'text','')) where id=(p->>'id')::bigint and cancelled='';
    if not found then return jsonb_build_object('error','This incident was cancelled.'); end if;
  when 'incident_cancel' then -- {id,reason}
    if trim(coalesce(p->>'reason',''))='' then return jsonb_build_object('error','Write why it is cancelled.'); end if;
    update hr_incident set cancelled=trim(p->>'reason'),cancelled_at=now() where id=(p->>'id')::bigint and cancelled='';
  when 'pin' then perform hr_set_pin(p->>'role',p->>'pin');
  else return jsonb_build_object('error','Unknown op'); end case;
  insert into hr_audit(role,op,p) values(r,p_op,case when p_op='pin' then jsonb_build_object('role',p->>'role') when p_op in('punches','days') then jsonb_build_object('rows',jsonb_array_length(p)) when p_op='incident_file' then p-'data' when p_op='marks' then p->'rows' when p_op='week_fix' then jsonb_build_object('week',p->'week') else p end);
  return res||jsonb_build_object('ok',true);
end $$;

-- One signed page. Admin only.
create or replace function hr_file(p_token text, p_id bigint) returns jsonb language plpgsql stable security definer set search_path to 'public','extensions' as $$
declare r text:=hr_role(p_token);
begin
  if r is null then return jsonb_build_object('error','login'); end if;
  if r<>'admin' then return jsonb_build_object('error','Not found.'); end if;
  return coalesce((select jsonb_build_object('name',name,'type',type,'data',encode(data,'base64')) from hr_incident_file where id=p_id and not removed),jsonb_build_object('error','Not found.'));
end $$;

revoke all on function hr_file(text,bigint) from public, anon, authenticated;
grant execute on function hr_file(text,bigint) to anon, authenticated;
revoke all on function hr_set_pin(text,text), hr_role(text), hr_login(text), hr_load(text,date,date), hr_save(text,text,jsonb) from public, anon, authenticated;
grant execute on function hr_login(text), hr_load(text,date,date), hr_save(text,text,jsonb) to anon, authenticated;
