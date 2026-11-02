-- Prueba de aislamiento RLS: un usuario nunca ve ni modifica datos de otro,
-- y nadie puede concederse un plan de pago a sí mismo.
\set ON_ERROR_STOP on

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local');

-- El trigger de alta crea el perfil de cada usuario.
do $$ begin
  assert (select count(*) from public.profiles) = 2, 'el alta no creó los perfiles';
end $$;

-- ===== Usuario A crea datos =====
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
insert into public.accounts (id, user_id, name, currency)
  values ('10000000-0000-0000-0000-000000000001', auth.uid(), 'Efectivo', 'PEN');
insert into public.categories (id, user_id, name, kind)
  values ('20000000-0000-0000-0000-000000000001', auth.uid(), 'Comida', 'expense');
insert into public.transactions (user_id, account_id, category_id, amount_minor, currency, occurred_at)
  values (auth.uid(), '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', -2550, 'PEN', now()),
         (auth.uid(), '10000000-0000-0000-0000-000000000001', null, 100000, 'PEN', now());
insert into public.body_measurements (user_id, measured_at, weight_kg) values (auth.uid(), now(), 72.4);
do $$ begin
  assert (select balance_minor from public.account_balances) = 97450, 'saldo derivado incorrecto';
end $$;
commit;

-- ===== Usuario B no ve ni toca nada de A =====
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
do $$ begin
  assert (select count(*) from public.accounts) = 0, 'B ve cuentas de A';
  assert (select count(*) from public.transactions) = 0, 'B ve transacciones de A';
  assert (select count(*) from public.body_measurements) = 0, 'B ve medidas de A';
  assert (select count(*) from public.account_balances) = 0, 'la vista filtra datos de A';
  assert (select count(*) from public.profiles) = 1, 'B ve perfiles ajenos';
end $$;

do $$ begin
  update public.accounts set name = 'hackeada';
  assert not found, 'B pudo modificar cuentas de A';
  delete from public.transactions;
  assert not found, 'B pudo borrar transacciones de A';
end $$;

-- B no puede colgar una transacción suya en la cuenta de A.
do $$ begin
  begin
    insert into public.transactions (user_id, account_id, amount_minor, currency, occurred_at)
      values (auth.uid(), '10000000-0000-0000-0000-000000000001', 1, 'PEN', now());
    raise exception 'B insertó en la cuenta de A';
  exception when foreign_key_violation or insufficient_privilege then null;
  end;
end $$;

-- B no puede crear filas a nombre de A.
do $$ begin
  begin
    insert into public.accounts (user_id, name, currency)
      values ('00000000-0000-0000-0000-00000000000a', 'falsa', 'PEN');
    raise exception 'B creó una cuenta a nombre de A';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Nadie puede darse un plan premium desde el cliente.
do $$ begin
  begin
    insert into public.entitlements (user_id, plan, active, source)
      values (auth.uid(), 'premium', true, 'manual');
    raise exception 'un usuario se concedió un entitlement';
  exception when insufficient_privilege then null;
  end;
end $$;
commit;

-- ===== Anónimo no ve nada =====
begin;
set local role anon;
-- Seguro si recibe "permiso denegado" o cero filas.
do $$
declare t text; n bigint;
begin
  foreach t in array array['profiles','accounts','transactions','body_measurements','entitlements','account_balances']
  loop
    begin
      execute format('select count(*) from public.%I', t) into n;
      assert n = 0, format('anon ve filas de %s', t);
    exception when insufficient_privilege then null;
    end;
  end loop;
end $$;
commit;

-- ===== Webhook (service_role) concede el plan; el usuario solo lo lee =====
begin;
set local role service_role;
insert into public.entitlements (user_id, plan, active, source)
  values ('00000000-0000-0000-0000-00000000000a', 'premium', true, 'revenuecat');
insert into public.webhook_events (id, source) values ('evt_1', 'revenuecat');
commit;

begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
do $$ begin
  assert (select plan from public.entitlements) = 'premium', 'A no puede leer su plan';
end $$;
do $$ begin
  perform 1 from public.webhook_events;
  raise exception 'webhook_events expuesto al cliente';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  update public.entitlements set expires_at = 'infinity';
  raise exception 'un usuario extendió su entitlement';
exception when insufficient_privilege then null;
end $$;
commit;

-- Borrar el usuario borra sus datos (requisito de las tiendas).
delete from auth.users where id = '00000000-0000-0000-0000-00000000000a';
do $$ begin
  assert (select count(*) from public.transactions) = 0, 'quedaron transacciones huérfanas';
  assert (select count(*) from public.entitlements) = 0, 'quedó el entitlement';
end $$;

\echo 'RLS: todas las comprobaciones pasaron'
