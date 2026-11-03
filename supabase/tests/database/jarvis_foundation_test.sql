begin;

select plan(16);
create temporary table jarvis_ids(name text primary key, id uuid not null);
insert into jarvis_ids values
  ('user_a', extensions.gen_random_uuid()),
  ('user_b', extensions.gen_random_uuid()),
  ('key_1', extensions.gen_random_uuid()),
  ('key_2', extensions.gen_random_uuid());
grant select on jarvis_ids to authenticated;

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
  name || '@jarvis.test', 'not-a-real-password', now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  jsonb_build_object('display_name', name), now(), now()
from jarvis_ids where name like 'user_%';

set local role authenticated;
select set_config('request.jwt.claim.sub', (select id::text from jarvis_ids where name = 'user_a'), true);

-- Events: idempotent creation, conflicts and no direct writes
select public.jarvis_create_event((select id from jarvis_ids where name = 'key_1'), 'Cita con Carlos',
  '2026-11-04 17:30-05', '2026-11-04 18:30-05', false, 'Oficina', array['Carlos']);
select public.jarvis_create_event((select id from jarvis_ids where name = 'key_1'), 'Cita con Carlos',
  '2026-11-04 17:30-05', '2026-11-04 18:30-05', false, 'Oficina', array['Carlos']);
select is((select count(*)::int from public.calendar_events), 1, 'repeating a command with the same key creates no duplicate');
select is((select timezone from public.calendar_events limit 1), 'America/Lima', 'event keeps the user time zone');
select throws_ok(
  $$select public.jarvis_create_event((select id from jarvis_ids where name = 'key_1'), 'Otra cosa',
    '2026-11-04 17:30-05', '2026-11-04 18:30-05')$$,
  '22023', null, 'a reused key with a different payload is rejected'
);
select is(
  (select count(*)::int from public.jarvis_event_conflicts('2026-11-04 18:00-05', '2026-11-04 19:00-05')),
  1, 'overlapping event is reported as a conflict'
);
select is(
  (select count(*)::int from public.jarvis_event_conflicts('2026-11-04 18:30-05', '2026-11-04 19:00-05')),
  0, 'back-to-back events do not conflict'
);
select throws_ok(
  $$insert into public.calendar_events(owner_id, idempotency_key, title, starts_at, ends_at, timezone)
    values (auth.uid(), gen_random_uuid(), 'x', now(), now(), 'UTC')$$,
  '42501', null, 'clients cannot insert events directly'
);
select throws_ok(
  $$select public.jarvis_create_event(gen_random_uuid(), 'Mal', '2026-11-04 18:00-05', '2026-11-04 17:00-05')$$,
  '23514', null, 'an event cannot end before it starts'
);

-- Tasks
select public.jarvis_create_task((select id from jarvis_ids where name = 'key_2'), 'Ir al gimnasio', 'high', '2026-11-04 18:30-05');
select is(
  public.jarvis_set_task_status((select id from public.jarvis_tasks limit 1), 'done'), true,
  'user can complete a task'
);
select isnt((select completed_at from public.jarvis_tasks limit 1), null, 'completion time is recorded');

-- Habits
select public.jarvis_create_habit('Leer 20 minutos', 5::smallint);
select is(public.jarvis_create_habit(' leer 20 MINUTOS ', 5::smallint), (select id from public.habits limit 1),
  'creating the same habit twice returns the existing one');
select public.jarvis_log_habit((select id from public.habits limit 1));
select public.jarvis_log_habit((select id from public.habits limit 1));
select is((select count(*)::int from public.habit_logs), 1, 'logging a habit twice on the same day is idempotent');
select throws_ok(
  $$select public.jarvis_log_habit((select id from public.habits limit 1), current_date + 5)$$,
  '22023', null, 'future days cannot be logged'
);

-- Briefing
select is(
  (public.jarvis_briefing()->'habits'->0->>'done_today')::boolean, true,
  'briefing reports today''s habit check-in'
);

-- Time zone preference
select throws_ok(
  $$update public.profiles set timezone = 'Mars/Olympus' where id = auth.uid()$$,
  '22023', null, 'unknown time zones are rejected'
);

-- Isolation: user B sees and changes nothing of user A
select set_config('request.jwt.claim.sub', (select id::text from jarvis_ids where name = 'user_b'), true);
select is(
  (select count(*)::int from public.calendar_events) + (select count(*)::int from public.jarvis_tasks)
    + (select count(*)::int from public.habits) + (select count(*)::int from public.habit_logs),
  0, 'another user cannot read JARVIS rows'
);
select throws_ok(
  $$select public.jarvis_cancel_event((select id from public.calendar_events limit 1))$$,
  '22023', null, 'another user cannot cancel the event'
);

select * from finish();
rollback;
