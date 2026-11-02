-- Private debt agreements and negotiable expenses. Debt payments update the
-- agreement atomically and are deliberately kept outside the expense ledger.
create unique index finance_transactions_owner_id_id_idx on public.finance_transactions (owner_id, id);

create table public.finance_debts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  direction text not null check (direction in ('i_owe', 'owed_to_me')),
  counterparty text not null check (length(btrim(counterparty)) between 1 and 100),
  original_minor numeric(20, 0) not null check (original_minor > 0),
  outstanding_minor numeric(20, 0) not null check (outstanding_minor >= 0),
  due_on date,
  installment_minor numeric(20, 0) check (installment_minor is null or installment_minor > 0),
  installment_frequency text check (installment_frequency in ('weekly', 'biweekly', 'monthly')),
  interest_bps integer check (interest_bps is null or interest_bps between 0 and 100000),
  notes text not null default '' check (length(notes) <= 500),
  agreement_status text not null default 'pending' check (agreement_status in ('pending', 'agreed', 'renegotiated', 'settled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, id),
  check ((installment_minor is null) = (installment_frequency is null)),
  check ((agreement_status = 'settled') = (outstanding_minor = 0))
);
create index finance_debts_owner_idx on public.finance_debts (owner_id, agreement_status, due_on);
create trigger finance_debts_set_updated_at before update on public.finance_debts
for each row execute function private.set_updated_at();

create table public.finance_debt_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  debt_id uuid not null,
  event_kind text not null check (event_kind in ('payment', 'settlement')),
  amount_minor numeric(20, 0) not null check (amount_minor > 0),
  idempotency_key uuid,
  occurred_on date not null,
  note text not null default '' check (length(note) <= 300),
  created_at timestamptz not null default now(),
  foreign key (owner_id, debt_id) references public.finance_debts (owner_id, id) on delete cascade,
  unique (owner_id, idempotency_key)
);
create index finance_debt_events_owner_debt_idx on public.finance_debt_events (owner_id, debt_id, occurred_on desc);

create table public.finance_negotiable_expenses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 100),
  provider text not null default '' check (length(provider) <= 100),
  current_minor numeric(20, 0) not null check (current_minor > 0),
  target_minor numeric(20, 0) check (target_minor is null or target_minor >= 0),
  negotiation_type text not null check (negotiation_type in ('reduce', 'discount', 'defer', 'installments', 'cancel')),
  due_on date,
  status text not null default 'review' check (status in ('review', 'negotiating', 'proposal_sent', 'agreed', 'rejected', 'cancelled')),
  next_action text not null default '' check (length(next_action) <= 200),
  follow_up_on date,
  notes text not null default '' check (length(notes) <= 500),
  confirmed_savings_minor numeric(20, 0) check (confirmed_savings_minor is null or confirmed_savings_minor >= 0),
  source_transaction_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, id),
  foreign key (owner_id, source_transaction_id) references public.finance_transactions (owner_id, id),
  unique (owner_id, source_transaction_id)
);
create index finance_negotiable_expenses_owner_idx on public.finance_negotiable_expenses (owner_id, status, follow_up_on);
create trigger finance_negotiable_expenses_set_updated_at before update on public.finance_negotiable_expenses
for each row execute function private.set_updated_at();

alter table public.finance_debts enable row level security;
alter table public.finance_debt_events enable row level security;
alter table public.finance_negotiable_expenses enable row level security;

revoke all on public.finance_debts, public.finance_debt_events, public.finance_negotiable_expenses from public, anon, authenticated;
grant select on public.finance_debts, public.finance_debt_events, public.finance_negotiable_expenses to authenticated;

create policy finance_debts_read_own on public.finance_debts for select to authenticated
using (owner_id = (select auth.uid()) and (select private.has_feature_access('finance.manual_transactions')));
create policy finance_debt_events_read_own on public.finance_debt_events for select to authenticated
using (owner_id = (select auth.uid()) and (select private.has_feature_access('finance.manual_transactions')));
create policy finance_negotiable_expenses_read_own on public.finance_negotiable_expenses for select to authenticated
using (owner_id = (select auth.uid()) and (select private.has_feature_access('finance.manual_transactions')));

create or replace function public.finance_create_debt(
  p_direction text, p_counterparty text, p_original_minor numeric,
  p_due_on date, p_installment_minor numeric, p_installment_frequency text,
  p_interest_bps integer, p_notes text, p_agreement_status text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare current_user_id uuid := (select auth.uid()); debt_id uuid;
begin
  if current_user_id is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if not private.has_feature_access('finance.manual_transactions') then raise exception 'Finance module is not enabled for this account' using errcode = '42501'; end if;
  if p_direction not in ('i_owe', 'owed_to_me') or p_counterparty is null or length(btrim(p_counterparty)) not between 1 and 100
    or p_original_minor is null or p_original_minor <= 0 or p_original_minor <> trunc(p_original_minor)
    or p_installment_minor is not null and (p_installment_minor <= 0 or p_installment_minor <> trunc(p_installment_minor))
    or (p_installment_minor is null) <> (p_installment_frequency is null)
    or p_installment_frequency is not null and p_installment_frequency not in ('weekly', 'biweekly', 'monthly')
    or p_interest_bps is not null and p_interest_bps not between 0 and 100000
    or p_agreement_status not in ('pending', 'agreed', 'renegotiated')
    or length(coalesce(p_notes, '')) > 500 then raise exception 'Invalid debt details' using errcode = '22023'; end if;
  insert into public.finance_debts (owner_id, direction, counterparty, original_minor, outstanding_minor, due_on, installment_minor, installment_frequency, interest_bps, notes, agreement_status)
  values (current_user_id, p_direction, btrim(p_counterparty), p_original_minor, p_original_minor, p_due_on, p_installment_minor, p_installment_frequency, p_interest_bps, coalesce(p_notes, ''), p_agreement_status)
  returning id into debt_id;
  return debt_id;
end; $$;

create or replace function public.finance_update_debt(
  p_debt_id uuid, p_counterparty text, p_due_on date,
  p_installment_minor numeric, p_installment_frequency text,
  p_interest_bps integer, p_notes text, p_agreement_status text
) returns void language plpgsql security definer set search_path = '' as $$
declare current_user_id uuid := (select auth.uid());
begin
  if current_user_id is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if not private.has_feature_access('finance.manual_transactions') then raise exception 'Finance module is not enabled for this account' using errcode = '42501'; end if;
  if p_counterparty is null or length(btrim(p_counterparty)) not between 1 and 100
    or p_installment_minor is not null and (p_installment_minor <= 0 or p_installment_minor <> trunc(p_installment_minor))
    or (p_installment_minor is null) <> (p_installment_frequency is null)
    or p_installment_frequency is not null and p_installment_frequency not in ('weekly', 'biweekly', 'monthly')
    or p_interest_bps is not null and p_interest_bps not between 0 and 100000
    or p_agreement_status not in ('pending', 'agreed', 'renegotiated')
    or length(coalesce(p_notes, '')) > 500 then raise exception 'Invalid debt details' using errcode = '22023'; end if;
  update public.finance_debts set counterparty = btrim(p_counterparty), due_on = p_due_on,
    installment_minor = p_installment_minor, installment_frequency = p_installment_frequency,
    interest_bps = p_interest_bps, notes = coalesce(p_notes, ''), agreement_status = p_agreement_status
  where id = p_debt_id and owner_id = current_user_id and agreement_status <> 'settled';
  if not found then raise exception 'Active debt not found' using errcode = '22023'; end if;
end; $$;

create or replace function public.finance_record_debt_payment(
  p_idempotency_key uuid, p_debt_id uuid, p_amount_minor numeric, p_occurred_on date, p_note text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare current_user_id uuid := (select auth.uid()); debt_row public.finance_debts%rowtype; existing public.finance_debt_events%rowtype; event_id uuid;
begin
  if current_user_id is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if not private.has_feature_access('finance.manual_transactions') then raise exception 'Finance module is not enabled for this account' using errcode = '42501'; end if;
  if p_idempotency_key is null or p_amount_minor is null or p_amount_minor <= 0 or p_amount_minor <> trunc(p_amount_minor) or p_occurred_on is null or length(coalesce(p_note, '')) > 300 then
    raise exception 'Invalid debt payment' using errcode = '22023'; end if;
  select * into existing from public.finance_debt_events where owner_id = current_user_id and idempotency_key = p_idempotency_key;
  if found then
    if existing.debt_id <> p_debt_id or existing.amount_minor <> p_amount_minor or existing.occurred_on <> p_occurred_on or existing.note <> coalesce(p_note, '') then
      raise exception 'Idempotency key was already used with different payment data' using errcode = '22023'; end if;
    return existing.id;
  end if;
  select * into debt_row from public.finance_debts where id = p_debt_id and owner_id = current_user_id for update;
  if not found or debt_row.agreement_status = 'settled' then raise exception 'Active debt not found' using errcode = '22023'; end if;
  if p_amount_minor > debt_row.outstanding_minor then raise exception 'Payment exceeds outstanding balance' using errcode = '22023'; end if;
  insert into public.finance_debt_events (owner_id, debt_id, event_kind, amount_minor, idempotency_key, occurred_on, note)
  values (current_user_id, p_debt_id, 'payment', p_amount_minor, p_idempotency_key, p_occurred_on, coalesce(p_note, '')) returning id into event_id;
  update public.finance_debts set outstanding_minor = outstanding_minor - p_amount_minor,
    agreement_status = case when outstanding_minor - p_amount_minor = 0 then 'settled' else agreement_status end
  where id = p_debt_id;
  return event_id;
end; $$;

create or replace function public.finance_settle_debt(p_debt_id uuid, p_occurred_on date, p_note text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare current_user_id uuid := (select auth.uid()); debt_row public.finance_debts%rowtype; event_id uuid;
begin
  if current_user_id is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if not private.has_feature_access('finance.manual_transactions') then raise exception 'Finance module is not enabled for this account' using errcode = '42501'; end if;
  select * into debt_row from public.finance_debts where id = p_debt_id and owner_id = current_user_id for update;
  if not found or debt_row.agreement_status = 'settled' then raise exception 'Active debt not found' using errcode = '22023'; end if;
  if p_occurred_on is null or length(coalesce(p_note, '')) > 300 then raise exception 'Invalid settlement' using errcode = '22023'; end if;
  insert into public.finance_debt_events (owner_id, debt_id, event_kind, amount_minor, occurred_on, note)
  values (current_user_id, p_debt_id, 'settlement', debt_row.outstanding_minor, p_occurred_on, coalesce(p_note, 'Saldo liquidado por acuerdo')) returning id into event_id;
  update public.finance_debts set outstanding_minor = 0, agreement_status = 'settled' where id = p_debt_id;
  return event_id;
end; $$;

create or replace function public.finance_upsert_negotiable_expense(
  p_id uuid, p_name text, p_provider text, p_current_minor numeric, p_target_minor numeric,
  p_negotiation_type text, p_due_on date, p_status text, p_next_action text,
  p_follow_up_on date, p_notes text, p_confirmed_savings_minor numeric, p_source_transaction_id uuid
) returns uuid language plpgsql security definer set search_path = '' as $$
declare current_user_id uuid := (select auth.uid()); record_id uuid;
begin
  if current_user_id is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if not private.has_feature_access('finance.manual_transactions') then raise exception 'Finance module is not enabled for this account' using errcode = '42501'; end if;
  if p_name is null or length(btrim(p_name)) not between 1 and 100 or length(coalesce(p_provider, '')) > 100
    or p_current_minor is null or p_current_minor <= 0 or p_current_minor <> trunc(p_current_minor)
    or p_target_minor is not null and (p_target_minor < 0 or p_target_minor <> trunc(p_target_minor))
    or p_negotiation_type not in ('reduce', 'discount', 'defer', 'installments', 'cancel')
    or p_status not in ('review', 'negotiating', 'proposal_sent', 'agreed', 'rejected', 'cancelled')
    or length(coalesce(p_next_action, '')) > 200 or length(coalesce(p_notes, '')) > 500
    or p_confirmed_savings_minor is not null and (p_confirmed_savings_minor < 0 or p_confirmed_savings_minor <> trunc(p_confirmed_savings_minor))
    or p_confirmed_savings_minor is not null and p_status <> 'agreed' then raise exception 'Invalid negotiable expense' using errcode = '22023'; end if;
  if p_source_transaction_id is not null and not exists (
    select 1 from public.finance_transactions where id = p_source_transaction_id and owner_id = current_user_id and kind = 'expense' and voided_at is null
  ) then raise exception 'Active expense transaction not found' using errcode = '22023'; end if;
  if p_id is null then
    insert into public.finance_negotiable_expenses (owner_id,name,provider,current_minor,target_minor,negotiation_type,due_on,status,next_action,follow_up_on,notes,confirmed_savings_minor,source_transaction_id)
    values (current_user_id,btrim(p_name),coalesce(p_provider,''),p_current_minor,p_target_minor,p_negotiation_type,p_due_on,p_status,coalesce(p_next_action,''),p_follow_up_on,coalesce(p_notes,''),p_confirmed_savings_minor,p_source_transaction_id)
    returning id into record_id;
  else
    update public.finance_negotiable_expenses set name=btrim(p_name),provider=coalesce(p_provider,''),current_minor=p_current_minor,target_minor=p_target_minor,negotiation_type=p_negotiation_type,due_on=p_due_on,status=p_status,next_action=coalesce(p_next_action,''),follow_up_on=p_follow_up_on,notes=coalesce(p_notes,''),confirmed_savings_minor=p_confirmed_savings_minor,source_transaction_id=p_source_transaction_id
    where id=p_id and owner_id=current_user_id returning id into record_id;
    if not found then raise exception 'Negotiable expense not found' using errcode = '22023'; end if;
  end if;
  return record_id;
end; $$;

create or replace function public.finance_list_debt_events(p_debt_id uuid)
returns setof public.finance_debt_events language sql stable security definer set search_path = '' as $$
  select event_row.* from public.finance_debt_events event_row
  where event_row.owner_id = (select auth.uid()) and event_row.debt_id = p_debt_id
    and private.has_feature_access('finance.manual_transactions')
    and exists (select 1 from public.finance_debts debt where debt.id = p_debt_id and debt.owner_id = (select auth.uid()))
  order by event_row.occurred_on desc, event_row.created_at desc
$$;

revoke all on function public.finance_create_debt(text,text,numeric,date,numeric,text,integer,text,text) from public, anon;
revoke all on function public.finance_update_debt(uuid,text,date,numeric,text,integer,text,text) from public, anon;
revoke all on function public.finance_record_debt_payment(uuid,uuid,numeric,date,text) from public, anon;
revoke all on function public.finance_settle_debt(uuid,date,text) from public, anon;
revoke all on function public.finance_upsert_negotiable_expense(uuid,text,text,numeric,numeric,text,date,text,text,date,text,numeric,uuid) from public, anon;
revoke all on function public.finance_list_debt_events(uuid) from public, anon;
grant execute on function public.finance_create_debt(text,text,numeric,date,numeric,text,integer,text,text) to authenticated;
grant execute on function public.finance_update_debt(uuid,text,date,numeric,text,integer,text,text) to authenticated;
grant execute on function public.finance_record_debt_payment(uuid,uuid,numeric,date,text) to authenticated;
grant execute on function public.finance_settle_debt(uuid,date,text) to authenticated;
grant execute on function public.finance_upsert_negotiable_expense(uuid,text,text,numeric,numeric,text,date,text,text,date,text,numeric,uuid) to authenticated;
grant execute on function public.finance_list_debt_events(uuid) to authenticated;
