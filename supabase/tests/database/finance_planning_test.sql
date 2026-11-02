begin;
select plan(27);

create temporary table finance_planning_ids (name text primary key, id uuid not null);
insert into finance_planning_ids values
  ('user_a', extensions.gen_random_uuid()),
  ('user_b', extensions.gen_random_uuid()),
  ('payment_key', extensions.gen_random_uuid()),
  ('expense_key', extensions.gen_random_uuid());
grant select, insert on finance_planning_ids to authenticated;

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
  name || '@planning.test', 'not-a-real-password', now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  jsonb_build_object('display_name', name), now(), now()
from finance_planning_ids where name in ('user_a', 'user_b');

set local role authenticated;
select set_config('request.jwt.claim.sub', (select id::text from finance_planning_ids where name = 'user_a'), true);

insert into finance_planning_ids (name, id)
select 'debt', public.finance_create_debt('i_owe', 'Hermano', 10000, current_date + 30, 2500, 'monthly', null, '', 'agreed');
select is((select count(*)::int from public.finance_debt_agreement_events where debt_id = (select id from finance_planning_ids where name = 'debt')), 1, 'creating a debt records its initial agreement snapshot');
select is((select original_minor::text from public.finance_debts where id = (select id from finance_planning_ids where name = 'debt')), '10000', 'debt saves the original amount in exact minor units');
select is((select outstanding_minor::text from public.finance_debts where id = (select id from finance_planning_ids where name = 'debt')), '10000', 'new debt starts with full outstanding amount');
insert into finance_planning_ids (name, id)
select 'payment', public.finance_record_debt_payment(
  (select id from finance_planning_ids where name = 'payment_key'),
  (select id from finance_planning_ids where name = 'debt'), 2500, current_date, 'Cuota'
);
select is((select outstanding_minor::text from public.finance_debts where id = (select id from finance_planning_ids where name = 'debt')), '7500', 'partial payment changes the balance atomically');
select public.finance_update_debt((select id from finance_planning_ids where name = 'debt'), 'Hermano', current_date + 35, 2500, 'monthly', null, 'Cuota renegociada', 'renegotiated');
select is((select count(*)::int from public.finance_debt_agreement_events where debt_id = (select id from finance_planning_ids where name = 'debt')), 2, 'changing agreement terms appends a new snapshot');
select is((select agreement_status from public.finance_debt_agreement_events where debt_id = (select id from finance_planning_ids where name = 'debt') order by recorded_at desc limit 1), 'renegotiated', 'agreement history preserves the updated state');
select is((select count(*)::int from public.finance_debt_events where debt_id = (select id from finance_planning_ids where name = 'debt') and event_kind = 'payment'), 1, 'payment is preserved in the event history');
select is(public.finance_record_debt_payment(
  (select id from finance_planning_ids where name = 'payment_key'),
  (select id from finance_planning_ids where name = 'debt'), 2500, current_date, 'Cuota'
), (select id from finance_planning_ids where name = 'payment'), 'same payment retry is idempotent');
select throws_ok($$select public.finance_record_debt_payment(
  (select id from finance_planning_ids where name = 'payment_key'),
  (select id from finance_planning_ids where name = 'debt'), 2000, current_date, 'Cuota'
)$$, '22023', 'Idempotency key was already used with different payment data', 'payment key cannot be reused for a different amount');
select throws_ok($$select public.finance_record_debt_payment(
  extensions.gen_random_uuid(), (select id from finance_planning_ids where name = 'debt'), 9000, current_date, ''
)$$, '22023', 'Payment exceeds outstanding balance', 'payment cannot exceed the outstanding balance');

insert into finance_planning_ids (name, id)
select 'negotiable', public.finance_upsert_negotiable_expense(
  null, 'Internet', 'Proveedor', 5000, 4000, 'reduce', null, 'review', 'Llamar', current_date + 3, '', null, null
);
select is((select (current_minor - target_minor)::text from public.finance_negotiable_expenses where id = (select id from finance_planning_ids where name = 'negotiable')), '1000', 'potential savings are stored as a target delta, not a budget change');
select is((select confirmed_savings_minor::text from public.finance_negotiable_expenses where id = (select id from finance_planning_ids where name = 'negotiable')), null, 'potential savings are not recorded as confirmed savings');
select throws_ok($$select public.finance_upsert_negotiable_expense(
  (select id from finance_planning_ids where name = 'negotiable'), 'Internet', 'Proveedor', 5000, 4000,
  'reduce', null, 'agreed', 'Confirmar tarifa', current_date, '', 6000, null
)$$, '22023', 'Invalid negotiable expense', 'confirmed savings cannot exceed the current expense');
insert into finance_planning_ids (name, id)
select 'expense_account', id from public.finance_account_balances where name = 'Efectivo';
insert into finance_planning_ids (name, id)
select 'expense_category', id from public.finance_categories where slug = 'expense-home';
insert into finance_planning_ids (name, id)
select 'expense_transaction', public.finance_create_transaction(
  (select id from finance_planning_ids where name = 'expense_key'), 'expense',
  (select id from finance_planning_ids where name = 'expense_account'), null,
  (select id from finance_planning_ids where name = 'expense_category'), 5000, current_date, 'Internet'
);
select is((select count(*)::int from public.finance_transaction_rows where id = (select id from finance_planning_ids where name = 'expense_transaction')), 1, 'existing expense remains a single ledger transaction');
select public.finance_upsert_negotiable_expense(
  (select id from finance_planning_ids where name = 'negotiable'), 'Internet', 'Proveedor', 5000, 4000,
  'reduce', null, 'review', 'Llamar', current_date + 3, '', null,
  (select id from finance_planning_ids where name = 'expense_transaction')
);
select is((select source_transaction_id from public.finance_negotiable_expenses where id = (select id from finance_planning_ids where name = 'negotiable')), (select id from finance_planning_ids where name = 'expense_transaction'), 'negotiable entry links the existing transaction rather than recreating it');
select is(public.finance_upsert_negotiable_expense(
  (select id from finance_planning_ids where name = 'negotiable'), 'Internet', 'Proveedor', 5000, 4000,
  'reduce', null, 'agreed', 'Llamar', current_date + 3, '', 1000,
  (select id from finance_planning_ids where name = 'expense_transaction')
), (select id from finance_planning_ids where name = 'negotiable'), 'editing negotiated terms updates the existing row');
select is((select confirmed_savings_minor::text from public.finance_negotiable_expenses where id = (select id from finance_planning_ids where name = 'negotiable')), '1000', 'confirmed savings remain distinct from the potential estimate');
select throws_ok($$select public.finance_upsert_negotiable_expense(
  null, 'Internet 2', 'Proveedor', 5000, 4000, 'reduce', null, 'review', 'Llamar', current_date + 3, '', null,
  (select id from finance_planning_ids where name = 'expense_transaction')
)$$, '23505', null, 'a source expense cannot be converted twice');
select ok(public.finance_settle_debt((select id from finance_planning_ids where name = 'debt'), current_date, 'Acuerdo final') is not null, 'confirmed settlement is recorded');
select is((select outstanding_minor::text from public.finance_debts where id = (select id from finance_planning_ids where name = 'debt')), '0', 'settlement closes the remaining balance');
select is((select agreement_status from public.finance_debt_agreement_events where debt_id = (select id from finance_planning_ids where name = 'debt') order by recorded_at desc limit 1), 'settled', 'settlement state is captured in agreement history');

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', (select id::text from finance_planning_ids where name = 'user_b'), true);
select is((select count(*)::int from public.finance_debts), 0, 'another user cannot read debts');
select is((select count(*)::int from public.finance_debt_events), 0, 'another user cannot read payment history');
select is((select count(*)::int from public.finance_debt_agreement_events), 0, 'another user cannot read agreement history');
select is((select count(*)::int from public.finance_negotiable_expenses), 0, 'another user cannot read negotiated expenses');
select throws_ok($$select public.finance_record_debt_payment(
  extensions.gen_random_uuid(), (select id from finance_planning_ids where name = 'debt'), 100, current_date, ''
)$$, '22023', 'Active debt not found', 'another user cannot apply payment to another user debt');
select throws_ok($$insert into public.finance_debts (owner_id, direction, counterparty, original_minor, outstanding_minor)
  values ((select id from finance_planning_ids where name = 'user_a'), 'i_owe', 'Intrusion', 100, 100)$$,
  '42501', 'permission denied for table finance_debts', 'clients cannot insert debts outside the validated RPC');
select * from finish();
rollback;
