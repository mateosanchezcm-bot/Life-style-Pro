begin;

select plan(4);
create temporary table reminder_ids(name text primary key, id uuid not null);
insert into reminder_ids values ('a', extensions.gen_random_uuid()), ('b', extensions.gen_random_uuid());
grant select on reminder_ids to authenticated;
insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
  name || '@reminders.test', 'not-a-real-password', now(),
  '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
from reminder_ids;

set local role authenticated;
select set_config('request.jwt.claim.sub', (select id::text from reminder_ids where name = 'a'), true);

select is(
  (select briefing_time from public.profiles where id = auth.uid()), '06:30'::time,
  'morning briefing defaults to 06:30'
);
update public.profiles set briefing_time = '05:45', event_reminder_minutes = 30 where id = auth.uid();
select is(
  (select event_reminder_minutes from public.profiles where id = auth.uid()), 30::smallint,
  'user can change reminder preferences'
);
select throws_ok(
  $$update public.profiles set event_reminder_minutes = 5000 where id = auth.uid()$$,
  '23514', null, 'reminder lead time is bounded'
);
select set_config('request.jwt.claim.sub', (select id::text from reminder_ids where name = 'b'), true);
update public.profiles set briefing_time = '04:00' where id = (select id from reminder_ids where name = 'a');
select set_config('request.jwt.claim.sub', (select id::text from reminder_ids where name = 'a'), true);
select is(
  (select briefing_time from public.profiles where id = auth.uid()), '05:45'::time,
  'another user cannot change these preferences'
);

select * from finish();
rollback;
