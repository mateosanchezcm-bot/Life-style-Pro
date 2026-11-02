# Pruebas y verificación

## Niveles

- Unitarias: Zod, utilidades de dinero exacto, categorías, validación de movimiento y decisiones de entitlements.
- Integración: PostgreSQL local y pgTAP para schema, RLS, bootstrap, ledger, idempotencia, transferencias, reversos y aislamiento.
- E2E: login y consola owner en un Supabase local con cuenta de prueba dedicada.
- Build: producción Next.js; Expo typecheck/export cuando el entorno tenga dependencias y SDK nativo instalados.

## Comandos

Desde la raíz: `pnpm verify`, `pnpm supabase:test`, `pnpm build`. `pnpm verify` ejecuta formato, lint, TypeScript y pruebas unitarias. `pnpm supabase:test` requiere stack local iniciado con Docker. Para E2E local, ejecuta `pnpm supabase:start`, `pnpm e2e:setup` y `pnpm test:e2e`; el setup crea usuarios sintéticos y credenciales en archivos `.env` ignorados. E2E usa el build de producción local en el puerto 3100.

## Cobertura de permisos

`platform_rls_test.sql` crea dos cuentas ordinarias y una owner aisladas dentro de una transacción, verifica bootstrap, roles, audit log y entitlements. `finance_rls_test.sql` valida precisión en céntimos, saldo derivado, doble apunte de transferencias, budget mensual, idempotencia, anulación, permiso denegado entre usuarios, privacidad frente a admin y desactivación del módulo. `finance_planning_test.sql` valida saldo de deuda, snapshots del historial de acuerdos, pagos parciales, idempotencia, sobrepago, historial, ahorro potencial separado del confirmado, escritura denegada y aislamiento entre usuarios. `fitness_calendar_test.sql` valida generación por días elegidos, no duplicación, transiciones de sesión, vínculo idempotente al historial, reprogramación y aislamiento por usuario. `health_rls_test.sql` valida snapshots de rutina/comida, aislamiento, rechazo de suplantación, privacidad ante owner y apagado del feature flag. `fitness_ai_test.sql` valida cuota atómica por usuario según límite de plan, denegación al excederla y apagado del feature flag. `exerciseCatalog.test.ts` valida el mapeo del dataset RepDB, búsqueda e imágenes limitadas a las rutas oficiales. `fitnessCoach.test.ts` cubre selección por equipo/nivel, rechazo de IDs inventados y límites de payload sin historial personal.

Nunca uses cuentas de producción ni imprimas tokens o claves en la salida del runner.

## Verificación de Fase 3

La integración actual añade una función Edge y una migración nuevas. Repite las verificaciones configuradas después de modificar el coach; no reutilices los resultados históricos anteriores al cambio. No hay runner E2E móvil configurado ni se ha probado en un teléfono físico.

## Análisis financiero móvil (2026-10-26)

`financeAnalysis.test.ts` valida aritmética exacta de escenarios, truncamiento de promedios y etiquetas mensuales. En esta implementación pasaron `pnpm verify` (formato, ESLint, TypeScript y 40 pruebas unitarias del workspace). No se ejecutó integración pgTAP porque el panel reutiliza RPC/RLS existentes y no añade migraciones; tampoco se validó el layout en dispositivo ni hay runner E2E móvil.

## Verificación de Fase 2 (2026-10-25)

El 2026-10-25 pasaron `pnpm verify` (formato, ESLint, TypeScript y 16 pruebas unitarias), `pnpm build` (Next.js y export Android Expo), `pnpm supabase:reset`, `pnpm supabase:test` (41 comprobaciones pgTAP en dos archivos) y `pnpm test:e2e` (2 flujos Playwright administrativos). La app financiera móvil pasa lint, typecheck y export de bundle; no se dispone de E2E móvil configurado ni se validó en un dispositivo físico. La revisión de dependencias y sus advisories pendientes está registrada en `docs/SECURITY.md`.
