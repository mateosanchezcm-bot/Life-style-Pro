begin;

select plan(15);
create temporary table health_test_ids(name text primary key, id uuid not null);
insert into health_test_ids values
  ('user_a', extensions.gen_random_uuid()),
  ('user_b', extensions.gen_random_uuid()),
  ('owner', (select user_id from public.user_roles where role = 'owner' order by created_at limit 1));
grant select on health_test_ids to authenticated;
grant select on health_test_ids to service_role;

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
  name || '@health.test', 'not-a-real-password', now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  jsonb_build_object('display_name', name), now(), now()
from health_test_ids where name in ('user_a', 'user_b');
set local role authenticated;
select set_config('request.jwt.claim.sub', (select id::text from health_test_ids where name = 'user_a'), true);

select is((select count(*)::int from public.workout_logs), 0, 'fitness history starts empty');
insert into public.workout_logs(owner_id, title, exercises)
values ((select id from health_test_ids where name = 'user_a'), 'Fuerza', '[{"name":"Sentadilla","sets":3,"reps":10}]');
insert into public.nutrition_entries(owner_id, entry_type, meal_name, food_name, portion_grams,
  calories_kcal, protein_g, carbohydrates_g, fat_g, source)
values ((select id from health_test_ids where name = 'user_a'), 'meal', 'Almuerzo', 'Lentejas', 250, 290, 18, 48, 2, 'estimated');
select is((select count(*)::int from public.workout_logs), 1, 'user can save a workout');
select is((select exercises #>> '{0,name}' from public.workout_logs limit 1), 'Sentadilla', 'workout exercise snapshot is readable by its owner');
select is((select count(*)::int from public.nutrition_entries), 1, 'user can save a meal nutrition snapshot');
insert into public.fitness_routines(owner_id, name, exercises)
values ((select id from health_test_ids where name = 'user_a'), 'Fuerza A', '[{"name":"Sentadilla","sets":3,"reps":10}]');
select is((select count(*)::int from public.fitness_routines), 1, 'user can save a reusable fitness routine');
select throws_ok(
  $$insert into public.fitness_routines(owner_id, name, exercises) values ((select id from health_test_ids where name = 'user_a'), 'Inválida', '[{"name":"Sentadilla","sets":1.5,"reps":10}]')$$,
  '23514', null, 'database rejects invalid routine set counts'
);

select set_config('request.jwt.claim.sub', (select id::text from health_test_ids where name = 'user_b'), true);
select is((select count(*)::int from public.workout_logs), 0, 'another user cannot read workout history');
select is((select count(*)::int from public.nutrition_entries), 0, 'another user cannot read nutrition history');
select is((select count(*)::int from public.fitness_routines), 0, 'another user cannot read fitness routines');
select throws_ok(
  $$insert into public.fitness_routines(owner_id, name, exercises) values ((select id from health_test_ids where name = 'user_a'), 'Spoof', '[{"name":"Sentadilla","sets":3,"reps":10}]')$$,
  '42501', null, 'another user cannot create a routine for the owner'
);
select throws_ok(
  $$insert into public.workout_logs(owner_id, title) values ((select id from health_test_ids where name = 'user_a'), 'Spoof')$$,
  '42501', null, 'another user cannot insert a row for the owner'
);

select set_config('request.jwt.claim.sub', (select id::text from health_test_ids where name = 'owner'), true);
select is((select count(*)::int from public.workout_logs), 0, 'platform owner cannot read private health history');
select is((select count(*)::int from public.nutrition_entries), 0, 'platform owner cannot read private nutrition history');
select is((select count(*)::int from public.fitness_routines), 0, 'platform owner cannot read private fitness routines');

select set_config('request.jwt.claim.sub', (select id::text from health_test_ids where name = 'owner'), true);
update public.feature_flags set is_enabled = false where key = 'fitness.workout_tracking';
select set_config('request.jwt.claim.sub', (select id::text from health_test_ids where name = 'user_a'), true);
select is((select count(*)::int from public.workout_logs), 0, 'disabling the fitness feature hides its history');
select * from finish();
rollback;
