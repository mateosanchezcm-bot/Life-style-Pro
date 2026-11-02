-- LIFE STYLE PRO — esquema inicial
-- Reglas: RLS en toda tabla de usuario, dinero en unidad menor (bigint), timestamptz,
-- integridad por usuario con claves foráneas compuestas (id, user_id).

-- ---------------------------------------------------------------------------
-- Utilidades
-- ---------------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Perfiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  default_currency char(3) not null default 'PEN' check (default_currency ~ '^[A-Z]{3}$'),
  timezone text not null default 'America/Lima',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Alta automática del perfil. SECURITY DEFINER en esquema no expuesto y sin EXECUTE público.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;
revoke execute on function private.handle_new_user() from public;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------------
-- Finanzas
-- ---------------------------------------------------------------------------
create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create index accounts_user_id_idx on public.accounts (user_id);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  kind text not null check (kind in ('income', 'expense')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, kind, name)
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  account_id uuid not null,
  category_id uuid,
  amount_minor bigint not null check (amount_minor <> 0),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  occurred_at timestamptz not null,
  note text check (char_length(note) <= 280),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- La cuenta y la categoría deben pertenecer al mismo usuario.
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete cascade,
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete set null (category_id)
);
create index transactions_user_occurred_idx on public.transactions (user_id, occurred_at desc);
create index transactions_account_idx on public.transactions (account_id);
create index transactions_category_idx on public.transactions (category_id);

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  category_id uuid not null,
  period_month date not null check (extract(day from period_month) = 1),
  limit_minor bigint not null check (limit_minor > 0),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete cascade,
  unique (user_id, category_id, period_month)
);
create index budgets_category_idx on public.budgets (category_id);

create table public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  target_minor bigint not null check (target_minor > 0),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  target_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index savings_goals_user_idx on public.savings_goals (user_id);

-- Saldo derivado de las transacciones (nunca editado a mano). Respeta RLS del que consulta.
create view public.account_balances
with (security_invoker = true) as
  select a.id as account_id, a.user_id, a.currency,
         coalesce(sum(t.amount_minor), 0)::bigint as balance_minor
  from public.accounts a
  left join public.transactions t on t.account_id = a.id
  group by a.id, a.user_id, a.currency;

-- ---------------------------------------------------------------------------
-- Fitness (datos de salud: sensibles)
-- ---------------------------------------------------------------------------
create table public.body_measurements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  measured_at timestamptz not null,
  weight_kg numeric(5, 2) check (weight_kg between 20 and 400),
  body_fat_pct numeric(4, 1) check (body_fat_pct between 2 and 75),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index body_measurements_user_idx on public.body_measurements (user_id, measured_at desc);

create table public.workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  started_at timestamptz not null,
  duration_seconds integer check (duration_seconds between 1 and 86400),
  kind text not null check (char_length(kind) between 1 and 40),
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index workouts_user_idx on public.workouts (user_id, started_at desc);

-- ---------------------------------------------------------------------------
-- Suscripciones: escritas solo por webhooks con service_role
-- ---------------------------------------------------------------------------
create table public.entitlements (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plan text not null,
  active boolean not null default false,
  source text not null check (source in ('revenuecat', 'stripe', 'manual')),
  expires_at timestamptz,
  updated_at timestamptz not null default now()
);

create table public.webhook_events (
  id text primary key,
  source text not null check (source in ('revenuecat', 'stripe', 'resend')),
  received_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- updated_at automático
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['profiles','accounts','categories','transactions','budgets',
                           'savings_goals','body_measurements','workouts','entitlements']
  loop
    execute format('create trigger set_updated_at before update on public.%I
                    for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.accounts enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.budgets enable row level security;
alter table public.savings_goals enable row level security;
alter table public.body_measurements enable row level security;
alter table public.workouts enable row level security;
alter table public.entitlements enable row level security;
alter table public.webhook_events enable row level security;

-- Perfil: el usuario lee y edita el suyo (el alta la hace el trigger).
create policy profiles_select_own on public.profiles for select to authenticated
  using ((select auth.uid()) = id);
create policy profiles_update_own on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- Tablas propiedad del usuario: CRUD solo sobre sus filas.
do $$
declare t text;
begin
  foreach t in array array['accounts','categories','transactions','budgets',
                           'savings_goals','body_measurements','workouts']
  loop
    execute format('create policy %I on public.%I for select to authenticated
                    using ((select auth.uid()) = user_id)', t || '_select_own', t);
    execute format('create policy %I on public.%I for insert to authenticated
                    with check ((select auth.uid()) = user_id)', t || '_insert_own', t);
    execute format('create policy %I on public.%I for update to authenticated
                    using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)',
                   t || '_update_own', t);
    execute format('create policy %I on public.%I for delete to authenticated
                    using ((select auth.uid()) = user_id)', t || '_delete_own', t);
  end loop;
end $$;

-- Entitlements: el usuario solo lee el suyo; escribir es cosa del servidor.
create policy entitlements_select_own on public.entitlements for select to authenticated
  using ((select auth.uid()) = user_id);
revoke insert, update, delete on public.entitlements from anon, authenticated;

-- Eventos de webhook: solo service_role (sin políticas y sin privilegios para el cliente).
revoke all on public.webhook_events from anon, authenticated;

-- El cliente anónimo no necesita ninguna tabla de usuario.
revoke all on public.profiles, public.accounts, public.categories, public.transactions,
  public.budgets, public.savings_goals, public.body_measurements, public.workouts,
  public.entitlements, public.account_balances
  from anon;
