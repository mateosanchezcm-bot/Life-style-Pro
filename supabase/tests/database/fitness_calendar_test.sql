begin;
select plan(15);

create temporary table fitness_calendar_ids (name text primary key, id uuid not null);
insert into fitness_calendar_ids values
  ('user_a', extensions.gen_random_uuid()),
  ('user_b', extensions.gen_random_uuid());
grant select, insert on fitness_calendar_ids to authenticated;

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
  name || '@calendar.test', 'not-a-real-password', now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  jsonb_build_object('display_name', name), now(), now()
from fitness_calendar_ids where name in ('user_a', 'user_b');

set local role authenticated;
select set_config('request.jwt.claim.sub', (select id::text from fitness_calendar_ids where name = 'user_a'), true);

insert into fitness_calendar_ids (name, id)
select 'plan', public.create_fitness_training_plan(
  'Fuerza A', 'strength', 'beginner', 45, array[1,3,5]::smallint[],
  date_trunc('week', current_date)::date, date_trunc('week', current_date)::date + 13,
  '[{"name":"Sentadilla","sets":3,"reps":10}]'::jsonb
);
select is((select count(*)::int from public.fitness_scheduled_sessions where plan_id = (select id from fitness_calendar_ids where name = 'plan')), 6, 'plan creates only the six selected weekdays across two weeks');
select is((select count(distinct scheduled_on)::int from public.fitness_scheduled_sessions where plan_id = (select id from fitness_calendar_ids where name = 'plan')), 6, 'plan does not duplicate a session date');
select ok(not exists (select 1 from public.fitness_scheduled_sessions where plan_id = (select id from fitness_calendar_ids where name = 'plan') and extract(isodow from scheduled_on)::int not in (1,3,5)), 'generated sessions follow the requested weekdays');
select is((select count(*)::int from public.fitness_scheduled_sessions), 6, 'owner can read their scheduled sessions');

insert into fitness_calendar_ids (name, id)
select 'session_1', id from public.fitness_scheduled_sessions where plan_id = (select id from fitness_calendar_ids where name = 'plan') order by scheduled_on limit 1;
insert into fitness_calendar_ids (name, id)
select 'session_2', id from public.fitness_scheduled_sessions where plan_id = (select id from fitness_calendar_ids where name = 'plan') order by scheduled_on offset 1 limit 1;
insert into fitness_calendar_ids (name, id)
select 'session_3', id from public.fitness_scheduled_sessions where plan_id = (select id from fitness_calendar_ids where name = 'plan') order by scheduled_on offset 2 limit 1;

select public.start_fitness_scheduled_session((select id from fitness_calendar_ids where name = 'session_1'));
select is((select status from public.fitness_scheduled_sessions where id = (select id from fitness_calendar_ids where name = 'session_1')), 'in_progress', 'owner can start a scheduled session');
select public.skip_fitness_scheduled_session((select id from fitness_calendar_ids where name = 'session_2'));
select is((select status from public.fitness_scheduled_sessions where id = (select id from fitness_calendar_ids where name = 'session_2')), 'skipped', 'owner can explicitly skip a session');
select public.reschedule_fitness_scheduled_session((select id from fitness_calendar_ids where name = 'session_3'), date_trunc('week', current_date)::date + 5);
select is((select original_scheduled_on from public.fitness_scheduled_sessions where id = (select id from fitness_calendar_ids where name = 'session_3')), date_trunc('week', current_date)::date + 4, 'rescheduling preserves the original local date');

insert into fitness_calendar_ids (name, id)
select 'workout', public.complete_fitness_scheduled_session(
  (select id from fitness_calendar_ids where name = 'session_1'), current_date, 45,
  '[{"name":"Sentadilla","sets":3,"reps":10}]'::jsonb, ''
);
select ok((select id is not null from fitness_calendar_ids where name = 'workout'), 'completion creates a real workout history row');
select is((select status from public.fitness_scheduled_sessions where id = (select id from fitness_calendar_ids where name = 'session_1')), 'completed', 'completed session transitions to completed state');
select is((select count(*)::int from public.workout_logs where id = (select id from fitness_calendar_ids where name = 'workout')), 1, 'completion links exactly one workout log');
select is(public.complete_fitness_scheduled_session(
  (select id from fitness_calendar_ids where name = 'session_1'), current_date, 45,
  '[{"name":"Sentadilla","sets":3,"reps":10}]'::jsonb, ''
), (select id from fitness_calendar_ids where name = 'workout'), 'retry returns the existing workout without duplicating history');

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', (select id::text from fitness_calendar_ids where name = 'user_b'), true);
select is((select count(*)::int from public.fitness_scheduled_sessions), 0, 'another user cannot read scheduled sessions');
select is((select count(*)::int from public.fitness_training_plans), 0, 'another user cannot read a training plan');
select throws_ok($$select public.start_fitness_scheduled_session((select id from fitness_calendar_ids where name = 'session_1'))$$,
  '42501', 'Scheduled session unavailable', 'another user cannot start another user session');
select throws_ok($$insert into public.fitness_scheduled_sessions (owner_id, plan_id, scheduled_on, title, duration_minutes, exercises)
  values ((select id from fitness_calendar_ids where name = 'user_a'), (select id from fitness_calendar_ids where name = 'plan'), current_date, 'No autorizado', 30, '[{"name":"Sentadilla","sets":3,"reps":10}]')$$,
  '42501', 'permission denied for table fitness_scheduled_sessions', 'clients cannot insert schedule rows directly');

select * from finish();
rollback;
