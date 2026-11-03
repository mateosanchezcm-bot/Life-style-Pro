-- Body composition, detailed strength sets, progress photos and fitness goals.
--
-- Reuses existing Phase 3 tables instead of duplicating them:
--   * body_measurements  -> extended with body fat, muscle mass, height and derived BMI.
--   * workout_logs       -> remains the workout session table (one row per session).
--   * nutrition_entries  -> remains the calorie/macronutrient diary.
-- New tables: body_metrics, exercise_logs, body_photos, fitness_goals.
-- All rows are private to their owner and gated by the module feature flag;
-- platform owner/admin roles never grant access to personal health data.

-- body_measurements: weight, body fat, muscle mass and BMI -------------------

alter table public.body_measurements
  add column body_fat_pct numeric(5,2) check (body_fat_pct between 1 and 75),
  add column muscle_mass_kg numeric(6,2) check (muscle_mass_kg between 5 and 200),
  add column height_cm numeric(5,1) check (height_cm between 50 and 260),
  add column bmi numeric(5,2) generated always as (
    case when weight_kg is not null and height_cm is not null
      then round(weight_kg / ((height_cm / 100) * (height_cm / 100)), 2)
    end
  ) stored;

-- A row still needs at least one real measurement; height alone is not one.
alter table public.body_measurements drop constraint body_measurements_check;
alter table public.body_measurements add constraint body_measurements_has_measurement
  check (weight_kg is not null or waist_cm is not null
    or body_fat_pct is not null or muscle_mass_kg is not null);

alter table public.body_measurements add constraint body_measurements_owner_id_id_key
  unique (owner_id, id);

grant insert (owner_id, measured_on, weight_kg, waist_cm, body_fat_pct, muscle_mass_kg,
    height_cm, source, notes),
  update (measured_on, weight_kg, waist_cm, body_fat_pct, muscle_mass_kg, height_cm,
    source, notes)
  on public.body_measurements to authenticated;

comment on column public.body_measurements.body_fat_pct is 'Body fat percentage as reported by the user or a scale; an estimate, not a clinical measurement.';
comment on column public.body_measurements.bmi is 'Derived in PostgreSQL from weight_kg and height_cm of the same row; never written by clients.';

-- body_metrics: visceral fat, BMR and other indicators -----------------------

create table public.body_metrics (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  measured_on date not null default current_date,
  visceral_fat_level numeric(4,1) check (visceral_fat_level between 1 and 59),
  bmr_kcal integer check (bmr_kcal between 500 and 6000),
  body_water_pct numeric(5,2) check (body_water_pct between 20 and 80),
  bone_mass_kg numeric(4,2) check (bone_mass_kg between 0.5 and 10),
  metabolic_age smallint check (metabolic_age between 10 and 120),
  resting_heart_rate_bpm smallint check (resting_heart_rate_bpm between 25 and 220),
  source text not null default 'self_reported'
    check (source in ('self_reported', 'device', 'estimated')),
  notes text not null default '' check (char_length(notes) <= 300),
  created_at timestamptz not null default now(),
  constraint body_metrics_has_metric check (
    visceral_fat_level is not null or bmr_kcal is not null or body_water_pct is not null
    or bone_mass_kg is not null or metabolic_age is not null
    or resting_heart_rate_bpm is not null
  )
);
create index body_metrics_owner_date_idx on public.body_metrics(owner_id, measured_on desc);

-- exercise_logs: sets, reps and loads per workout session --------------------

create table public.exercise_logs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  workout_log_id uuid not null,
  exercise_order smallint not null check (exercise_order between 1 and 40),
  exercise_name text not null check (char_length(trim(exercise_name)) between 1 and 80),
  exercise_id text check (exercise_id ~ '^[a-z0-9-]{1,100}$'),
  set_number smallint not null check (set_number between 1 and 30),
  reps smallint not null check (reps between 1 and 1000),
  weight_kg numeric(6,2) check (weight_kg between 0 and 1000),
  rpe numeric(3,1) check (rpe between 1 and 10),
  is_warmup boolean not null default false,
  notes text not null default '' check (char_length(notes) <= 300),
  created_at timestamptz not null default now(),
  unique (workout_log_id, exercise_order, set_number),
  foreign key (owner_id, workout_log_id)
    references public.workout_logs(owner_id, id) on delete cascade
);
create index exercise_logs_owner_workout_idx on public.exercise_logs(owner_id, workout_log_id);
create index exercise_logs_owner_exercise_idx
  on public.exercise_logs(owner_id, exercise_id, created_at desc) where exercise_id is not null;

-- body_photos: private progress photos backed by a private Storage bucket ----

create table public.body_photos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  taken_on date not null default current_date,
  pose text not null default 'front' check (pose in ('front', 'side', 'back', 'other')),
  storage_path text not null unique,
  body_measurement_id uuid,
  notes text not null default '' check (char_length(notes) <= 300),
  created_at timestamptz not null default now(),
  -- Object key must live in the owner's folder: <owner_id>/<file name>.
  constraint body_photos_path_in_owner_folder
    check (storage_path ~ ('^' || owner_id::text || '/[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}$')),
  foreign key (owner_id, body_measurement_id)
    references public.body_measurements(owner_id, id) on delete set null (body_measurement_id)
);
create index body_photos_owner_date_idx on public.body_photos(owner_id, taken_on desc);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('body-photos', 'body-photos', false, 10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy body_photos_objects_owner_select on storage.objects for select to authenticated
using (bucket_id = 'body-photos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and (select private.has_feature_access('fitness.workout_tracking')));
create policy body_photos_objects_owner_insert on storage.objects for insert to authenticated
with check (bucket_id = 'body-photos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and (select private.has_feature_access('fitness.workout_tracking')));
create policy body_photos_objects_owner_update on storage.objects for update to authenticated
using (bucket_id = 'body-photos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and (select private.has_feature_access('fitness.workout_tracking')))
with check (bucket_id = 'body-photos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and (select private.has_feature_access('fitness.workout_tracking')));
create policy body_photos_objects_owner_delete on storage.objects for delete to authenticated
using (bucket_id = 'body-photos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and (select private.has_feature_access('fitness.workout_tracking')));

-- fitness_goals: targets and dates ------------------------------------------

create table public.fitness_goals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  goal_type text not null check (goal_type in (
    'weight', 'body_fat', 'muscle_mass', 'waist', 'strength',
    'workout_frequency', 'calories', 'custom')),
  title text not null check (char_length(trim(title)) between 1 and 80),
  unit text not null check (unit in ('kg', 'pct', 'cm', 'sessions_per_week', 'kcal', 'reps', 'other')),
  start_value numeric(10,2) check (start_value between -100000 and 100000),
  target_value numeric(10,2) not null check (target_value between -100000 and 100000),
  exercise_name text check (exercise_name is null or char_length(trim(exercise_name)) between 1 and 80),
  starts_on date not null default current_date,
  target_date date not null,
  status text not null default 'active' check (status in ('active', 'achieved', 'abandoned')),
  achieved_on date,
  notes text not null default '' check (char_length(notes) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fitness_goals_dates check (target_date >= starts_on and target_date <= starts_on + 3650),
  constraint fitness_goals_achieved check ((status = 'achieved') = (achieved_on is not null)),
  constraint fitness_goals_strength_exercise check (goal_type <> 'strength' or exercise_name is not null)
);
create index fitness_goals_owner_status_idx on public.fitness_goals(owner_id, status, target_date);
create trigger fitness_goals_set_updated_at before update on public.fitness_goals
  for each row execute function private.set_updated_at();

-- Privileges and RLS --------------------------------------------------------

alter table public.body_metrics enable row level security;
alter table public.exercise_logs enable row level security;
alter table public.body_photos enable row level security;
alter table public.fitness_goals enable row level security;

revoke all on public.body_metrics, public.exercise_logs, public.body_photos, public.fitness_goals
  from anon, authenticated;
grant select, delete on public.body_metrics, public.exercise_logs, public.body_photos,
  public.fitness_goals to authenticated;
grant insert (owner_id, measured_on, visceral_fat_level, bmr_kcal, body_water_pct, bone_mass_kg,
    metabolic_age, resting_heart_rate_bpm, source, notes),
  update (measured_on, visceral_fat_level, bmr_kcal, body_water_pct, bone_mass_kg,
    metabolic_age, resting_heart_rate_bpm, source, notes)
  on public.body_metrics to authenticated;
grant insert (owner_id, workout_log_id, exercise_order, exercise_name, exercise_id, set_number,
    reps, weight_kg, rpe, is_warmup, notes),
  update (exercise_order, exercise_name, exercise_id, set_number, reps, weight_kg, rpe,
    is_warmup, notes)
  on public.exercise_logs to authenticated;
grant insert (owner_id, taken_on, pose, storage_path, body_measurement_id, notes),
  update (taken_on, pose, body_measurement_id, notes)
  on public.body_photos to authenticated;
grant insert (owner_id, goal_type, title, unit, start_value, target_value, exercise_name,
    starts_on, target_date, status, achieved_on, notes),
  update (goal_type, title, unit, start_value, target_value, exercise_name, starts_on,
    target_date, status, achieved_on, notes)
  on public.fitness_goals to authenticated;

create policy body_metrics_owner_access on public.body_metrics for all to authenticated
using (owner_id = (select auth.uid()) and (select private.has_feature_access('fitness.workout_tracking')))
with check (owner_id = (select auth.uid()) and (select private.has_feature_access('fitness.workout_tracking')));
create policy exercise_logs_owner_access on public.exercise_logs for all to authenticated
using (owner_id = (select auth.uid()) and (select private.has_feature_access('fitness.workout_tracking')))
with check (owner_id = (select auth.uid()) and (select private.has_feature_access('fitness.workout_tracking')));
create policy body_photos_owner_access on public.body_photos for all to authenticated
using (owner_id = (select auth.uid()) and (select private.has_feature_access('fitness.workout_tracking')))
with check (owner_id = (select auth.uid()) and (select private.has_feature_access('fitness.workout_tracking')));
create policy fitness_goals_owner_access on public.fitness_goals for all to authenticated
using (owner_id = (select auth.uid()) and (select private.has_feature_access('fitness.workout_tracking')))
with check (owner_id = (select auth.uid()) and (select private.has_feature_access('fitness.workout_tracking')));

comment on table public.body_metrics is 'Private body composition indicators (visceral fat, BMR, body water, bone mass, metabolic age, resting HR). Device/scale values are estimates, not clinical results.';
comment on table public.exercise_logs is 'Private per-set detail (reps, load, RPE) for a workout_logs session; deleted with its session.';
comment on table public.body_photos is 'Metadata for private progress photos. Files live in the private body-photos Storage bucket under <owner_id>/; the app deletes the object before the row.';
comment on table public.fitness_goals is 'Private fitness goals with target value, unit and target date.';
