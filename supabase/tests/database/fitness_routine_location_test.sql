begin;

select plan(3);
create temporary table routine_location_users (id uuid primary key);
insert into routine_location_users values (extensions.gen_random_uuid());
grant select on routine_location_users to authenticated;

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
  id::text || '@routine-location.test', 'not-a-real-password', now(),
  '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
from routine_location_users;

set local role authenticated;
select set_config('request.jwt.claim.sub', (select id::text from routine_location_users), true);

select lives_ok(
  $$insert into public.fitness_routines (owner_id, name, location, exercises)
    values (auth.uid(), 'Casa A', 'home', '[{"name":"Sentadilla","sets":3,"reps":12}]')$$,
  'user can save a home routine'
);
select throws_ok(
  $$insert into public.fitness_routines (owner_id, name, location, exercises)
    values (auth.uid(), 'Playa', 'beach', '[{"name":"Trote","sets":1,"reps":1}]')$$,
  '23514', null, 'unknown locations are rejected'
);
select lives_ok(
  $$insert into public.fitness_routines (owner_id, name, exercises)
    values (auth.uid(), 'Sin lugar', '[{"name":"Plancha","sets":3,"reps":1}]')$$,
  'location stays optional for existing flows'
);

select * from finish();
rollback;
