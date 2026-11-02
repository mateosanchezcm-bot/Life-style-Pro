# Roadmap

## Fase 1 — Fundación y control del propietario

- Monorepo Expo/Next/Supabase, auth móvil, rutas protegidas, consola owner, roles, catálogo de módulos/planes, entitlements y audit trail.
- Verificar en local con dos usuarios estándar y una cuenta owner.

## Fase 2 — Finanzas manuales

- Implementado: cuentas PEN, saldo inicial, ingresos/gastos y transferencias manuales, categorías personalizadas del usuario, presupuestos mensuales por categoría, resumen por mes y anulación segura de errores.
- El saldo se calcula desde el libro exacto; las operaciones usan RPC transaccional/idempotente y RLS por propietario.
- Inspiración funcional: registro rápido, cuentas, periodos, límites y reportes de Gestor de gastos - finanzas.
- Próxima iteración opcional: recurrentes/recordatorios, exportación/backup, importación y soporte multidivisa; requieren decidir calendario, duplicados, FX y formato de intercambio.

## Fase 3 — Entrenamiento y nutrición

- Catálogo de ejercicios, rutinas, registros históricos, progreso y unidades.
- Registro de alimentos/porciones y nutrientes con procedencia, estimaciones identificadas y controles de privacidad.
- Inspiración de personalización: Anatomik Fitness; no replicar marca ni contenido.

## Fase 4 — Coach IA y planes

- En curso: recomendador de ejercicios sin historial personal, con cuota atómica configurable por plan y habilitación verificada del módulo.
- Pendiente: coach conversacional con historial. Antes de exponerlo, definir consentimiento revocable, minimización de contexto por intención, retención/borrado, presupuesto monetario por plan, evaluación de seguridad y herramientas exclusivamente mediadas por backend.
- Pendiente: Apple/Google/Stripe solo con verificación de compra en servidor y reconciliación de eventos; Pro sigue sin compras verificadas.
