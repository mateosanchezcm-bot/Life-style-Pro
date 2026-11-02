begin;

select plan(27);

create temporary table finance_test_ids (name text primary key, id uuid not null);
insert into finance_test_ids values
  ('user_a', extensions.gen_random_uuid()),
  ('user_b', extensions.gen_random_uuid()),
  ('platform_owner', (select user_id from public.user_roles where role = 'owner' order by created_at limit 1)),
  ('expense_key', extensions.gen_random_uuid()),
  ('income_key', extensions.gen_random_uuid()),
  ('transfer_key', extensions.gen_random_uuid());
grant select, insert on finance_test_ids to authenticated;
grant select on finance_test_ids to service_role;

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
  name || '@finance.test', 'not-a-real-password', now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  jsonb_build_object('display_name', name), now(), now()
from finance_test_ids where name in ('user_a', 'user_b');

set local role service_role;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', (select id::text from finance_test_ids where name = 'user_a'), true);

select ok(public.finance_access_enabled(), 'finance access is enabled for the Free plan');
select is((select count(*)::int from public.finance_account_balances), 1, 'new user receives one default cash account');
select is((select count(*)::int from public.finance_categories), 11, 'new user receives starter income and expense categories');
insert into finance_test_ids (name, id)
select 'account_a', id from public.finance_account_balances where name = 'Efectivo';
insert into finance_test_ids (name, id)
select 'expense_category_a', id from public.finance_categories where slug = 'expense-food';

insert into finance_test_ids (name, id)
select 'expense', public.finance_create_transaction(
  (select id from finance_test_ids where name = 'expense_key'),
  'expense',
  (select id from public.finance_account_balances where owner_id = (select id from finance_test_ids where name = 'user_a') and name = 'Efectivo'),
  null,
  (select id from public.finance_categories where owner_id = (select id from finance_test_ids where name = 'user_a') and slug = 'expense-food'),
  1250,
  current_date,
  'Almuerzo'
);
select is((select amount_minor from public.finance_transaction_rows where id = (select id from finance_test_ids where name = 'expense')), '1250', 'expense stores exact integer minor units');
select is((select balance_minor::text from public.finance_account_balances where name = 'Efectivo'), '-1250', 'account balance derives from the ledger');

insert into finance_test_ids (name, id)
select 'income', public.finance_create_transaction(
  (select id from finance_test_ids where name = 'income_key'),
  'income',
  (select id from public.finance_account_balances where owner_id = (select id from finance_test_ids where name = 'user_a') and name = 'Efectivo'),
  null,
  (select id from public.finance_categories where owner_id = (select id from finance_test_ids where name = 'user_a') and slug = 'income-other'),
  5000,
  current_date,
  'Trabajo'
);

insert into public.finance_accounts (owner_id, name, account_type, opening_balance_minor)
values ((select id from finance_test_ids where name = 'user_a'), 'Banco', 'bank', 0);
insert into finance_test_ids (name, id)
select 'transfer', public.finance_create_transaction(
  (select id from finance_test_ids where name = 'transfer_key'),
  'transfer',
  (select id from public.finance_account_balances where owner_id = (select id from finance_test_ids where name = 'user_a') and name = 'Efectivo'),
  (select id from public.finance_account_balances where owner_id = (select id from finance_test_ids where name = 'user_a') and name = 'Banco'),
  null,
  2000,
  current_date,
  'Ahorro'
);
select is((select balance_minor::text from public.finance_account_balances where name = 'Efectivo'), '1750', 'transfer debits its source account exactly once');
select is((select balance_minor::text from public.finance_account_balances where name = 'Banco'), '2000', 'transfer credits its destination account exactly once');

insert into finance_test_ids (name, id)
select 'budget', public.finance_upsert_budget(
  (select id from public.finance_categories where owner_id = (select id from finance_test_ids where name = 'user_a') and slug = 'expense-food'),
  date_trunc('month', current_date)::date,
  10000
);

select is(public.finance_month_summary(date_trunc('month', current_date)::date) ->> 'income_minor', '5000', 'monthly report aggregates income exactly');
select is(public.finance_month_summary(date_trunc('month', current_date)::date) ->> 'expense_minor', '1250', 'monthly report aggregates expenses exactly');
select ok(
  public.finance_month_summary(date_trunc('month', current_date)::date) -> 'categories' @> jsonb_build_array(jsonb_build_object('name', 'Alimentación', 'budget_minor', '10000')),
  'monthly report includes per-category budget totals as exact strings'
);

select is(
  public.finance_create_transaction(
    (select id from finance_test_ids where name = 'expense_key'), 'expense',
    (select id from public.finance_account_balances where owner_id = (select id from finance_test_ids where name = 'user_a') and name = 'Efectivo'),
    null,
    (select id from public.finance_categories where owner_id = (select id from finance_test_ids where name = 'user_a') and slug = 'expense-food'),
    1250, current_date, 'Almuerzo'
  ),
  (select id from finance_test_ids where name = 'expense'),
  'retries with the same key and payload return the original entry'
);
select throws_ok(
  $$select public.finance_create_transaction(
    (select id from finance_test_ids where name = 'expense_key'), 'expense',
    (select id from public.finance_account_balances where owner_id = (select id from finance_test_ids where name = 'user_a') and name = 'Efectivo'),
    null,
    (select id from public.finance_categories where owner_id = (select id from finance_test_ids where name = 'user_a') and slug = 'expense-food'),
    1300, current_date, 'Almuerzo'
  )$$,
  '22023', 'Idempotency key was already used for a different transaction',
  'idempotency key cannot be reused with a different payload'
);
select throws_ok(
  $$insert into public.finance_transactions (owner_id, idempotency_key, kind, account_id, category_id, amount_minor, occurred_on)
    values ('00000000-0000-0000-0000-000000000001', extensions.gen_random_uuid(), 'expense',
      '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 10, current_date)$$,
  '42501', 'permission denied for table finance_transactions', 'authenticated clients cannot write the ledger table directly'
);
select throws_ok(
  $$select public.finance_create_transaction(
    extensions.gen_random_uuid(), 'expense',
    (select id from public.finance_account_balances where owner_id = (select id from finance_test_ids where name = 'user_a') and name = 'Efectivo'),
    null,
    (select id from public.finance_categories where owner_id = (select id from finance_test_ids where name = 'user_a') and slug = 'income-other'),
    100, current_date, ''
  )$$,
  '22023', 'Active category does not match transaction kind',
  'expense cannot use an income category'
);
select is(public.finance_void_transaction((select id from finance_test_ids where name = 'expense')), true, 'owner can void an entry to correct a mistake');
select is(public.finance_void_transaction((select id from finance_test_ids where name = 'expense')), true, 'void retries are idempotent');
select is((select balance_minor::text from public.finance_account_balances where name = 'Efectivo'), '3000', 'voiding an expense restores the exact account balance');

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', (select id::text from finance_test_ids where name = 'user_b'), true);
select is((select count(*)::int from public.finance_account_balances), 1, 'another user sees only their own default account');
select is((select count(*)::int from public.finance_transaction_rows), 0, 'another user cannot see the first user ledger');
select throws_ok(
  $$select public.finance_create_transaction(
    extensions.gen_random_uuid(), 'expense',
    (select id from finance_test_ids where name = 'account_a'), null,
    (select id from finance_test_ids where name = 'expense_category_a'),
    100, current_date, ''
  )$$,
  '22023', 'Active source account not found', 'another user cannot transact against the first user account'
);
select throws_ok(
  $$insert into public.finance_accounts (owner_id, name, account_type)
    values ((select id from finance_test_ids where name = 'user_a'), 'Robo', 'cash')$$,
  '42501', 'new row violates row-level security policy for table "finance_accounts"',
  'another user cannot create an account for someone else'
);
select throws_ok(
  $$select public.finance_upsert_budget(
    (select id from finance_test_ids where name = 'expense_category_a'),
    date_trunc('month', current_date)::date, 10000
  )$$,
  '22023', 'Active expense category not found', 'another user cannot budget against someone else category'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', (select id::text from finance_test_ids where name = 'platform_owner'), true);
select is((select count(*)::int from public.finance_account_balances), 1, 'platform owner cannot inspect a user financial account');
select is((select count(*)::int from public.finance_transaction_rows), 0, 'platform owner cannot inspect a user financial ledger');
update public.modules set is_enabled = false where key = 'finance';
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', (select id::text from finance_test_ids where name = 'user_a'), true);
select ok(not public.finance_access_enabled(), 'owner can revoke finance access through module controls');
select is((select count(*)::int from public.finance_account_balances), 0, 'RLS hides finance data when the module is disabled');
select throws_ok(
  $$select public.finance_create_transaction(
    extensions.gen_random_uuid(), 'expense',
    (select id from finance_test_ids where name = 'user_a'), null, null, 100, current_date, ''
  )$$,
  '42501', 'Finance module is not enabled for this account', 'RPC rejects writes after finance access is revoked'
);

select * from finish();
rollback;
