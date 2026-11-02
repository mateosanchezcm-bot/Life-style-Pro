create table public.finance_debt_agreement_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  debt_id uuid not null,
  action text not null check (action in ('created', 'updated')),
  counterparty text not null,
  due_on date,
  installment_minor numeric(20, 0),
  installment_frequency text,
  interest_bps integer,
  agreement_status text not null check (agreement_status in ('pending', 'agreed', 'renegotiated')),
  notes text not null,
  recorded_at timestamptz not null default clock_timestamp(),
  foreign key (owner_id, debt_id) references public.finance_debts (owner_id, id) on delete cascade
);
create index finance_debt_agreement_events_owner_debt_idx
  on public.finance_debt_agreement_events (owner_id, debt_id, recorded_at desc);
alter table public.finance_debt_agreement_events enable row level security;
revoke all on public.finance_debt_agreement_events from public, anon, authenticated;
grant select on public.finance_debt_agreement_events to authenticated;
create policy finance_debt_agreement_events_read_own on public.finance_debt_agreement_events for select to authenticated
using (owner_id = (select auth.uid()) and (select private.has_feature_access('finance.manual_transactions')));

create or replace function private.record_finance_debt_agreement()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.finance_debt_agreement_events (
    owner_id, debt_id, action, counterparty, due_on, installment_minor,
    installment_frequency, interest_bps, agreement_status, notes
  ) values (
    new.owner_id, new.id, case when tg_op = 'INSERT' then 'created' else 'updated' end,
    new.counterparty, new.due_on, new.installment_minor, new.installment_frequency,
    new.interest_bps, new.agreement_status, new.notes
  );
  return new;
end; $$;
revoke all on function private.record_finance_debt_agreement() from public, anon, authenticated;
create trigger finance_debt_agreement_history_insert after insert on public.finance_debts
for each row execute function private.record_finance_debt_agreement();
create trigger finance_debt_agreement_history_update after update of counterparty, due_on, installment_minor,
  installment_frequency, interest_bps, agreement_status, notes on public.finance_debts
for each row when (
  old.counterparty is distinct from new.counterparty or old.due_on is distinct from new.due_on or
  old.installment_minor is distinct from new.installment_minor or old.installment_frequency is distinct from new.installment_frequency or
  old.interest_bps is distinct from new.interest_bps or old.agreement_status is distinct from new.agreement_status or
  old.notes is distinct from new.notes
) execute function private.record_finance_debt_agreement();
