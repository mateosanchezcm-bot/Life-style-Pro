create or replace function private.valid_fitness_weekdays(days smallint[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    cardinality(days) between 1 and 7
    and array_position(days, null) is null
    and days <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]
    and cardinality(days) = (select count(distinct day)::integer from unnest(days) as day),
    false
  );
$$;
revoke all on function private.valid_fitness_weekdays(smallint[]) from public, anon, authenticated;

create table public.fitness_training_plans (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  goal text not null check (goal in ('strength', 'muscle', 'fat_loss', 'general')),
  level text not null check (level in ('beginner', 'intermediate', 'advanced')),
  duration_minutes smallint not null check (duration_minutes between 1 and 600),
  weekdays smallint[] not null check (private.valid_fitness_weekdays(weekdays)),
  starts_on date not null,
  ends_on date not null check (ends_on >= starts_on and ends_on <= starts_on + 365),
  exercises jsonb not null check (private.valid_fitness_routine_exercises(exercises)),
  created_at timestamptz not null default now(),
  unique (owner_id, id)
);
create index fitness_training_plans_owner_dates_idx
  on public.fitness_training_plans(owner_id, starts_on, ends_on);

create table public.fitness_scheduled_sessions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid not null,
  scheduled_on date not null,
  original_scheduled_on date,
  title text not null check (char_length(trim(title)) between 1 and 80),
  duration_minutes smallint not null check (duration_minutes between 1 and 600),
  exercises jsonb not null check (private.valid_fitness_routine_exercises(exercises)),
  status text not null default 'scheduled'
    check (status in ('scheduled', 'in_progress', 'completed', 'skipped')),
  started_at timestamptz,
  workout_log_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, id),
  unique (owner_id, scheduled_on),
  unique (workout_log_id),
  foreign key (owner_id, plan_id)
    references public.fitness_training_plans(owner_id, id) on delete restrict,
  foreign key (owner_id, workout_log_id)
    references public.workout_logs(owner_id, id) on delete restrict,
  check ((status = 'completed') = (workout_log_id is not null))
);
create index fitness_scheduled_sessions_owner_date_idx
  on public.fitness_scheduled_sessions(owner_id, scheduled_on);
create trigger fitness_scheduled_sessions_set_updated_at
  before update on public.fitness_scheduled_sessions
  for each row execute function private.set_updated_at();

alter table public.fitness_training_plans enable row level security;
alter table public.fitness_scheduled_sessions enable row level security;
revoke all on public.fitness_training_plans, public.fitness_scheduled_sessions from anon, authenticated;
grant select on public.fitness_training_plans, public.fitness_scheduled_sessions to authenticated;
create policy fitness_training_plans_owner_read
  on public.fitness_training_plans for select to authenticated
  using (owner_id = (select auth.uid()) and (select private.has_feature_access('fitness.workout_tracking')));
create policy fitness_scheduled_sessions_owner_read
  on public.fitness_scheduled_sessions for select to authenticated
  using (owner_id = (select auth.uid()) and (select private.has_feature_access('fitness.workout_tracking')));

create or replace function public.create_fitness_training_plan(
  p_name text,
  p_goal text,
  p_level text,
  p_duration_minutes integer,
  p_weekdays smallint[],
  p_starts_on date,
  p_ends_on date,
  p_exercises jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  new_plan_id uuid;
begin
  if current_user_id is null or not private.has_feature_access('fitness.workout_tracking') then
    raise exception 'Fitness access required' using errcode = '42501';
  end if;
  if char_length(trim(coalesce(p_name, ''))) not between 1 and 80
    or p_goal not in ('strength', 'muscle', 'fat_loss', 'general')
    or p_level not in ('beginner', 'intermediate', 'advanced')
    or p_duration_minutes not between 1 and 600
    or not private.valid_fitness_weekdays(p_weekdays)
    or p_starts_on is null or p_ends_on is null
    or p_ends_on < p_starts_on or p_ends_on > p_starts_on + 365
    or not private.valid_fitness_routine_exercises(p_exercises) then
    raise exception 'Invalid fitness plan' using errcode = '23514';
  end if;

  insert into public.fitness_training_plans(
    owner_id, name, goal, level, duration_minutes, weekdays, starts_on, ends_on, exercises
  ) values (
    current_user_id, trim(p_name), p_goal, p_level, p_duration_minutes,
    p_weekdays, p_starts_on, p_ends_on, p_exercises
  ) returning id into new_plan_id;

  insert into public.fitness_scheduled_sessions(
    owner_id, plan_id, scheduled_on, title, duration_minutes, exercises
  )
  select current_user_id, new_plan_id, day::date, trim(p_name), p_duration_minutes, p_exercises
  from generate_series(p_starts_on::timestamp, p_ends_on::timestamp, interval '1 day') as day
  where extract(isodow from day)::smallint = any (p_weekdays);

  return new_plan_id;
end;
$$;

create or replace function public.start_fitness_scheduled_session(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not private.has_feature_access('fitness.workout_tracking') then
    raise exception 'Fitness access required' using errcode = '42501';
  end if;
  update public.fitness_scheduled_sessions
  set status = 'in_progress', started_at = coalesce(started_at, now())
  where id = p_session_id and owner_id = auth.uid() and status = 'scheduled';
  if not found then raise exception 'Scheduled session unavailable' using errcode = '42501'; end if;
end;
$$;

create or replace function public.skip_fitness_scheduled_session(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not private.has_feature_access('fitness.workout_tracking') then
    raise exception 'Fitness access required' using errcode = '42501';
  end if;
  update public.fitness_scheduled_sessions
  set status = 'skipped'
  where id = p_session_id and owner_id = auth.uid() and status in ('scheduled', 'in_progress');
  if not found then raise exception 'Scheduled session unavailable' using errcode = '42501'; end if;
end;
$$;

create or replace function public.reschedule_fitness_scheduled_session(p_session_id uuid, p_new_date date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not private.has_feature_access('fitness.workout_tracking') then
    raise exception 'Fitness access required' using errcode = '42501';
  end if;
  if p_new_date is null then raise exception 'Invalid date' using errcode = '23514'; end if;
  update public.fitness_scheduled_sessions
  set original_scheduled_on = coalesce(original_scheduled_on, scheduled_on),
      scheduled_on = p_new_date,
      status = 'scheduled',
      started_at = null
  where id = p_session_id and owner_id = auth.uid() and status in ('scheduled', 'in_progress');
  if not found then raise exception 'Scheduled session unavailable' using errcode = '42501'; end if;
end;
$$;

create or replace function public.update_future_fitness_scheduled_session(
  p_session_id uuid,
  p_today date,
  p_title text,
  p_duration_minutes integer,
  p_exercises jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not private.has_feature_access('fitness.workout_tracking') then
    raise exception 'Fitness access required' using errcode = '42501';
  end if;
  if p_today is null or char_length(trim(coalesce(p_title, ''))) not between 1 and 80
    or p_duration_minutes not between 1 and 600
    or not private.valid_fitness_routine_exercises(p_exercises) then
    raise exception 'Invalid session update' using errcode = '23514';
  end if;
  update public.fitness_scheduled_sessions
  set title = trim(p_title), duration_minutes = p_duration_minutes, exercises = p_exercises
  where id = p_session_id and owner_id = auth.uid()
    and scheduled_on >= p_today and status = 'scheduled';
  if not found then raise exception 'Only future scheduled sessions can be edited' using errcode = '42501'; end if;
end;
$$;

create or replace function public.complete_fitness_scheduled_session(
  p_session_id uuid,
  p_performed_on date,
  p_duration_minutes integer,
  p_exercises jsonb,
  p_notes text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  scheduled public.fitness_scheduled_sessions%rowtype;
  workout_id uuid;
begin
  if current_user_id is null or not private.has_feature_access('fitness.workout_tracking') then
    raise exception 'Fitness access required' using errcode = '42501';
  end if;
  select * into scheduled from public.fitness_scheduled_sessions
  where id = p_session_id and owner_id = current_user_id for update;
  if not found then raise exception 'Scheduled session unavailable' using errcode = '42501'; end if;
  if scheduled.status = 'completed' then return scheduled.workout_log_id; end if;
  if scheduled.status not in ('scheduled', 'in_progress') then
    raise exception 'Scheduled session is not completable' using errcode = '42501';
  end if;
  if p_performed_on is null or p_performed_on < scheduled.scheduled_on
    or p_duration_minutes not between 1 and 600
    or char_length(coalesce(p_notes, '')) > 500
    or not private.valid_fitness_routine_exercises(p_exercises) then
    raise exception 'Invalid completed workout' using errcode = '23514';
  end if;

  insert into public.workout_logs(owner_id, title, performed_on, duration_minutes, exercises, notes)
  values (current_user_id, scheduled.title, p_performed_on, p_duration_minutes, p_exercises, p_notes)
  returning id into workout_id;

  update public.fitness_scheduled_sessions
  set status = 'completed', started_at = coalesce(started_at, now()), workout_log_id = workout_id
  where id = scheduled.id;
  return workout_id;
end;
$$;

revoke all on function public.create_fitness_training_plan(text, text, text, integer, smallint[], date, date, jsonb) from public, anon;
revoke all on function public.start_fitness_scheduled_session(uuid) from public, anon;
revoke all on function public.skip_fitness_scheduled_session(uuid) from public, anon;
revoke all on function public.reschedule_fitness_scheduled_session(uuid, date) from public, anon;
revoke all on function public.update_future_fitness_scheduled_session(uuid, date, text, integer, jsonb) from public, anon;
revoke all on function public.complete_fitness_scheduled_session(uuid, date, integer, jsonb, text) from public, anon;
grant execute on function public.create_fitness_training_plan(text, text, text, integer, smallint[], date, date, jsonb) to authenticated;
grant execute on function public.start_fitness_scheduled_session(uuid) to authenticated;
grant execute on function public.skip_fitness_scheduled_session(uuid) to authenticated;
grant execute on function public.reschedule_fitness_scheduled_session(uuid, date) to authenticated;
grant execute on function public.update_future_fitness_scheduled_session(uuid, date, text, integer, jsonb) to authenticated;
grant execute on function public.complete_fitness_scheduled_session(uuid, date, integer, jsonb, text) to authenticated;

comment on table public.fitness_training_plans is 'Date-bounded recurring fitness schedules. Date keys are local calendar dates, not UTC timestamps.';
comment on table public.fitness_scheduled_sessions is 'Materialized, owner-scoped workout occurrences with immutable exercise snapshots and explicit completion links.';

