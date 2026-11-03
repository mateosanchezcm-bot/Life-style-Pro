begin;

select plan(25);
create temporary table body_test_ids(name text primary key, id uuid not null);
insert into body_test_ids values
  ('user_a', extensions.gen_random_uuid()),
  ('user_b', extensions.gen_random_uuid());
grant select, insert on body_test_ids to authenticated;

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
  name || '@body.test', 'not-a-real-password', now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  jsonb_build_object('display_name', name), now(), now()
from body_test_ids;

select is(
  (select public from storage.buckets where id = 'body-photos'), false,
  'progress photo bucket is private'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', (select id::text from body_test_ids where name = 'user_a'), true);

-- body_measurements: new composition columns and derived BMI
insert into public.body_measurements(owner_id, weight_kg, height_cm, body_fat_pct, muscle_mass_kg)
values ((select id from body_test_ids where name = 'user_a'), 80, 180, 18.5, 35.2);
select is((select bmi from public.body_measurements limit 1), 24.69::numeric, 'BMI is derived from weight and height');
select is((select body_fat_pct from public.body_measurements limit 1), 18.50::numeric, 'body fat is stored exactly');
select throws_ok(
  $$insert into public.body_measurements(owner_id, height_cm) values ((select id from body_test_ids where name = 'user_a'), 180)$$,
  '23514', null, 'height alone is not a measurement'
);
select throws_ok(
  $$update public.body_measurements set bmi = 10$$,
  '428C9', null, 'clients cannot write BMI'
);

-- body_metrics
insert into public.body_metrics(owner_id, visceral_fat_level, bmr_kcal, source)
values ((select id from body_test_ids where name = 'user_a'), 9, 1750, 'device');
select is((select bmr_kcal from public.body_metrics limit 1), 1750, 'user can save body metrics');
select throws_ok(
  $$insert into public.body_metrics(owner_id) values ((select id from body_test_ids where name = 'user_a'))$$,
  '23514', null, 'a body metrics row needs at least one indicator'
);

-- workout session + exercise_logs
insert into public.workout_logs(owner_id, title, exercises)
values ((select id from body_test_ids where name = 'user_a'), 'Fuerza', '[{"name":"Sentadilla","sets":2,"reps":5}]');
insert into public.exercise_logs(owner_id, workout_log_id, exercise_order, exercise_name, set_number, reps, weight_kg)
select (select id from body_test_ids where name = 'user_a'), id, 1, 'Sentadilla', s, 5, 100
from public.workout_logs, generate_series(1, 2) as s;
select is((select count(*)::int from public.exercise_logs), 2, 'user can log sets with load for a session');
select throws_ok(
  $$insert into public.exercise_logs(owner_id, workout_log_id, exercise_order, exercise_name, set_number, reps)
    select owner_id, workout_log_id, 1, 'Sentadilla', 1, 5 from public.exercise_logs limit 1$$,
  '23505', null, 'a set number is unique per exercise in a session'
);

-- fitness_goals
insert into public.fitness_goals(owner_id, goal_type, title, unit, start_value, target_value, target_date)
values ((select id from body_test_ids where name = 'user_a'), 'weight', 'Bajar a 75 kg', 'kg', 80, 75, current_date + 90);
select is((select count(*)::int from public.fitness_goals), 1, 'user can create a fitness goal');
select throws_ok(
  $$update public.fitness_goals set status = 'achieved'$$,
  '23514', null, 'an achieved goal needs an achieved date'
);
select throws_ok(
  $$insert into public.fitness_goals(owner_id, goal_type, title, unit, target_value, target_date)
    values ((select id from body_test_ids where name = 'user_a'), 'weight', 'Pasado', 'kg', 70, current_date - 1)$$,
  '23514', null, 'a goal cannot end before it starts'
);

-- body_photos metadata and storage objects
insert into public.body_photos(owner_id, storage_path)
values ((select id from body_test_ids where name = 'user_a'),
  (select id::text from body_test_ids where name = 'user_a') || '/frente.jpg');
select is((select count(*)::int from public.body_photos), 1, 'user can register a progress photo in their folder');
select throws_ok(
  $$insert into public.body_photos(owner_id, storage_path)
    values ((select id from body_test_ids where name = 'user_a'), (select id::text from body_test_ids where name = 'user_b') || '/x.jpg')$$,
  '23514', null, 'photo path must be inside the owner folder'
);
insert into storage.objects(bucket_id, name, owner_id)
values ('body-photos', (select id::text from body_test_ids where name = 'user_a') || '/frente.jpg',
  (select id::text from body_test_ids where name = 'user_a'));
select is((select count(*)::int from storage.objects where bucket_id = 'body-photos'), 1, 'owner can upload to their own folder');
select throws_ok(
  $$insert into storage.objects(bucket_id, name) values ('body-photos', (select id::text from body_test_ids where name = 'user_b') || '/x.jpg')$$,
  '42501', null, 'user cannot upload into another user folder'
);

-- user_b sees nothing and cannot write for user_a
select set_config('request.jwt.claim.sub', (select id::text from body_test_ids where name = 'user_b'), true);
select is(
  (select count(*)::int from public.body_measurements) + (select count(*)::int from public.body_metrics),
  0, 'another user cannot read body data'
);
select is((select count(*)::int from public.exercise_logs), 0, 'another user cannot read exercise logs');
select is(
  (select count(*)::int from public.body_photos) + (select count(*)::int from storage.objects where bucket_id = 'body-photos'),
  0, 'another user cannot read progress photos or their files'
);
select is((select count(*)::int from public.fitness_goals), 0, 'another user cannot read fitness goals');
select throws_ok(
  $$insert into public.body_metrics(owner_id, bmr_kcal) values ((select id from body_test_ids where name = 'user_a'), 1500)$$,
  '42501', null, 'another user cannot insert body metrics for the owner'
);
insert into public.workout_logs(owner_id, title)
values ((select id from body_test_ids where name = 'user_b'), 'B');
insert into body_test_ids select 'b_workout', id from public.workout_logs;
select set_config('request.jwt.claim.sub', (select id::text from body_test_ids where name = 'user_a'), true);
select throws_ok(
  $$insert into public.exercise_logs(owner_id, workout_log_id, exercise_order, exercise_name, set_number, reps)
    values ((select id from body_test_ids where name = 'user_a'),
      (select id from body_test_ids where name = 'b_workout'), 1, 'X', 1, 1)$$,
  '23503', null, 'sets cannot be attached to another user session'
);

-- deleting a session deletes its sets
delete from public.workout_logs where title = 'Fuerza';
select is((select count(*)::int from public.exercise_logs), 0, 'deleting a session deletes its sets');

reset role;
update public.feature_flags set is_enabled = false where key = 'fitness.workout_tracking';
set local role authenticated;
select set_config('request.jwt.claim.sub', (select id::text from body_test_ids where name = 'user_a'), true);
select is((select count(*)::int from public.body_photos), 0, 'disabling fitness hides progress photos');
select is((select count(*)::int from storage.objects where bucket_id = 'body-photos'), 0, 'disabling fitness hides photo files');

select * from finish();
rollback;
