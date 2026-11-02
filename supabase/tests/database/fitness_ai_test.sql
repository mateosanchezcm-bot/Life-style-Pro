begin;

select plan(5);
create temporary table fitness_ai_test_users (id uuid primary key);
insert into fitness_ai_test_users values (extensions.gen_random_uuid()), (extensions.gen_random_uuid());
grant select on fitness_ai_test_users to authenticated;

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
  id::text || '@fitness-ai.test', 'not-a-real-password', now(),
  '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
from fitness_ai_test_users;

set local role authenticated;
select set_config('request.jwt.claim.sub', (select id::text from fitness_ai_test_users order by id asc limit 1), true);
select ok((select bool_and(public.consume_fitness_ai_request()) from generate_series(1, 10)), 'authenticated user can consume ten hourly recommendations');
select ok(not public.consume_fitness_ai_request(), 'eleventh recommendation is rejected');

update public.plan_entitlements
set limits = jsonb_set(limits, '{ai_requests_per_hour}', '2'::jsonb, true)
where module_key = 'fitness' and plan_id = (select id from public.plans where slug = 'pro');
update public.user_subscriptions
set plan_id = (select id from public.plans where slug = 'pro'),
    provider = 'manual', payment_verified = true
where user_id = (select id from fitness_ai_test_users order by id desc limit 1);
select set_config('request.jwt.claim.sub', (select id::text from fitness_ai_test_users order by id desc limit 1), true);
select ok((select bool_and(public.consume_fitness_ai_request()) from generate_series(1, 2)), 'Pro plan receives its configured quota');
select ok(not public.consume_fitness_ai_request(), 'request above the Pro plan quota is rejected');

reset role;
update public.feature_flags set is_enabled = false where key = 'fitness.ai_coach';
set local role authenticated;
select set_config('request.jwt.claim.sub', (select id::text from fitness_ai_test_users order by id desc limit 1), true);
select ok(not public.consume_fitness_ai_request(), 'disabled AI feature denies new requests');

select * from finish();
rollback;
