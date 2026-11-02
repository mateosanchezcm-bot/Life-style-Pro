create or replace function private.valid_fitness_routine_exercises(snapshot jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  exercise jsonb;
  sets_count numeric;
  reps_count numeric;
begin
  if jsonb_typeof(snapshot) is distinct from 'array' then
    return false;
  end if;
  if jsonb_array_length(snapshot) not between 1 and 40 then
    return false;
  end if;
  for exercise in select value from jsonb_array_elements(snapshot) loop
    if jsonb_typeof(exercise) is distinct from 'object'
      or jsonb_typeof(exercise -> 'name') is distinct from 'string'
      or char_length(trim(exercise ->> 'name')) not between 1 and 80
      or jsonb_typeof(exercise -> 'sets') is distinct from 'number'
      or jsonb_typeof(exercise -> 'reps') is distinct from 'number' then
      return false;
    end if;
    sets_count := (exercise ->> 'sets')::numeric;
    reps_count := (exercise ->> 'reps')::numeric;
    if sets_count not between 1 and 30 or sets_count <> trunc(sets_count)
      or reps_count not between 1 and 1000 or reps_count <> trunc(reps_count) then
      return false;
    end if;
    if exercise ? 'exerciseId' and (
      jsonb_typeof(exercise -> 'exerciseId') is distinct from 'string'
      or (exercise ->> 'exerciseId') !~ '^[a-z0-9-]{1,100}$'
    ) then
      return false;
    end if;
  end loop;
  return true;
end;
$$;
revoke all on function private.valid_fitness_routine_exercises(jsonb) from public, anon;
grant execute on function private.valid_fitness_routine_exercises(jsonb) to authenticated, service_role;

create table public.fitness_routines (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  exercises jsonb not null check (private.valid_fitness_routine_exercises(exercises)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index fitness_routines_owner_created_idx on public.fitness_routines(owner_id, created_at desc);
create trigger fitness_routines_set_updated_at before update on public.fitness_routines
for each row execute function private.set_updated_at();
alter table public.fitness_routines enable row level security;
revoke all on public.fitness_routines from anon, authenticated;
grant select, delete on public.fitness_routines to authenticated;
grant insert (owner_id, name, exercises), update (name, exercises)
  on public.fitness_routines to authenticated;
create policy fitness_routines_owner_access on public.fitness_routines for all to authenticated
using (owner_id = (select auth.uid()) and (select private.has_feature_access('fitness.workout_tracking')))
with check (owner_id = (select auth.uid()) and (select private.has_feature_access('fitness.workout_tracking')));
comment on table public.fitness_routines is 'Reusable user-owned routine templates. Completed workouts keep independent snapshots.';
