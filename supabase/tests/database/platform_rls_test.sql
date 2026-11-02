begin;

select plan(14);

create temporary table test_ids (name text primary key, id uuid not null);
insert into test_ids values
  ('user_a', extensions.gen_random_uuid()),
  ('user_b', extensions.gen_random_uuid()),
  ('platform_owner', (select user_id from public.user_roles where role = 'owner' order by created_at limit 1));
grant select on test_ids to service_role;
grant select on test_ids to authenticated;

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
  name || '@example.test', 'not-a-real-password', now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  jsonb_build_object('display_name', name), now(), now()
from test_ids where name in ('user_a', 'user_b');

set local role service_role;
select throws_ok(
  $$select public.bootstrap_owner_once((select id from test_ids where name = 'user_a'))$$,
  'P0001', 'An owner is already configured', 'owner bootstrap rejects a second owner'
);
reset role;

select is((select count(*)::int from public.user_roles where role = 'owner'), 1, 'only one initial owner is assigned');
select set_config('request.jwt.claim.sub', (select id::text from test_ids where name = 'user_a'), true);
select ok(private.has_module_access('finance'), 'finance is available on the entitled Free plan after phase two rollout');

set local role authenticated;
select set_config('request.jwt.claim.sub', (select id::text from test_ids where name = 'user_a'), true);
select is((select count(*)::int from public.profiles), 1, 'ordinary user reads only own profile');
select is((select count(*)::int from public.profiles where id = (select id from test_ids where name = 'user_b')), 0, 'ordinary user cannot read another profile');
select is((select count(*)::int from public.user_roles where role = 'owner'), 0, 'ordinary user cannot discover owner roles');
with changed as (
  update public.profiles set display_name = 'Intruso'
  where id = (select id from test_ids where name = 'user_b')
  returning 1
)
select is((select count(*)::int from changed), 0, 'ordinary user cannot modify another profile');
select ok(private.has_module_access('fitness'), 'fitness access is enabled for the Free plan after phase three rollout');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', (select id::text from test_ids where name = 'platform_owner'), true);
select ok(private.has_admin_access(), 'owner has admin access');
select is((select count(*)::int from public.profiles where id in (
  (select id from test_ids where name in ('user_a', 'user_b', 'platform_owner'))
)), 3, 'owner can list the fixture profiles');
select is((select count(*)::int from public.user_roles where role = 'user'
  and user_id in (select id from test_ids where name in ('user_a', 'user_b'))),
  2, 'owner can inspect the fixture user roles');
update public.user_roles set role = 'admin', assigned_by = (select id from test_ids where name = 'platform_owner') where user_id = (select id from test_ids where name = 'user_a') and role = 'user';
select is((select count(*)::int from public.user_roles where user_id = (select id from test_ids where name = 'user_a') and role = 'admin'), 1, 'owner can assign an admin role');
update public.modules set is_enabled = true where key = 'finance';
select ok(exists(select 1 from public.audit_logs where target_type = 'modules' and target_id = 'finance'), 'owner module changes create audit entries');
select ok(private.has_module_access('finance'), 'free user receives module access after module activation');
reset role;

select * from finish();
rollback;
