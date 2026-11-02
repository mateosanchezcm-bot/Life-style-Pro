alter table public.plan_entitlements
  add constraint plan_entitlements_fitness_ai_quota_check
  check (
    module_key <> 'fitness'
    or not (limits ? 'ai_requests_per_hour')
    or (
      jsonb_typeof(limits -> 'ai_requests_per_hour') = 'number'
      and limits ->> 'ai_requests_per_hour' ~ '^(0|[1-9][0-9]{0,2})$'
      and (limits ->> 'ai_requests_per_hour')::integer between 0 and 120
    )
  );

update public.plan_entitlements
set limits = limits || '{"ai_requests_per_hour":10}'::jsonb
where module_key = 'fitness' and not (limits ? 'ai_requests_per_hour');

alter table private.fitness_ai_usage
  drop constraint fitness_ai_usage_request_count_check,
  add constraint fitness_ai_usage_request_count_check check (request_count between 1 and 121);

create or replace function public.owner_update_plan(
  plan_to_update uuid,
  new_name text,
  new_is_active boolean,
  new_entitlements jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  entitlement record;
  requested_quota text;
begin
  if not private.is_owner() then raise exception 'Owner role required' using errcode = '42501'; end if;
  if char_length(trim(new_name)) not between 2 and 80 then raise exception 'Invalid plan name'; end if;
  if jsonb_typeof(new_entitlements) <> 'object' then raise exception 'Entitlements must be an object'; end if;
  if not exists (select 1 from public.plans where id = plan_to_update) then raise exception 'Plan not found'; end if;

  if new_entitlements ? 'fitness_ai_requests_per_hour' then
    requested_quota := new_entitlements ->> 'fitness_ai_requests_per_hour';
    if jsonb_typeof(new_entitlements -> 'fitness_ai_requests_per_hour') <> 'number'
      or requested_quota !~ '^(0|[1-9][0-9]{0,2})$'
      or requested_quota::integer not between 0 and 120 then
      raise exception 'Invalid fitness AI quota' using errcode = '22023';
    end if;
    update public.plan_entitlements
    set limits = jsonb_set(limits, '{ai_requests_per_hour}', to_jsonb(requested_quota::integer), true)
    where plan_id = plan_to_update and module_key = 'fitness';
    if not found then raise exception 'Fitness entitlement not found' using errcode = '22023'; end if;
  end if;

  update public.plans set name = trim(new_name), is_active = new_is_active where id = plan_to_update;
  for entitlement in
    select key, value from jsonb_each(new_entitlements)
    where key <> 'fitness_ai_requests_per_hour'
  loop
    if entitlement.key not in ('finance', 'fitness', 'nutrition', 'habits') or jsonb_typeof(entitlement.value) <> 'boolean' then
      raise exception 'Invalid module entitlement';
    end if;
    update public.plan_entitlements
      set enabled = (entitlement.value #>> '{}')::boolean
      where plan_id = plan_to_update and module_key = entitlement.key;
  end loop;
end;
$$;

create or replace function public.consume_fitness_ai_request()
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
  if current_user_id is null or not private.has_feature_access('fitness.ai_coach') then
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
    on entitlement.plan_id = plan.id and entitlement.module_key = 'fitness'
  where subscription.user_id = current_user_id
    and subscription.status in ('active', 'trialing')
    and (subscription.current_period_ends_at is null or subscription.current_period_ends_at > now())
    and (not plan.requires_payment or subscription.payment_verified)
    and plan.is_active
    and entitlement.enabled;

  if coalesce(request_limit, 0) <= 0 then return false; end if;

  insert into private.fitness_ai_usage(user_id, window_started_at, request_count)
  values (current_user_id, current_window, 1)
  on conflict (user_id) do update
    set window_started_at = excluded.window_started_at,
        request_count = case
          when private.fitness_ai_usage.window_started_at = excluded.window_started_at
            then least(private.fitness_ai_usage.request_count + 1, request_limit + 1)
          else 1
        end
  returning request_count into updated_count;

  return updated_count <= request_limit;
end;
$$;

comment on function public.consume_fitness_ai_request() is
  'Atomically enforces fitness AI entitlement and the authenticated user plan hourly quota (0–120).';
