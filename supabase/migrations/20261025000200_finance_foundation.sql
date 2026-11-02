-- Personal finance v1: exact PEN ledger, account balances derived from entries, and private budgets.
update public.modules set is_enabled = true where key = 'finance';
update public.feature_flags set is_enabled = true where key = 'finance.manual_transactions';

create table public.finance_accounts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 50),
  account_type text not null check (account_type in ('cash', 'bank', 'savings', 'credit_card', 'other')),
  currency_code char(3) not null default 'PEN' check (currency_code = 'PEN'),
  opening_balance_minor numeric(20, 0) not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (owner_id, id),
  unique (owner_id, name)
);

create table public.finance_categories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  slug text not null default gen_random_uuid()::text,
  name text not null check (char_length(trim(name)) between 1 and 40),
  kind text not null check (kind in ('income', 'expense')),
  icon text not null default 'circle-outline',
  color text not null default '#E3F1E9' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  sort_order smallint not null default 0,
  is_system boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (owner_id, id),
  unique (owner_id, slug)
);

create unique index finance_categories_name_kind_idx
  on public.finance_categories (owner_id, kind, lower(name)) where archived_at is null;

create table public.finance_transactions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  idempotency_key uuid not null,
  kind text not null check (kind in ('income', 'expense', 'transfer')),
  account_id uuid not null,
  destination_account_id uuid,
  category_id uuid,
  amount_minor numeric(20, 0) not null check (amount_minor > 0),
  occurred_on date not null default current_date,
  note text not null default '' check (char_length(note) <= 160),
  voided_at timestamptz,
  created_at timestamptz not null default now(),
  unique (owner_id, idempotency_key),
  foreign key (owner_id, account_id) references public.finance_accounts (owner_id, id),
  foreign key (owner_id, destination_account_id) references public.finance_accounts (owner_id, id),
  foreign key (owner_id, category_id) references public.finance_categories (owner_id, id),
  check (
    (kind = 'transfer' and destination_account_id is not null and category_id is null and account_id <> destination_account_id)
    or (kind in ('income', 'expense') and destination_account_id is null and category_id is not null)
  )
);

create index finance_transactions_owner_date_idx
  on public.finance_transactions (owner_id, occurred_on desc, created_at desc);
create index finance_transactions_account_idx
  on public.finance_transactions (owner_id, account_id, occurred_on desc);
create index finance_transactions_category_idx
  on public.finance_transactions (owner_id, category_id, occurred_on desc)
  where voided_at is null;

create table public.finance_budgets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  category_id uuid not null,
  period_start date not null check (extract(day from period_start) = 1),
  amount_minor numeric(20, 0) not null check (amount_minor > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (owner_id, category_id) references public.finance_categories (owner_id, id),
  unique (owner_id, category_id, period_start)
);

create index finance_budgets_owner_period_idx on public.finance_budgets (owner_id, period_start);
create trigger finance_budgets_set_updated_at before update on public.finance_budgets
for each row execute function private.set_updated_at();

create or replace function private.seed_finance_defaults(target_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.finance_accounts (owner_id, name, account_type, currency_code)
  values (target_user, 'Efectivo', 'cash', 'PEN')
  on conflict (owner_id, name) do nothing;

  insert into public.finance_categories (owner_id, slug, name, kind, icon, color, sort_order, is_system)
  values
    (target_user, 'expense-food', 'Alimentación', 'expense', 'food-apple-outline', '#FBF0D9', 10, true),
    (target_user, 'expense-home', 'Hogar', 'expense', 'home-outline', '#E8EDF7', 20, true),
    (target_user, 'expense-transport', 'Transporte', 'expense', 'car-outline', '#E4F2E8', 30, true),
    (target_user, 'expense-health', 'Salud', 'expense', 'heart-pulse', '#F8E8E7', 40, true),
    (target_user, 'expense-shopping', 'Compras', 'expense', 'shopping-outline', '#F1E9F7', 50, true),
    (target_user, 'expense-services', 'Servicios', 'expense', 'lightning-bolt-outline', '#E8EDF7', 60, true),
    (target_user, 'expense-leisure', 'Ocio', 'expense', 'movie-open-outline', '#FBF0D9', 70, true),
    (target_user, 'expense-other', 'Otros gastos', 'expense', 'dots-horizontal-circle-outline', '#E3F1E9', 99, true),
    (target_user, 'income-salary', 'Sueldo', 'income', 'briefcase-outline', '#E4F2E8', 10, true),
    (target_user, 'income-business', 'Negocio', 'income', 'store-outline', '#E8EDF7', 20, true),
    (target_user, 'income-other', 'Otros ingresos', 'income', 'cash-plus', '#FBF0D9', 99, true)
  on conflict (owner_id, slug) do nothing;
end;
$$;

create or replace function private.handle_new_finance_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.seed_finance_defaults(new.id);
  return new;
end;
$$;

create trigger on_auth_user_finance_created after insert on auth.users
for each row execute function private.handle_new_finance_user();

do $$
declare existing_user record;
begin
  for existing_user in select id from auth.users loop
    perform private.seed_finance_defaults(existing_user.id);
  end loop;
end;
$$;

create or replace function public.finance_access_enabled()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select private.has_feature_access('finance.manual_transactions');
$$;

create or replace function public.finance_create_transaction(
  p_idempotency_key uuid,
  p_kind text,
  p_account_id uuid,
  p_destination_account_id uuid,
  p_category_id uuid,
  p_amount_minor numeric,
  p_occurred_on date,
  p_note text default ''
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  created_id uuid;
  existing public.finance_transactions%rowtype;
  safe_note text := coalesce(trim(p_note), '');
begin
  if current_user_id is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if not private.has_feature_access('finance.manual_transactions') then
    raise exception 'Finance module is not enabled for this account' using errcode = '42501';
  end if;
  if p_idempotency_key is null then raise exception 'Idempotency key required' using errcode = '22023'; end if;
  if p_kind not in ('income', 'expense', 'transfer') then raise exception 'Invalid transaction kind' using errcode = '22023'; end if;
  if p_amount_minor is null or p_amount_minor <= 0 or p_amount_minor <> trunc(p_amount_minor) then
    raise exception 'Amount must be a positive whole number of minor units' using errcode = '22023';
  end if;
  if p_occurred_on is null or char_length(safe_note) > 160 then raise exception 'Invalid transaction details' using errcode = '22023'; end if;
  if not exists (
    select 1 from public.finance_accounts
    where id = p_account_id and owner_id = current_user_id and archived_at is null
  ) then raise exception 'Active source account not found' using errcode = '22023'; end if;

  if p_kind = 'transfer' then
    if p_destination_account_id is null or p_destination_account_id = p_account_id or p_category_id is not null then
      raise exception 'Invalid transfer details' using errcode = '22023';
    end if;
    if not exists (
      select 1 from public.finance_accounts
      where id = p_destination_account_id and owner_id = current_user_id and archived_at is null
    ) then raise exception 'Active destination account not found' using errcode = '22023'; end if;
  else
    if p_destination_account_id is not null or not exists (
      select 1 from public.finance_categories
      where id = p_category_id and owner_id = current_user_id
        and kind = p_kind and archived_at is null
    ) then raise exception 'Active category does not match transaction kind' using errcode = '22023'; end if;
  end if;

  insert into public.finance_transactions (
    owner_id, idempotency_key, kind, account_id, destination_account_id,
    category_id, amount_minor, occurred_on, note
  ) values (
    current_user_id, p_idempotency_key, p_kind, p_account_id, p_destination_account_id,
    p_category_id, p_amount_minor, p_occurred_on, safe_note
  ) on conflict (owner_id, idempotency_key) do nothing returning id into created_id;

  if created_id is not null then return created_id; end if;

  select * into existing from public.finance_transactions
  where owner_id = current_user_id and idempotency_key = p_idempotency_key;
  if existing.kind is distinct from p_kind
    or existing.account_id is distinct from p_account_id
    or existing.destination_account_id is distinct from p_destination_account_id
    or existing.category_id is distinct from p_category_id
    or existing.amount_minor is distinct from p_amount_minor
    or existing.occurred_on is distinct from p_occurred_on
    or existing.note is distinct from safe_note then
    raise exception 'Idempotency key was already used for a different transaction' using errcode = '22023';
  end if;
  return existing.id;
end;
$$;

create or replace function public.finance_void_transaction(transaction_to_void uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  affected integer;
begin
  if current_user_id is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if not private.has_feature_access('finance.manual_transactions') then
    raise exception 'Finance module is not enabled for this account' using errcode = '42501';
  end if;
  update public.finance_transactions set voided_at = now()
  where id = transaction_to_void and owner_id = current_user_id and voided_at is null;
  get diagnostics affected = row_count;
  if affected = 1 then return true; end if;
  if exists (select 1 from public.finance_transactions where id = transaction_to_void and owner_id = current_user_id) then
    return true;
  end if;
  raise exception 'Transaction not found' using errcode = '22023';
end;
$$;

create or replace function public.finance_upsert_budget(
  p_category_id uuid,
  p_period_start date,
  p_amount_minor numeric
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  budget_id uuid;
begin
  if current_user_id is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if not private.has_feature_access('finance.manual_transactions') then
    raise exception 'Finance module is not enabled for this account' using errcode = '42501';
  end if;
  if p_period_start is null or extract(day from p_period_start) <> 1 then
    raise exception 'Budget period must start on day one' using errcode = '22023';
  end if;
  if p_amount_minor is null or p_amount_minor <= 0 or p_amount_minor <> trunc(p_amount_minor) then
    raise exception 'Budget amount must be a positive whole number of minor units' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.finance_categories
    where id = p_category_id and owner_id = current_user_id
      and kind = 'expense' and archived_at is null
  ) then raise exception 'Active expense category not found' using errcode = '22023'; end if;

  insert into public.finance_budgets (owner_id, category_id, period_start, amount_minor)
  values (current_user_id, p_category_id, p_period_start, p_amount_minor)
  on conflict (owner_id, category_id, period_start)
  do update set amount_minor = excluded.amount_minor
  returning id into budget_id;
  return budget_id;
end;
$$;

create or replace function public.finance_month_summary(month_to_summarize date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  month_end date;
  result jsonb;
begin
  if current_user_id is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if not private.has_feature_access('finance.manual_transactions') then
    raise exception 'Finance module is not enabled for this account' using errcode = '42501';
  end if;
  if month_to_summarize is null or extract(day from month_to_summarize) <> 1 then
    raise exception 'Month must start on day one' using errcode = '22023';
  end if;
  month_end := (month_to_summarize + interval '1 month')::date;

  with grouped as (
    select category.id as category_id, category.name, category.kind, category.icon,
      sum(transaction.amount_minor) as amount_minor, count(*)::int as transaction_count
    from public.finance_transactions transaction
    join public.finance_categories category
      on category.id = transaction.category_id and category.owner_id = transaction.owner_id
    where transaction.owner_id = current_user_id
      and transaction.voided_at is null
      and transaction.kind in ('income', 'expense')
      and transaction.occurred_on >= month_to_summarize
      and transaction.occurred_on < month_end
    group by category.id, category.name, category.kind, category.icon
  ), totals as (
    select
      coalesce(sum(amount_minor) filter (where kind = 'income'), 0)::numeric(20, 0) as income_minor,
      coalesce(sum(amount_minor) filter (where kind = 'expense'), 0)::numeric(20, 0) as expense_minor,
      coalesce(sum(transaction_count), 0)::int as transaction_count
    from grouped
  )
  select jsonb_build_object(
    'month_start', month_to_summarize,
    'income_minor', totals.income_minor::text,
    'expense_minor', totals.expense_minor::text,
    'transaction_count', totals.transaction_count,
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object(
        'category_id', grouped.category_id,
        'name', grouped.name,
      'kind', grouped.kind,
        'icon', grouped.icon,
        'amount_minor', grouped.amount_minor::text,
        'transaction_count', grouped.transaction_count,
        'budget_minor', coalesce(budget.amount_minor, 0)::text
      ) order by grouped.amount_minor desc)
      from grouped
      left join public.finance_budgets budget
        on budget.owner_id = current_user_id
        and budget.category_id = grouped.category_id
        and budget.period_start = month_to_summarize
    ), '[]'::jsonb)
  ) into result
  from totals;
  return result;
end;
$$;

create or replace function private.validate_finance_budget_category()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.finance_categories
    where id = new.category_id and owner_id = new.owner_id
      and kind = 'expense' and archived_at is null
  ) then raise exception 'Budget category must be an active expense category'; end if;
  return new;
end;
$$;

create trigger finance_budget_category_check before insert or update of owner_id, category_id
on public.finance_budgets for each row execute function private.validate_finance_budget_category();

create view public.finance_account_balances with (security_barrier = true) as
select account.id, account.owner_id, account.name, account.account_type,
  account.currency_code, account.opening_balance_minor::text as opening_balance_minor,
  account.archived_at, account.created_at,
  (account.opening_balance_minor + coalesce(sum(
    case
      when transaction.kind = 'income' and transaction.account_id = account.id then transaction.amount_minor
      when transaction.kind = 'expense' and transaction.account_id = account.id then -transaction.amount_minor
      when transaction.kind = 'transfer' and transaction.account_id = account.id then -transaction.amount_minor
      when transaction.kind = 'transfer' and transaction.destination_account_id = account.id then transaction.amount_minor
      else 0
    end
  ), 0))::numeric(20, 0)::text as balance_minor
from public.finance_accounts account
left join public.finance_transactions transaction
  on transaction.owner_id = account.owner_id
  and (transaction.account_id = account.id or transaction.destination_account_id = account.id)
  and transaction.voided_at is null
where account.owner_id = (select auth.uid())
  and (select private.has_feature_access('finance.manual_transactions'))
group by account.id;

create view public.finance_transaction_rows with (security_barrier = true) as
select id, owner_id, kind, account_id, destination_account_id, category_id,
  amount_minor::text as amount_minor, occurred_on, note, voided_at, created_at
from public.finance_transactions
where owner_id = (select auth.uid())
  and (select private.has_feature_access('finance.manual_transactions'));

create view public.finance_budget_rows with (security_barrier = true) as
select id, owner_id, category_id, period_start, amount_minor::text as amount_minor, created_at, updated_at
from public.finance_budgets
where owner_id = (select auth.uid())
  and (select private.has_feature_access('finance.manual_transactions'));

alter table public.finance_accounts enable row level security;
alter table public.finance_categories enable row level security;
alter table public.finance_transactions enable row level security;
alter table public.finance_budgets enable row level security;

revoke all on public.finance_accounts, public.finance_categories,
  public.finance_transactions, public.finance_budgets,
  public.finance_account_balances, public.finance_transaction_rows, public.finance_budget_rows
  from anon, authenticated;
grant select, delete on public.finance_categories to authenticated;
grant select on public.finance_account_balances, public.finance_transaction_rows,
  public.finance_budget_rows to authenticated;

grant insert (owner_id, name, account_type, currency_code, opening_balance_minor)
  on public.finance_accounts to authenticated;
grant update (name, account_type, archived_at) on public.finance_accounts to authenticated;
grant insert (owner_id, name, kind, icon, color, sort_order)
  on public.finance_categories to authenticated;
grant update (name, icon, color, sort_order, archived_at)
  on public.finance_categories to authenticated;

create policy finance_accounts_read_own on public.finance_accounts for select to authenticated
using (owner_id = (select auth.uid()) and (select private.has_feature_access('finance.manual_transactions')));
create policy finance_accounts_insert_own on public.finance_accounts for insert to authenticated
with check (owner_id = (select auth.uid()) and (select private.has_feature_access('finance.manual_transactions')));
create policy finance_accounts_update_own on public.finance_accounts for update to authenticated
using (owner_id = (select auth.uid()) and (select private.has_feature_access('finance.manual_transactions')))
with check (owner_id = (select auth.uid()) and (select private.has_feature_access('finance.manual_transactions')));

create policy finance_categories_read_own on public.finance_categories for select to authenticated
using (owner_id = (select auth.uid()) and (select private.has_feature_access('finance.manual_transactions')));
create policy finance_categories_insert_own on public.finance_categories for insert to authenticated
with check (owner_id = (select auth.uid()) and not is_system and (select private.has_feature_access('finance.manual_transactions')));
create policy finance_categories_update_custom on public.finance_categories for update to authenticated
using (owner_id = (select auth.uid()) and not is_system and (select private.has_feature_access('finance.manual_transactions')))
with check (owner_id = (select auth.uid()) and not is_system and (select private.has_feature_access('finance.manual_transactions')));
create policy finance_categories_delete_custom on public.finance_categories for delete to authenticated
using (owner_id = (select auth.uid()) and not is_system and (select private.has_feature_access('finance.manual_transactions')));

create policy finance_transactions_read_own on public.finance_transactions for select to authenticated
using (owner_id = (select auth.uid()) and (select private.has_feature_access('finance.manual_transactions')));

create policy finance_budgets_read_own on public.finance_budgets for select to authenticated
using (owner_id = (select auth.uid()) and (select private.has_feature_access('finance.manual_transactions')));
create policy finance_budgets_insert_own on public.finance_budgets for insert to authenticated
with check (owner_id = (select auth.uid()) and (select private.has_feature_access('finance.manual_transactions')));
create policy finance_budgets_update_own on public.finance_budgets for update to authenticated
using (owner_id = (select auth.uid()) and (select private.has_feature_access('finance.manual_transactions')))
with check (owner_id = (select auth.uid()) and (select private.has_feature_access('finance.manual_transactions')));
create policy finance_budgets_delete_own on public.finance_budgets for delete to authenticated
using (owner_id = (select auth.uid()) and (select private.has_feature_access('finance.manual_transactions')));

revoke all on function private.seed_finance_defaults(uuid) from public, anon, authenticated;
revoke all on function private.handle_new_finance_user() from public, anon, authenticated;
revoke all on function private.validate_finance_budget_category() from public, anon, authenticated;
revoke all on function public.finance_access_enabled() from public, anon;
revoke all on function public.finance_create_transaction(uuid, text, uuid, uuid, uuid, numeric, date, text) from public, anon;
revoke all on function public.finance_void_transaction(uuid) from public, anon;
revoke all on function public.finance_month_summary(date) from public, anon;
revoke all on function public.finance_upsert_budget(uuid, date, numeric) from public, anon;
grant execute on function public.finance_access_enabled() to authenticated;
grant execute on function public.finance_create_transaction(uuid, text, uuid, uuid, uuid, numeric, date, text) to authenticated;
grant execute on function public.finance_void_transaction(uuid) to authenticated;
grant execute on function public.finance_month_summary(date) to authenticated;
grant execute on function public.finance_upsert_budget(uuid, date, numeric) to authenticated;

comment on table public.finance_accounts is 'User-owned PEN accounts; balance is derived from opening balance and immutable transaction records.';
comment on table public.finance_categories is 'User-owned expense/income categories. System defaults cannot be edited or removed.';
comment on table public.finance_transactions is 'Append-only financial ledger. Corrections are represented by voiding an entry and recording a replacement.';
comment on table public.finance_budgets is 'Monthly per-category spending limits in PEN minor units.';
comment on view public.finance_account_balances is 'Exact string amounts and account balance, scoped to auth.uid() and finance entitlement.';
comment on view public.finance_transaction_rows is 'Exact string transaction amounts, scoped to auth.uid() and finance entitlement.';
comment on view public.finance_budget_rows is 'Exact string budget amounts, scoped to auth.uid() and finance entitlement.';
comment on function public.finance_create_transaction(uuid, text, uuid, uuid, uuid, numeric, date, text)
  is 'Atomically creates a user-owned exact-minor-unit ledger entry; same idempotency key and payload returns the original entry.';
