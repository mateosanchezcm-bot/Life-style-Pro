-- Harden retried/concurrent payments and cap confirmed savings at current cost.
create or replace function public.finance_record_debt_payment(
  p_idempotency_key uuid, p_debt_id uuid, p_amount_minor numeric, p_occurred_on date, p_note text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare current_user_id uuid := (select auth.uid()); debt_row public.finance_debts%rowtype; existing public.finance_debt_events%rowtype; event_id uuid;
begin
  if current_user_id is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if not private.has_feature_access('finance.manual_transactions') then raise exception 'Finance module is not enabled for this account' using errcode = '42501'; end if;
  if p_idempotency_key is null or p_amount_minor is null or p_amount_minor <= 0 or p_amount_minor <> trunc(p_amount_minor) or p_occurred_on is null or length(coalesce(p_note, '')) > 300 then
    raise exception 'Invalid debt payment' using errcode = '22023'; end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_idempotency_key::text, 0));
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
    or p_confirmed_savings_minor is not null and (p_confirmed_savings_minor < 0 or p_confirmed_savings_minor > p_current_minor or p_confirmed_savings_minor <> trunc(p_confirmed_savings_minor))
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

revoke all on function public.finance_record_debt_payment(uuid,uuid,numeric,date,text) from public, anon;
revoke all on function public.finance_upsert_negotiable_expense(uuid,text,text,numeric,numeric,text,date,text,text,date,text,numeric,uuid) from public, anon;
grant execute on function public.finance_record_debt_payment(uuid,uuid,numeric,date,text) to authenticated;
grant execute on function public.finance_upsert_negotiable_expense(uuid,text,text,numeric,numeric,text,date,text,text,date,text,numeric,uuid) to authenticated;
