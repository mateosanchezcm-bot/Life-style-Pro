-- Phase 3: private workout, body measurement and nutrition logs.
-- Each entry is self-contained so historical values do not change when a user
-- edits a routine or food label later.

update public.modules set is_enabled = true where key in ('fitness', 'nutrition');
update public.plan_entitlements entitlement
set enabled = true
from public.plans plan
where entitlement.plan_id = plan.id and plan.slug = 'free'
  and entitlement.module_key in ('fitness', 'nutrition');
update public.feature_flags set is_enabled = true
where key in ('fitness.workout_tracking', 'nutrition.food_tracking');

create table public.workout_logs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 80),
  performed_on date not null default current_date,
  duration_minutes smallint check (duration_minutes between 1 and 600),
  exercises jsonb not null default '[]'::jsonb
    check (jsonb_typeof(exercises) = 'array' and jsonb_array_length(exercises) <= 40),
  notes text not null default '' check (char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  unique (owner_id, id),
  check (not jsonb_path_exists(exercises,
    '$[*] ? (@.name.type() != "string" || @.sets.type() != "number" || @.sets < 1 || @.sets > 30 || @.reps.type() != "number" || @.reps < 1 || @.reps > 1000)'))
);
create index workout_logs_owner_date_idx on public.workout_logs(owner_id, performed_on desc, created_at desc);

create table public.body_measurements (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  measured_on date not null default current_date,
  weight_kg numeric(6,2) check (weight_kg between 20 and 500),
  waist_cm numeric(6,2) check (waist_cm between 20 and 300),
  source text not null default 'self_reported' check (source in ('self_reported', 'device')),
  notes text not null default '' check (char_length(notes) <= 300),
  created_at timestamptz not null default now(),
  check (weight_kg is not null or waist_cm is not null)
);
create index body_measurements_owner_date_idx on public.body_measurements(owner_id, measured_on desc);

create table public.nutrition_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  entry_type text not null check (entry_type in ('meal', 'water')),
  consumed_at timestamptz not null default now(),
  meal_name text check (meal_name is null or char_length(trim(meal_name)) between 1 and 100),
  food_name text check (food_name is null or char_length(trim(food_name)) between 1 and 100),
  portion_grams numeric(8,2) check (portion_grams between 0.01 and 20000),
  calories_kcal numeric(9,2) check (calories_kcal between 0 and 100000),
  protein_g numeric(8,2) check (protein_g between 0 and 10000),
  carbohydrates_g numeric(8,2) check (carbohydrates_g between 0 and 10000),
  fat_g numeric(8,2) check (fat_g between 0 and 10000),
  fiber_g numeric(8,2) check (fiber_g between 0 and 10000),
  water_ml integer check (water_ml between 1 and 20000),
  source text not null default 'estimated' check (source in ('label', 'estimated', 'measured')),
  notes text not null default '' check (char_length(notes) <= 300),
  created_at timestamptz not null default now(),
  check (
    (entry_type = 'meal' and meal_name is not null and food_name is not null
      and portion_grams is not null and calories_kcal is not null
      and protein_g is not null and carbohydrates_g is not null and fat_g is not null
      and water_ml is null)
    or
    (entry_type = 'water' and water_ml is not null and meal_name is null
      and food_name is null and portion_grams is null and calories_kcal is null
      and protein_g is null and carbohydrates_g is null and fat_g is null and fiber_g is null)
  )
);
create index nutrition_entries_owner_date_idx on public.nutrition_entries(owner_id, consumed_at desc);

alter table public.workout_logs enable row level security;
alter table public.body_measurements enable row level security;
alter table public.nutrition_entries enable row level security;

revoke all on public.workout_logs, public.body_measurements, public.nutrition_entries from anon, authenticated;
grant select, delete on public.workout_logs, public.body_measurements, public.nutrition_entries to authenticated;
grant insert (owner_id, title, performed_on, duration_minutes, exercises, notes),
  update (title, performed_on, duration_minutes, exercises, notes)
  on public.workout_logs to authenticated;
grant insert (owner_id, measured_on, weight_kg, waist_cm, source, notes),
  update (measured_on, weight_kg, waist_cm, source, notes)
  on public.body_measurements to authenticated;
grant insert (owner_id, entry_type, consumed_at, meal_name, food_name, portion_grams,
  calories_kcal, protein_g, carbohydrates_g, fat_g, fiber_g, water_ml, source, notes),
  update (entry_type, consumed_at, meal_name, food_name, portion_grams, calories_kcal,
  protein_g, carbohydrates_g, fat_g, fiber_g, water_ml, source, notes)
  on public.nutrition_entries to authenticated;

create policy workout_logs_owner_access on public.workout_logs for all to authenticated
using (owner_id = (select auth.uid()) and (select private.has_feature_access('fitness.workout_tracking')))
with check (owner_id = (select auth.uid()) and (select private.has_feature_access('fitness.workout_tracking')));
create policy body_measurements_owner_access on public.body_measurements for all to authenticated
using (owner_id = (select auth.uid()) and (select private.has_feature_access('fitness.workout_tracking')))
with check (owner_id = (select auth.uid()) and (select private.has_feature_access('fitness.workout_tracking')));
create policy nutrition_entries_owner_access on public.nutrition_entries for all to authenticated
using (owner_id = (select auth.uid()) and (select private.has_feature_access('nutrition.food_tracking')))
with check (owner_id = (select auth.uid()) and (select private.has_feature_access('nutrition.food_tracking')));

comment on table public.workout_logs is 'Private user workout history. Exercise names, sets and reps are stored as a validated session snapshot.';
comment on column public.body_measurements.weight_kg is 'Exact decimal kilograms; self-reported/device provenance is retained.';
comment on table public.nutrition_entries is 'Private meal and water diary. Nutrition values are decimal snapshots with explicit provenance.';
