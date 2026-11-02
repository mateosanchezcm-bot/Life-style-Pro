-- Finance AI assistant: feature flag and per-plan hourly quota, mirroring fitness.ai_coach.
-- The assistant never writes finance data; it only proposes operations the user confirms through existing RPCs.
insert into public.feature_flags (key, description, module_key, is_enabled)
values ('finance.ai_assistant', 'Asistente financiero conversacional con IA (solo propuestas confirmables).', 'finance', true)
on conflict (key) do nothing;

alter table public.plan_entitlements
  add constraint plan_entitlements_finance_ai_quota_check
  check (
    module_key <> 'finance'
    or not (limits ? 'ai_requests_per_hour')
    or (
      jsonb_typeof(limits -> 'ai_requests_per_hour') = 'number'
      and limits ->> 'ai_requests_per_hour' ~ '^(0|[1-9][0-9]{0,2})$'
      and (limits ->> 'ai_requests_per_hour')::integer between 0 and 120
    )
  );

update public.plan_entitlements
set limits = limits || '{"ai_requests_per_hour":10}'::jsonb
where module_key = 'finance' and not (limits ? 'ai_requests_per_hour');

create table private.finance_ai_usage (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_started_at timestamptz not null,
  request_count integer not null check (request_count between 1 and 121)
);
revoke all on private.finance_ai_usage from public, anon, authenticated;

create or replace function public.consume_finance_ai_request()
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  request_limit integer;
  updated_count integer;
  current_window timestamptz := date_trunc('hour', now());
begin
  if current_user_id is null or not private.has_feature_access('finance.ai_assistant') then
    return false;
  end if;

  select case
    when entitlement.limits ->> 'ai_requests_per_hour' ~ '^(0|[1-9][0-9]{0,2})$'
      then (entitlement.limits ->> 'ai_requests_per_hour')::integer
    else 0
  end
  into request_limit
  from public.user_subscriptions subscription
  join public.plans plan on plan.id = subscription.plan_id
  join public.plan_entitlements entitlement
    on entitlement.plan_id = plan.id and entitlement.module_key = 'finance'
  where subscription.user_id = current_user_id
    and subscription.status in ('active', 'trialing')
    and (subscription.current_period_ends_at is null or subscription.current_period_ends_at > now())
    and (not plan.requires_payment or subscription.payment_verified)
    and plan.is_active
    and entitlement.enabled;

  if coalesce(request_limit, 0) <= 0 then return false; end if;

  insert into private.finance_ai_usage(user_id, window_started_at, request_count)
  values (current_user_id, current_window, 1)
  on conflict (user_id) do update
    set window_started_at = excluded.window_started_at,
        request_count = case
          when private.finance_ai_usage.window_started_at = excluded.window_started_at
            then least(private.finance_ai_usage.request_count + 1, request_limit + 1)
          else 1
        end
  returning request_count into updated_count;

  return updated_count <= request_limit;
end;
$$;

revoke all on function public.consume_finance_ai_request() from public, anon;
grant execute on function public.consume_finance_ai_request() to authenticated;

comment on function public.consume_finance_ai_request() is
  'Atomically enforces finance AI entitlement and the authenticated user plan hourly quota (0–120).';
