# Arquitectura

## Componentes

- `apps/mobile`: app Expo Router para iOS y Android. Se comunica con Supabase Auth/PostgREST usando la clave pública y sesión almacenada en SecureStore.
- `apps/admin`: Next.js App Router. Lee la sesión en servidor con `@supabase/ssr`; la autorización administrativa se aplica mediante políticas RLS y comprobaciones de rol en rutas/acciones.
- `packages/shared`: tipos y utilidades sin dependencias de plataforma.
- `packages/validation`: esquemas Zod compartidos para entradas.
- `packages/api-contracts`: contratos serializables entre apps y servicios.
- `packages/design-system`: tokens de marca compartidos; componentes específicos permanecen en cada plataforma.
- `supabase`: Auth, PostgreSQL, RLS, funciones de autorización y migraciones.

Fitness y Nutrición usan el mismo cliente Supabase autenticado, con módulos y flags de función. Sus tablas mantienen `owner_id`, RLS y snapshots de cada sesión/comida. El navegador de desarrollo guarda su sesión solo en `sessionStorage`; iOS/Android usan SecureStore.

No se introduce una API propia ni microservicios para esta fase: Supabase ofrece Auth y acceso a base con RLS, y la consola usa Server Actions para cambios autenticados.

## Límites de datos

Auth es fuente de identidad. `profiles` contiene datos de perfil; `user_roles` controla privilegios y no acepta escrituras desde el cliente. Plan, suscripción y entitlements son fuente de acceso a módulos. La interfaz presenta esas decisiones, pero las funciones `private.has_module_access` y `private.has_feature_access` permiten aplicarlas desde políticas de dominio. Finanzas usa la migración `20261025000200_finance_foundation.sql`; salud conserva sus propias fases y pruebas de aislamiento.

## Autenticación y sesión

- Móvil usa Supabase Auth con tokens almacenados en SecureStore; no guarda service role keys.
- Admin usa cookies seguras administradas por el cliente SSR de Supabase; cada área protegida verifica usuario y rol.
- El trigger de Auth crea perfil, rol `user` y suscripción Free. Registro público nunca puede asignar rol privilegiado.
- El bootstrap del propietario invoca `bootstrap_owner_once` con la clave service role desde Node, solo si no existe ya un propietario.

## Entitlements y administración

El acceso depende de identidad autenticada, módulo global activo, plan activo, entitlement habilitado, suscripción activa y verificación de pago si el plan lo requiere. La compra Apple/Google/Stripe no está conectada; Pro no se asigna por UI ni se considera pagado.

El rol `owner` gestiona roles, módulos, planes, entitlements y feature flags. `admin` puede acceder a la consola y consultar perfiles/auditoría; permisos de escritura de plataforma permanecen reservados al owner.

## Migraciones y entornos

`supabase/migrations` es fuente de verdad. Los seeds contienen solo catálogo de referencia, nunca cuentas o datos reales. Desarrollo usa Supabase local en Docker; producción debe ejecutar migraciones revisadas desde CI/administración y guardar claves en un secret manager. `.env.example` solo documenta nombres.

## Decisiones registradas

1. pnpm workspace en Node 22 para compartir contratos sin acoplar apps.
2. Expo SDK 55/React Native y Next.js 16 por la decisión de producto de una app móvil única y consola aparte.
3. Supabase directo con RLS, sin API propia en fase 1.
4. Role enum en tabla separada; nunca se lee un rol desde `user_metadata` editable.
5. Finanzas usa `numeric(20,0)` en unidades menores PEN, RPC transaccional/idempotente, saldos derivados y vistas exactas acotadas por propietario.
