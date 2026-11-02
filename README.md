# LIFE STYLE PRO

Monorepo de una plataforma de estilo de vida con app móvil iOS/Android, consola web de administración y Supabase.

## Stack elegido

- **Node.js 22.13+ y pnpm 11.25** para el workspace reproducible.
- **Expo SDK 55, React Native y TypeScript** para Android/iOS desde una app Expo Router.
- **Next.js 16 y TypeScript** para la consola independiente del propietario.
- **Supabase Auth y PostgreSQL 17**, migraciones como fuente de verdad y políticas RLS.
- **Zod** para contratos de entrada y **Vitest** para pruebas unitarias.
- **Playwright** para journeys E2E de administración cuando exista un entorno Supabase local.

Las versiones exactas se fijan en `pnpm-lock.yaml`. El SDK Expo 55 requiere Node 20.19+ y Next.js documenta Node 20.9 como mínimo; este proyecto usa Node 22.13+ para compatibilidad con pnpm 11. [Expo SDK 55](https://docs.expo.dev/versions/v55.0.0/), [Next.js installation](https://nextjs.org/docs/app/getting-started/installation), [pnpm compatibility](https://pnpm.io/installation).

## Estructura

- `apps/mobile`: navegación y experiencia móvil.
- `apps/admin`: autenticación y gestión administrativa.
- `packages/*`: contratos, validación, utilidades y tokens compartidos.
- `supabase/migrations`: esquema, funciones, roles y RLS versionados.
- `supabase/tests`: pruebas pgTAP de base de datos y autorización.
- `.agents/skills`: procedimientos especializados para Codex.

## Finanzas v1

El módulo permite llevar cuentas manuales en PEN, registrar ingresos y gastos, transferir entre cuentas, crear categorías propias, fijar presupuestos mensuales y revisar resúmenes por categoría. Cada usuario recibe una cuenta Efectivo y 11 categorías iniciales. Los saldos se derivan del libro de movimientos; puedes anular un registro para corregirlo y volver a ingresarlo.

No se conecta a bancos ni automatiza movimientos. Recurrentes, recordatorios, exportación/backup y multidivisa quedan para una iteración posterior. La fase 2 activa el módulo en el plan Free y se instala con una migración aditiva.

## Requisitos

- Node.js 22.13 o posterior.
- pnpm 11.25.0 (`corepack enable` puede habilitar el gestor si es necesario).
- Docker Desktop para Supabase local y pruebas RLS reales.
- Android Studio/emulador para Android. iOS requiere macOS y Xcode.

## Inicio local

1. Copia `.env.example` a `.env.local` para el bootstrap. Toma los valores de `pnpm exec supabase status -o env`: usa `API_URL` como `SUPABASE_URL`, `SERVICE_ROLE_KEY` como `SUPABASE_SERVICE_ROLE_KEY` y `ANON_KEY` en los campos `ANON_KEY`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` y `EXPO_PUBLIC_SUPABASE_ANON_KEY`. El service role key solo va en `.env.local` para tareas CLI, nunca en las apps.
2. Instala dependencias: `pnpm install`.
3. Inicia Supabase local: `pnpm supabase:start`.
4. Aplica migraciones y datos de catálogo: `pnpm supabase:reset`.
5. Registra tu cuenta desde móvil o crea el usuario por Auth. Establece `OWNER_EMAIL` y `SUPABASE_SERVICE_ROLE_KEY` solo en `.env.local`, luego ejecuta `pnpm bootstrap:owner` una vez.
6. Para sembrar dos cuentas de prueba locales (owner y usuario) y habilitar Playwright, ejecuta `pnpm e2e:setup`; las contraseñas se generan en archivos `.env.local` ignorados por Git.
7. Inicia las apps: `pnpm dev` (admin en `http://localhost:3000`; Expo muestra QR/emulador).

El bootstrap requiere que el correo exista en Auth y que aún no exista un propietario. Usa el service role key solo durante ese comando y retíralo después. Para producción, crea al usuario mediante el proveedor de Auth y ejecuta el mismo procedimiento desde un entorno administrativo seguro; no existe alta pública de propietarios.

## Verificación

- `pnpm lint`
- `pnpm typecheck`
- `pnpm test`
- `pnpm supabase:test` (requiere Docker y Supabase local iniciado)
- `pnpm test:e2e` (requiere app admin, Supabase local y variables `E2E_OWNER_EMAIL` / `E2E_OWNER_PASSWORD`; define también `E2E_USER_EMAIL` / `E2E_USER_PASSWORD` para verificar denegación de acceso)
- `pnpm build`

Para validar integración financiera, usa una base local limpia con `pnpm supabase:reset` y luego `pnpm supabase:test`. El reset solo debe ejecutarse sobre el proyecto local porque reemplaza su base de desarrollo.

No se habilitan cobros Pro todavía. Los planes y permisos están modelados y su control exige una suscripción verificada antes de habilitar cualquier plan que requiera pago. Finanzas manuales en PEN ya está disponible en Fase 2. Fitness registra sesiones, medidas y rutinas reutilizables; la biblioteca pública de ejercicios e indicaciones de licencia está descrita en `docs/EXERCISE_CATALOG.md`. Nutrición registra comidas y agua manualmente, sin catálogo de alimentos ni objetivos clínicos. Para ejecutar E2E por primera vez, instala el navegador con `pnpm exec playwright install chromium`.
En Fitness puedes pedir recomendaciones por objetivo con el coach de IA; configuración, privacidad y límites están en `docs/AI_COACH.md`. Finanzas manuales en PEN ya está disponible en Fase 2; Fitness registra sesiones, medidas y rutinas reutilizables y la biblioteca pública de ejercicios se documenta en `docs/EXERCISE_CATALOG.md`. Nutrición registra comidas y agua manualmente, sin catálogo de alimentos ni objetivos clínicos. Para ejecutar E2E por primera vez, instala el navegador con `pnpm exec playwright install chromium`.

## Referencias de producto

- [Gestor de gastos - finanzas](https://play.google.com/store/apps/details?id=ru.innim.my_finance&hl=es_PE): registro rápido, cuentas y lectura por período/categoría inspiran el módulo financiero.
- [Anatomik Fitness](https://play.google.com/store/apps/details?id=com.anatomikfit.app&hl=es_PE): personalización de rutinas, registro de entrenamiento/nutrición y progreso inspiran los módulos de salud.

Las referencias orientan flujos y problemas a resolver; LIFE STYLE PRO utiliza marca, contenido y diseño propios.

## Codex

Las reglas permanentes están en `AGENTS.md`. Invoca `$product-architect`, `$premium-mobile-ui`, `$supabase-postgres-rls`, `$personal-finance-engine`, `$fitness-nutrition-engine`, `$ai-coach-engineering`, `$security-auditor` y `$qa-e2e-testing`. Los skills del repositorio se encuentran en `.agents/skills/`.
