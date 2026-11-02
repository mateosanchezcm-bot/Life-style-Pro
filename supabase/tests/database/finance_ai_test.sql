begin;

select plan(5);
create temporary table finance_ai_test_users (id uuid primary key);
insert into finance_ai_test_users values (extensions.gen_random_uuid()), (extensions.gen_random_uuid());
grant select on finance_ai_test_users to authenticated;

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
  id::text || '@finance-ai.test', 'not-a-real-password', now(),
  '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
from finance_ai_test_users;

set local role anon;
select throws_ok('select public.consume_finance_ai_request()', '42501', null, 'anonymous callers cannot consume finance AI quota');

set local role authenticated;
select set_config('request.jwt.claim.sub', (select id::text from finance_ai_test_users order by id asc limit 1), true);
select ok((select bool_and(public.consume_finance_ai_request()) from generate_series(1, 10)), 'free plan receives ten hourly finance assistant requests');
select ok(not public.consume_finance_ai_request(), 'eleventh finance assistant request is rejected');

select set_config('request.jwt.claim.sub', (select id::text from finance_ai_test_users order by id desc limit 1), true);
select ok(public.consume_finance_ai_request(), 'quota windows are tracked per user');

reset role;
update public.feature_flags set is_enabled = false where key = 'finance.ai_assistant';
set local role authenticated;
select set_config('request.jwt.claim.sub', (select id::text from finance_ai_test_users order by id desc limit 1), true);
select ok(not public.consume_finance_ai_request(), 'disabled finance assistant flag denies new requests');

select * from finish();
rollback;
