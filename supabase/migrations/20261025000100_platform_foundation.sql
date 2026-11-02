create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

create type public.platform_role as enum ('user', 'admin', 'owner');
create type public.subscription_status as enum ('active', 'trialing', 'past_due', 'canceled');
create type public.subscription_provider as enum ('free', 'manual', 'apple', 'google', 'stripe');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  display_name text not null check (char_length(display_name) between 1 and 80),
  locale text not null default 'es-PE',
  currency char(3) not null default 'PEN',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_roles (
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.platform_role not null default 'user',
  assigned_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

create index user_roles_role_idx on public.user_roles (role, user_id);

create table public.modules (
  key text primary key check (key in ('finance', 'fitness', 'nutrition', 'habits')),
  name text not null,
  description text not null default '',
  is_enabled boolean not null default false,
  sort_order smallint not null default 0,
  updated_at timestamptz not null default now()
);

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null check (char_length(name) between 2 and 80),
  description text not null default '',
  is_active boolean not null default true,
  requires_payment boolean not null default false,
  price_minor bigint check (price_minor is null or price_minor >= 0),
  currency char(3) not null default 'PEN',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.plan_entitlements (
  plan_id uuid not null references public.plans (id) on delete cascade,
  module_key text not null references public.modules (key) on delete cascade,
  enabled boolean not null default false,
  limits jsonb not null default '{}'::jsonb check (jsonb_typeof(limits) = 'object'),
  updated_at timestamptz not null default now(),
  primary key (plan_id, module_key)
);

create table public.user_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  plan_id uuid not null references public.plans (id),
  status public.subscription_status not null default 'active',
  provider public.subscription_provider not null default 'free',
  payment_verified boolean not null default false,
  current_period_ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id)
);

create index user_subscriptions_plan_status_idx on public.user_subscriptions (plan_id, status);

create table public.feature_flags (
  key text primary key check (key ~ '^[a-z0-9._-]+$'),
  description text not null default '',
  module_key text references public.modules (key) on delete set null,
  is_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null,
  target_type text not null,
  target_id text,
  old_values jsonb,
  new_values jsonb,
  created_at timestamptz not null default now()
);

create index audit_logs_created_at_idx on public.audit_logs (created_at desc);
create index audit_logs_actor_created_idx on public.audit_logs (actor_id, created_at desc);

insert into public.modules (key, name, description, is_enabled, sort_order) values
  ('finance', 'Finanzas', 'Cuentas y registro manual de ingresos y gastos.', false, 1),
  ('fitness', 'Fitness', 'Rutinas y seguimiento del progreso físico.', false, 2),
  ('nutrition', 'Nutrición', 'Registro de alimentos y hábitos nutricionales.', false, 3),
  ('habits', 'Hábitos', 'Rutinas personales y seguimiento diario.', false, 4)
on conflict (key) do nothing;

insert into public.plans (slug, name, description, is_active, requires_payment, price_minor, currency) values
  ('free', 'Free', 'Acceso inicial a funciones gratuitas.', true, false, 0, 'PEN'),
  ('pro', 'Pro', 'Plan de pago; requiere verificación del proveedor antes de habilitarse.', true, true, null, 'PEN')
on conflict (slug) do nothing;

insert into public.plan_entitlements (plan_id, module_key, enabled)
select plans.id, modules.key,
  case when plans.slug = 'free' then modules.key = 'finance' else true end
from public.plans cross join public.modules
on conflict (plan_id, module_key) do nothing;

insert into public.feature_flags (key, description, module_key, is_enabled) values
  ('finance.manual_transactions', 'Registro manual de movimientos financieros.', 'finance', false),
  ('fitness.workout_tracking', 'Seguimiento de rutinas y progreso físico.', 'fitness', false),
  ('nutrition.food_tracking', 'Registro nutricional.', 'nutrition', false),
  ('habits.daily_tracking', 'Seguimiento de hábitos.', 'habits', false)
on conflict (key) do nothing;

create or replace function private.has_admin_access()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = (select auth.uid()) and role in ('admin', 'owner')
  );
$$;

create or replace function private.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = (select auth.uid()) and role = 'owner'
  );
$$;

create or replace function private.has_module_access(module_to_check text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_subscriptions subscription
    join public.plans plan on plan.id = subscription.plan_id
    join public.plan_entitlements entitlement on entitlement.plan_id = plan.id
    join public.modules module on module.key = entitlement.module_key
    where subscription.user_id = (select auth.uid())
      and subscription.status in ('active', 'trialing')
      and (subscription.current_period_ends_at is null or subscription.current_period_ends_at > now())
      and (not plan.requires_payment or subscription.payment_verified)
      and plan.is_active
      and entitlement.enabled
      and module.is_enabled
      and module.key = module_to_check
  );
$$;

create or replace function private.has_feature_access(feature_to_check text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.feature_flags flag
    where flag.key = feature_to_check
      and flag.is_enabled
      and (flag.module_key is null or private.has_module_access(flag.module_key))
  );
$$;

grant execute on function private.has_admin_access() to authenticated, service_role;
grant execute on function private.is_owner() to authenticated, service_role;
grant execute on function private.has_module_access(text) to authenticated, service_role;
grant execute on function private.has_feature_access(text) to authenticated, service_role;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_set_updated_at before update on public.profiles
for each row execute function private.set_updated_at();
create trigger modules_set_updated_at before update on public.modules
for each row execute function private.set_updated_at();
create trigger plans_set_updated_at before update on public.plans
for each row execute function private.set_updated_at();
create trigger plan_entitlements_set_updated_at before update on public.plan_entitlements
for each row execute function private.set_updated_at();
create trigger user_subscriptions_set_updated_at before update on public.user_subscriptions
for each row execute function private.set_updated_at();
create trigger feature_flags_set_updated_at before update on public.feature_flags
for each row execute function private.set_updated_at();

create or replace function private.log_admin_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_record jsonb;
  new_record jsonb;
  target_key text;
begin
  if tg_op <> 'INSERT' then old_record := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then new_record := to_jsonb(new); end if;
  target_key := coalesce(new_record ->> 'key', new_record ->> 'id', new_record ->> 'user_id', old_record ->> 'key', old_record ->> 'id', old_record ->> 'user_id');
  insert into public.audit_logs (actor_id, action, target_type, target_id, old_values, new_values)
  values (auth.uid(), lower(tg_op), tg_table_name, target_key, old_record, new_record);
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create trigger audit_user_roles after insert or update or delete on public.user_roles
for each row execute function private.log_admin_change();
create trigger audit_modules after insert or update or delete on public.modules
for each row execute function private.log_admin_change();
create trigger audit_plans after insert or update or delete on public.plans
for each row execute function private.log_admin_change();
create trigger audit_plan_entitlements after insert or update or delete on public.plan_entitlements
for each row execute function private.log_admin_change();
create trigger audit_feature_flags after insert or update or delete on public.feature_flags
for each row execute function private.log_admin_change();
create trigger audit_user_subscriptions after insert or update or delete on public.user_subscriptions
for each row execute function private.log_admin_change();

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  safe_name text;
  free_plan_id uuid;
begin
  safe_name := nullif(trim(new.raw_user_meta_data ->> 'display_name'), '');
  if safe_name is null then safe_name := split_part(new.email, '@', 1); end if;
  insert into public.profiles (id, email, display_name)
  values (new.id, lower(new.email), left(safe_name, 80));
  insert into public.user_roles (user_id, role) values (new.id, 'user');
  select id into free_plan_id from public.plans where slug = 'free' and is_active;
  if free_plan_id is not null then
    insert into public.user_subscriptions (user_id, plan_id, status, provider, payment_verified)
    values (new.id, free_plan_id, 'active', 'free', true);
  end if;
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function private.handle_new_user();

create or replace function public.bootstrap_owner_once(target_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('life-style-pro-owner-bootstrap'));
  if not exists (select 1 from auth.users where id = target_user) then
    raise exception 'The requested auth user does not exist';
  end if;
  if exists (select 1 from public.user_roles where role = 'owner') then
    raise exception 'An owner is already configured';
  end if;
  insert into public.user_roles (user_id, role) values (target_user, 'owner');
end;
$$;

revoke all on function public.bootstrap_owner_once(uuid) from public, anon, authenticated;
grant execute on function public.bootstrap_owner_once(uuid) to service_role;

create or replace function public.owner_set_user_role(target_user uuid, new_role public.platform_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_owner() then raise exception 'Owner role required' using errcode = '42501'; end if;
  if new_role not in ('user', 'admin') then raise exception 'Only user/admin assignment is allowed'; end if;
  if not exists (select 1 from auth.users where id = target_user) then raise exception 'User not found'; end if;
  if exists (select 1 from public.user_roles where user_id = target_user and role = 'owner') then
    raise exception 'Owner role is managed only through the secure bootstrap process';
  end if;
  delete from public.user_roles where user_id = target_user and role in ('user', 'admin');
  insert into public.user_roles (user_id, role, assigned_by) values (target_user, new_role, auth.uid());
end;
$$;

revoke all on function public.owner_set_user_role(uuid, public.platform_role) from public, anon;
grant execute on function public.owner_set_user_role(uuid, public.platform_role) to authenticated;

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
begin
  if not private.is_owner() then raise exception 'Owner role required' using errcode = '42501'; end if;
  if char_length(trim(new_name)) not between 2 and 80 then raise exception 'Invalid plan name'; end if;
  if jsonb_typeof(new_entitlements) <> 'object' then raise exception 'Entitlements must be an object'; end if;
  if not exists (select 1 from public.plans where id = plan_to_update) then raise exception 'Plan not found'; end if;
  update public.plans set name = trim(new_name), is_active = new_is_active where id = plan_to_update;
  for entitlement in select key, value from jsonb_each(new_entitlements) loop
    if entitlement.key not in ('finance', 'fitness', 'nutrition', 'habits') or jsonb_typeof(entitlement.value) <> 'boolean' then
      raise exception 'Invalid module entitlement';
    end if;
    update public.plan_entitlements
      set enabled = (entitlement.value #>> '{}')::boolean
      where plan_id = plan_to_update and module_key = entitlement.key;
  end loop;
end;
$$;

revoke all on function public.owner_update_plan(uuid, text, boolean, jsonb) from public, anon;
grant execute on function public.owner_update_plan(uuid, text, boolean, jsonb) to authenticated;

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.modules enable row level security;
alter table public.plans enable row level security;
alter table public.plan_entitlements enable row level security;
alter table public.user_subscriptions enable row level security;
alter table public.feature_flags enable row level security;
alter table public.audit_logs enable row level security;

revoke all on public.profiles, public.user_roles, public.modules, public.plans,
  public.plan_entitlements, public.user_subscriptions, public.feature_flags,
  public.audit_logs from anon, authenticated;
grant select on public.profiles, public.user_roles, public.modules, public.plans,
  public.plan_entitlements, public.user_subscriptions, public.feature_flags,
  public.audit_logs to authenticated;
grant update (display_name, locale, currency) on public.profiles to authenticated;
grant insert, update, delete on public.modules, public.plans,
  public.plan_entitlements, public.feature_flags, public.user_roles to authenticated;

create policy profiles_read_self_or_admin on public.profiles for select to authenticated
using (id = (select auth.uid()) or (select private.has_admin_access()));
create policy profiles_update_self on public.profiles for update to authenticated
using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy user_roles_read_self_or_admin on public.user_roles for select to authenticated
using (user_id = (select auth.uid()) or (select private.has_admin_access()));
create policy user_roles_owner_manage on public.user_roles for all to authenticated
using ((select private.is_owner())) with check ((select private.is_owner()));

create policy modules_read_authenticated on public.modules for select to authenticated using (true);
create policy modules_owner_manage on public.modules for all to authenticated
using ((select private.is_owner())) with check ((select private.is_owner()));

create policy plans_read_active_or_admin on public.plans for select to authenticated
using (is_active or (select private.has_admin_access()));
create policy plans_owner_manage on public.plans for all to authenticated
using ((select private.is_owner())) with check ((select private.is_owner()));

create policy entitlements_read_current_plan_or_admin on public.plan_entitlements for select to authenticated
using (
  exists (select 1 from public.user_subscriptions s where s.user_id = (select auth.uid()) and s.plan_id = public.plan_entitlements.plan_id)
  or (select private.has_admin_access())
);
create policy entitlements_owner_manage on public.plan_entitlements for all to authenticated
using ((select private.is_owner())) with check ((select private.is_owner()));

create policy subscriptions_read_self_or_admin on public.user_subscriptions for select to authenticated
using (user_id = (select auth.uid()) or (select private.has_admin_access()));

create policy feature_flags_read_enabled_or_admin on public.feature_flags for select to authenticated
using (is_enabled or (select private.has_admin_access()));
create policy feature_flags_owner_manage on public.feature_flags for all to authenticated
using ((select private.is_owner())) with check ((select private.is_owner()));

create policy audit_logs_admin_read on public.audit_logs for select to authenticated
using ((select private.has_admin_access()));

comment on table public.profiles is 'User-owned account profile. Email is managed by Auth and not writable through the client API.';
comment on table public.user_roles is 'Privileged platform roles; owner bootstrap is server-only and regular role changes are owner-controlled.';
comment on table public.audit_logs is 'Append-only administrative audit trail written by database triggers.';
comment on function public.bootstrap_owner_once(uuid) is 'One-time owner bootstrap. Executable only by service_role; fails after the first owner exists.';
