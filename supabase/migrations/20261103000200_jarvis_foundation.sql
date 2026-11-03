-- JARVIS foundation: agenda, tasks and habits.
--
-- JARVIS lives inside the existing `habits` module (renamed "JARVIS" in the catalog) so plans,
-- entitlements and the owner console keep working without a new module key.
--   * habits.daily_tracking -> habits and daily check-ins (flag already in the catalog).
--   * jarvis.planner        -> calendar events and tasks.
-- Clients only read these tables. Every write goes through a validated RPC so the app, the
-- Gemini assistant and the local OpenJarvis agent share the same rules: owner derived from
-- auth.uid(), idempotency keys for creations, and no direct table writes.
-- Rollback: drop the functions and tables below, `alter table public.profiles drop column timezone`
-- and restore the habits module/flag rows; no existing data is modified.

-- Catalog -------------------------------------------------------------------

update public.modules
set name = 'JARVIS', description = 'Agenda, tareas, hábitos y asistente personal.', is_enabled = true
where key = 'habits';
update public.plan_entitlements entitlement
set enabled = true
from public.plans plan
where entitlement.plan_id = plan.id and plan.slug = 'free' and entitlement.module_key = 'habits';
update public.feature_flags set is_enabled = true where key = 'habits.daily_tracking';
insert into public.feature_flags (key, description, module_key, is_enabled)
values ('jarvis.planner', 'Agenda y tareas de JARVIS.', 'habits', true)
on conflict (key) do update set module_key = 'habits', is_enabled = true;

-- Preferences: per-user time zone -------------------------------------------

alter table public.profiles add column timezone text not null default 'America/Lima';

create or replace function private.validate_profile_timezone()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'Unknown time zone' using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger profiles_validate_timezone before insert or update of timezone on public.profiles
  for each row execute function private.validate_profile_timezone();

grant update (timezone) on public.profiles to authenticated;
comment on column public.profiles.timezone is 'IANA time zone used to resolve "today" and relative dates for JARVIS.';

create or replace function private.user_timezone()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select timezone from public.profiles where id = (select auth.uid())),
    'America/Lima'
  );
$$;
grant execute on function private.user_timezone() to authenticated;

-- Tables --------------------------------------------------------------------

create table public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  idempotency_key uuid not null,
  title text not null check (char_length(trim(title)) between 1 and 120),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  all_day boolean not null default false,
  timezone text not null,
  location text not null default '' check (char_length(location) <= 120),
  attendees text[] not null default '{}' check (cardinality(attendees) <= 20),
  notes text not null default '' check (char_length(notes) <= 500),
  status text not null default 'confirmed' check (status in ('confirmed', 'cancelled')),
  source text not null default 'app' check (source in ('app', 'assistant', 'voice')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, idempotency_key),
  constraint calendar_events_range check (ends_at >= starts_at and ends_at <= starts_at + interval '31 days')
);
create index calendar_events_owner_start_idx on public.calendar_events(owner_id, starts_at)
  where status = 'confirmed';
create trigger calendar_events_set_updated_at before update on public.calendar_events
  for each row execute function private.set_updated_at();

create table public.jarvis_tasks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  idempotency_key uuid not null,
  title text not null check (char_length(trim(title)) between 1 and 120),
  notes text not null default '' check (char_length(notes) <= 500),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  due_at timestamptz,
  status text not null default 'pending' check (status in ('pending', 'done', 'cancelled')),
  completed_at timestamptz,
  source text not null default 'app' check (source in ('app', 'assistant', 'voice')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, idempotency_key),
  constraint jarvis_tasks_completed check ((status = 'done') = (completed_at is not null))
);
create index jarvis_tasks_owner_open_idx on public.jarvis_tasks(owner_id, due_at)
  where status = 'pending';
create trigger jarvis_tasks_set_updated_at before update on public.jarvis_tasks
  for each row execute function private.set_updated_at();

create table public.habits (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 60),
  target_per_week smallint not null default 7 check (target_per_week between 1 and 7),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (owner_id, id)
);
create unique index habits_owner_active_name_idx on public.habits(owner_id, lower(trim(name)))
  where archived_at is null;

create table public.habit_logs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  habit_id uuid not null,
  logged_on date not null,
  created_at timestamptz not null default now(),
  unique (habit_id, logged_on),
  foreign key (owner_id, habit_id) references public.habits(owner_id, id) on delete cascade
);
create index habit_logs_owner_date_idx on public.habit_logs(owner_id, logged_on desc);

-- Read-only client access + RLS ---------------------------------------------

alter table public.calendar_events enable row level security;
alter table public.jarvis_tasks enable row level security;
alter table public.habits enable row level security;
alter table public.habit_logs enable row level security;

revoke all on public.calendar_events, public.jarvis_tasks, public.habits, public.habit_logs
  from anon, authenticated;
grant select on public.calendar_events, public.jarvis_tasks, public.habits, public.habit_logs
  to authenticated;

create policy calendar_events_owner_read on public.calendar_events for select to authenticated
using (owner_id = (select auth.uid()) and (select private.has_feature_access('jarvis.planner')));
create policy jarvis_tasks_owner_read on public.jarvis_tasks for select to authenticated
using (owner_id = (select auth.uid()) and (select private.has_feature_access('jarvis.planner')));
create policy habits_owner_read on public.habits for select to authenticated
using (owner_id = (select auth.uid()) and (select private.has_feature_access('habits.daily_tracking')));
create policy habit_logs_owner_read on public.habit_logs for select to authenticated
using (owner_id = (select auth.uid()) and (select private.has_feature_access('habits.daily_tracking')));

-- Shared guards --------------------------------------------------------------

create or replace function private.jarvis_require(feature text)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
begin
  if current_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if not private.has_feature_access(feature) then
    raise exception 'JARVIS is not enabled for this account' using errcode = '42501';
  end if;
  return current_user_id;
end;
$$;
grant execute on function private.jarvis_require(text) to authenticated;

-- Calendar ------------------------------------------------------------------

create or replace function public.jarvis_create_event(
  p_idempotency_key uuid,
  p_title text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_all_day boolean default false,
  p_location text default '',
  p_attendees text[] default '{}',
  p_notes text default '',
  p_source text default 'app'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := private.jarvis_require('jarvis.planner');
  safe_title text := trim(coalesce(p_title, ''));
  safe_location text := trim(coalesce(p_location, ''));
  safe_notes text := trim(coalesce(p_notes, ''));
  safe_attendees text[];
  created_id uuid;
  existing public.calendar_events%rowtype;
begin
  if p_idempotency_key is null then raise exception 'Idempotency key required' using errcode = '22023'; end if;
  if p_starts_at is null or p_ends_at is null then raise exception 'Start and end are required' using errcode = '22023'; end if;
  if p_source not in ('app', 'assistant', 'voice') then raise exception 'Invalid source' using errcode = '22023'; end if;
  select coalesce(array_agg(trim(a) order by ord), '{}') into safe_attendees
  from unnest(coalesce(p_attendees, '{}')) with ordinality as t(a, ord)
  where char_length(trim(a)) between 1 and 80;

  insert into public.calendar_events (
    owner_id, idempotency_key, title, starts_at, ends_at, all_day, timezone,
    location, attendees, notes, source
  ) values (
    current_user_id, p_idempotency_key, safe_title, p_starts_at, p_ends_at,
    coalesce(p_all_day, false), private.user_timezone(), safe_location, safe_attendees,
    safe_notes, p_source
  ) on conflict (owner_id, idempotency_key) do nothing returning id into created_id;
  if created_id is not null then return created_id; end if;

  select * into existing from public.calendar_events
  where owner_id = current_user_id and idempotency_key = p_idempotency_key;
  if existing.title is distinct from safe_title
    or existing.starts_at is distinct from p_starts_at
    or existing.ends_at is distinct from p_ends_at
    or existing.all_day is distinct from coalesce(p_all_day, false)
    or existing.location is distinct from safe_location
    or existing.attendees is distinct from safe_attendees
    or existing.notes is distinct from safe_notes then
    raise exception 'Idempotency key was already used for a different event' using errcode = '22023';
  end if;
  return existing.id;
end;
$$;

create or replace function public.jarvis_update_event(
  p_event_id uuid,
  p_title text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_all_day boolean default false,
  p_location text default '',
  p_notes text default ''
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := private.jarvis_require('jarvis.planner');
begin
  update public.calendar_events
  set title = trim(coalesce(p_title, '')), starts_at = p_starts_at, ends_at = p_ends_at,
    all_day = coalesce(p_all_day, false), location = trim(coalesce(p_location, '')),
    notes = trim(coalesce(p_notes, ''))
  where id = p_event_id and owner_id = current_user_id and status = 'confirmed';
  if not found then raise exception 'Event not found' using errcode = '22023'; end if;
  return true;
end;
$$;

create or replace function public.jarvis_cancel_event(p_event_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := private.jarvis_require('jarvis.planner');
begin
  update public.calendar_events set status = 'cancelled'
  where id = p_event_id and owner_id = current_user_id and status = 'confirmed';
  if found then return true; end if;
  if exists (select 1 from public.calendar_events where id = p_event_id and owner_id = current_user_id) then
    return false; -- already cancelled: retry is a no-op
  end if;
  raise exception 'Event not found' using errcode = '22023';
end;
$$;

-- Events of the caller that overlap [p_starts_at, p_ends_at); used before confirming a new one.
create or replace function public.jarvis_event_conflicts(
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_ignore_event_id uuid default null
)
returns table (id uuid, title text, starts_at timestamptz, ends_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := private.jarvis_require('jarvis.planner');
begin
  return query
  select e.id, e.title, e.starts_at, e.ends_at
  from public.calendar_events e
  where e.owner_id = current_user_id and e.status = 'confirmed' and not e.all_day
    and e.starts_at < p_ends_at and e.ends_at > p_starts_at
    and (p_ignore_event_id is null or e.id <> p_ignore_event_id)
  order by e.starts_at
  limit 10;
end;
$$;

-- Tasks ---------------------------------------------------------------------

create or replace function public.jarvis_create_task(
  p_idempotency_key uuid,
  p_title text,
  p_priority text default 'normal',
  p_due_at timestamptz default null,
  p_notes text default '',
  p_source text default 'app'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := private.jarvis_require('jarvis.planner');
  safe_title text := trim(coalesce(p_title, ''));
  safe_notes text := trim(coalesce(p_notes, ''));
  created_id uuid;
  existing public.jarvis_tasks%rowtype;
begin
  if p_idempotency_key is null then raise exception 'Idempotency key required' using errcode = '22023'; end if;
  if p_source not in ('app', 'assistant', 'voice') then raise exception 'Invalid source' using errcode = '22023'; end if;
  insert into public.jarvis_tasks (owner_id, idempotency_key, title, priority, due_at, notes, source)
  values (current_user_id, p_idempotency_key, safe_title, coalesce(p_priority, 'normal'), p_due_at, safe_notes, p_source)
  on conflict (owner_id, idempotency_key) do nothing returning id into created_id;
  if created_id is not null then return created_id; end if;

  select * into existing from public.jarvis_tasks
  where owner_id = current_user_id and idempotency_key = p_idempotency_key;
  if existing.title is distinct from safe_title
    or existing.priority is distinct from coalesce(p_priority, 'normal')
    or existing.due_at is distinct from p_due_at
    or existing.notes is distinct from safe_notes then
    raise exception 'Idempotency key was already used for a different task' using errcode = '22023';
  end if;
  return existing.id;
end;
$$;

create or replace function public.jarvis_set_task_status(p_task_id uuid, p_status text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := private.jarvis_require('jarvis.planner');
begin
  if p_status not in ('pending', 'done', 'cancelled') then
    raise exception 'Invalid task status' using errcode = '22023';
  end if;
  update public.jarvis_tasks
  set status = p_status,
    completed_at = case when p_status = 'done' then coalesce(completed_at, now()) end
  where id = p_task_id and owner_id = current_user_id;
  if not found then raise exception 'Task not found' using errcode = '22023'; end if;
  return true;
end;
$$;

-- Habits --------------------------------------------------------------------

-- Creating a habit whose active name already exists returns that habit (safe to retry).
create or replace function public.jarvis_create_habit(p_name text, p_target_per_week smallint default 7)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := private.jarvis_require('habits.daily_tracking');
  safe_name text := trim(coalesce(p_name, ''));
  habit_id uuid;
begin
  select id into habit_id from public.habits
  where owner_id = current_user_id and archived_at is null and lower(trim(name)) = lower(safe_name);
  if habit_id is not null then return habit_id; end if;
  insert into public.habits (owner_id, name, target_per_week)
  values (current_user_id, safe_name, coalesce(p_target_per_week, 7))
  returning id into habit_id;
  return habit_id;
end;
$$;

create or replace function public.jarvis_archive_habit(p_habit_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := private.jarvis_require('habits.daily_tracking');
begin
  update public.habits set archived_at = coalesce(archived_at, now())
  where id = p_habit_id and owner_id = current_user_id;
  if not found then raise exception 'Habit not found' using errcode = '22023'; end if;
  return true;
end;
$$;

-- Marks (p_done = true) or unmarks a habit for a local day. Idempotent either way.
-- p_logged_on defaults to today in the user's time zone; future days are rejected.
create or replace function public.jarvis_log_habit(
  p_habit_id uuid,
  p_logged_on date default null,
  p_done boolean default true
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := private.jarvis_require('habits.daily_tracking');
  local_today date := (now() at time zone private.user_timezone())::date;
  target_day date := coalesce(p_logged_on, local_today);
begin
  if target_day > local_today or target_day < local_today - 60 then
    raise exception 'Day must be within the last 60 days' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.habits
    where id = p_habit_id and owner_id = current_user_id and archived_at is null
  ) then raise exception 'Habit not found' using errcode = '22023'; end if;
  if coalesce(p_done, true) then
    insert into public.habit_logs (owner_id, habit_id, logged_on)
    values (current_user_id, p_habit_id, target_day)
    on conflict (habit_id, logged_on) do nothing;
  else
    delete from public.habit_logs where habit_id = p_habit_id and owner_id = current_user_id and logged_on = target_day;
  end if;
  return coalesce(p_done, true);
end;
$$;

-- Briefing ------------------------------------------------------------------

-- Read-only snapshot of one local day for the app, the assistant and OpenJarvis.
-- All values come from rows; nothing is estimated.
create or replace function public.jarvis_briefing(p_day date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  tz text := private.user_timezone();
  day date := coalesce(p_day, (now() at time zone tz)::date);
  day_start timestamptz := (day::timestamp at time zone tz);
  day_end timestamptz := ((day + 1)::timestamp at time zone tz);
  week_start date := day - (extract(isodow from day)::int - 1);
  planner boolean := private.has_feature_access('jarvis.planner');
  habits_on boolean := private.has_feature_access('habits.daily_tracking');
begin
  if current_user_id is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if not planner and not habits_on then
    raise exception 'JARVIS is not enabled for this account' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'day', day,
    'timezone', tz,
    'events', case when planner then coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id, 'title', e.title, 'starts_at', e.starts_at, 'ends_at', e.ends_at,
        'all_day', e.all_day, 'location', e.location) order by e.starts_at)
      from public.calendar_events e
      where e.owner_id = current_user_id and e.status = 'confirmed'
        and e.starts_at < day_end and e.ends_at >= day_start
    ), '[]'::jsonb) else '[]'::jsonb end,
    'tasks', case when planner then coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', t.id, 'title', t.title, 'priority', t.priority, 'due_at', t.due_at,
        'overdue', t.due_at is not null and t.due_at < day_start) order by t.rank, t.due_at nulls last)
      from (
        select t.*, case t.priority when 'high' then 0 when 'normal' then 1 else 2 end as rank
        from public.jarvis_tasks t
        where t.owner_id = current_user_id and t.status = 'pending'
          and (t.due_at is null or t.due_at < day_end)
        order by rank, t.due_at nulls last
        limit 10
      ) t
    ), '[]'::jsonb) else '[]'::jsonb end,
    'habits', case when habits_on then coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', h.id, 'name', h.name, 'target_per_week', h.target_per_week,
        'done_today', exists (select 1 from public.habit_logs l where l.habit_id = h.id and l.logged_on = day),
        'done_this_week', (select count(*) from public.habit_logs l
          where l.habit_id = h.id and l.logged_on between week_start and day)) order by h.created_at)
      from public.habits h
      where h.owner_id = current_user_id and h.archived_at is null
    ), '[]'::jsonb) else '[]'::jsonb end
  );
end;
$$;

-- Function privileges --------------------------------------------------------

revoke all on function public.jarvis_create_event(uuid, text, timestamptz, timestamptz, boolean, text, text[], text, text) from public, anon;
revoke all on function public.jarvis_update_event(uuid, text, timestamptz, timestamptz, boolean, text, text) from public, anon;
revoke all on function public.jarvis_cancel_event(uuid) from public, anon;
revoke all on function public.jarvis_event_conflicts(timestamptz, timestamptz, uuid) from public, anon;
revoke all on function public.jarvis_create_task(uuid, text, text, timestamptz, text, text) from public, anon;
revoke all on function public.jarvis_set_task_status(uuid, text) from public, anon;
revoke all on function public.jarvis_create_habit(text, smallint) from public, anon;
revoke all on function public.jarvis_archive_habit(uuid) from public, anon;
revoke all on function public.jarvis_log_habit(uuid, date, boolean) from public, anon;
revoke all on function public.jarvis_briefing(date) from public, anon;
grant execute on function public.jarvis_create_event(uuid, text, timestamptz, timestamptz, boolean, text, text[], text, text) to authenticated;
grant execute on function public.jarvis_update_event(uuid, text, timestamptz, timestamptz, boolean, text, text) to authenticated;
grant execute on function public.jarvis_cancel_event(uuid) to authenticated;
grant execute on function public.jarvis_event_conflicts(timestamptz, timestamptz, uuid) to authenticated;
grant execute on function public.jarvis_create_task(uuid, text, text, timestamptz, text, text) to authenticated;
grant execute on function public.jarvis_set_task_status(uuid, text) to authenticated;
grant execute on function public.jarvis_create_habit(text, smallint) to authenticated;
grant execute on function public.jarvis_archive_habit(uuid) to authenticated;
grant execute on function public.jarvis_log_habit(uuid, date, boolean) to authenticated;
grant execute on function public.jarvis_briefing(date) to authenticated;

comment on table public.calendar_events is 'Private JARVIS calendar events. Read-only for clients; written via jarvis_* RPCs with idempotency keys.';
comment on table public.jarvis_tasks is 'Private JARVIS tasks. Read-only for clients; written via jarvis_* RPCs with idempotency keys.';
comment on table public.habits is 'Private habits with a weekly target. Written via jarvis_create_habit/jarvis_archive_habit.';
comment on table public.habit_logs is 'One row per habit and local day done. Written via jarvis_log_habit.';
comment on function public.jarvis_briefing(date) is 'Read-only snapshot of one local day: events, open tasks and habits of the caller.';
