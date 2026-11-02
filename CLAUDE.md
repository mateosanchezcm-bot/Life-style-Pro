# LIFE STYLE PRO — instrucciones para Claude Code

Proyecto compartido por todo el equipo. Este archivo, `.claude/settings.json`, `.mcp.json` y
`.claude/skills/` se versionan. Lo personal va en `.claude/settings.local.json` (ignorado por git).

## Producto

App móvil (iOS/Android) de estilo de vida con módulos de **fitness**, **finanzas personales**,
**proyecciones** y **asistente IA**. Monetización por suscripción.

> Las reglas de negocio concretas (planes, métricas, fórmulas elegidas) se documentan en `docs/`
> a medida que el equipo las decide. Si una regla no está escrita, pregunta antes de inventarla.

## Stack (verificado, ver `docs/ECOSISTEMA.md`)

| Capa | Tecnología |
| --- | --- |
| App | Expo + React Native + TypeScript (Expo Router), *development build* (no Expo Go) |
| Web opcional | Next.js + TypeScript (landing / panel) |
| Backend | Supabase: Postgres + RLS, Auth, Storage, Edge Functions |
| IA | Gemini API (`@google/genai`) en Edge Functions; Ollama solo en desarrollo o servidor propio |
| Suscripciones | RevenueCat (`react-native-purchases`) en la app; Stripe solo para pagos web |
| Email | Resend desde Edge Functions |
| Push | `expo-notifications` + EAS |
| Observabilidad | Sentry (errores), PostHog (analítica, opcional) |

Estructura (monorepo con npm workspaces):

```
apps/mobile/        Expo app (pendiente de crear: ver docs/SETUP-APP.md)
apps/web/           Next.js (opcional)
packages/core/      lógica pura y testeada: finanzas, proyecciones, fitness
supabase/           migrations/ (RLS), functions/
scripts/db/         prueba de migraciones y aislamiento RLS en Postgres local
docs/               decisiones, reglas de negocio, ecosistema
```

Comandos: `npm test` (lógica de dominio), `npm run test:db` (migraciones + RLS, requiere
PostgreSQL local), `npm run check:ecosystem`. Toda migración nueva necesita su comprobación
en `scripts/db/rls_isolation_test.sql`.

## Reglas no negociables

1. **Ningún secreto en el cliente.** Claves de Gemini, Ollama, Resend, Stripe secret, RevenueCat
   secret y `service_role` de Supabase solo en Edge Functions (`supabase secrets set`) o en el
   servidor. En la app solo variables `EXPO_PUBLIC_*` que sean públicas por diseño
   (URL de Supabase, publishable key, claves públicas de RevenueCat/Sentry/PostHog).
2. **Nunca leer, imprimir ni commitear `.env*`** (bloqueado en `.claude/settings.json`).
   Para documentar variables, edita `.env.example` (solo nombres, sin valores).
3. **RLS en todas las tablas** con datos de usuario. Datos de salud y finanzas son sensibles.
4. **Los números los calcula código determinista** (`packages/core`), nunca un LLM.
   La IA explica y sugiere; no calcula saldos, calorías ni proyecciones.
5. **Producción requiere confirmación humana**: migraciones remotas, deploy de funciones, builds
   y envíos a tiendas están en `ask`/`deny`.
6. **No inventar APIs.** Antes de usar una librería, consulta Context7 o la skill oficial
   (`expo`, `supabase`, `gemini-api-dev`, `revenuecat`, `stripe-best-practices`, `resend`).
7. Tests primero para lógica de dominio (skill `superpowers:test-driven-development`).

## Skills del proyecto (`.claude/skills/`)

| Skill | Cuándo |
| --- | --- |
| `lsp-ai-agents` | Asistente IA, agentes, prompts, tool calling, proveedor Gemini/Ollama |
| `lsp-ollama` | Modelos locales para desarrollo o servidor propio |
| `lsp-finanzas` | Cuentas, transacciones, presupuestos, dinero |
| `lsp-proyecciones` | Proyecciones de ahorro, deuda, peso, metas |
| `lsp-fitness` | Entrenamientos, métricas corporales, nutrición |
| `lsp-saas` | Planes, entitlements, RevenueCat, Stripe web, paywall |
| `lsp-seguridad` | Revisión de seguridad y privacidad antes de cada PR |
| `lsp-ecosistema` | Auditar/verificar plugins, MCP y variables del equipo |
| `replica-*` (11) | Analizar y reconstruir funcionalidades de apps de referencia (clean-room) |

Plugins oficiales habilitados y su función: ver `docs/ECOSISTEMA.md`.
