---
name: lsp-finanzas
description: Reglas para el módulo de finanzas personales de LIFE STYLE PRO - cuentas, transacciones, categorías, presupuestos, metas de ahorro y multimoneda - con dinero en enteros, tablas con RLS y lógica pura testeada en packages/core. Usar cuando se toque "finanzas", "gastos", "ingresos", "presupuesto", "saldo", "moneda", "ahorro", "deuda" o "transacciones".
---

# Finanzas personales

## Modelo de dinero (obligatorio)

- Importes como **enteros en la unidad menor** (`amount_minor bigint`) + `currency char(3)` ISO 4217.
  Nunca `float`/`real`. En TypeScript, `number` entero seguro o `bigint`; nunca sumar decimales.
- Respeta los decimales de cada moneda (no todas tienen 2). Formatea con `Intl.NumberFormat`.
- Conversión de moneda solo en `packages/core`, con tasa y fecha guardadas junto a la operación.
- Redondeo explícito y documentado en una sola función; tests de casos límite.

## Datos (Supabase)

- Tablas mínimas: `accounts`, `transactions`, `categories`, `budgets`, `savings_goals`.
  Todas con `user_id uuid not null references auth.users`, RLS `user_id = auth.uid()`,
  `created_at/updated_at timestamptz`, índices por `(user_id, occurred_at)`.
- Saldos derivados de transacciones (vista o función), no editados a mano.
- Borrado de cuenta del usuario borra sus datos financieros (requisito de tiendas).

## Lógica

- Todo cálculo (saldo, gasto por categoría, cumplimiento de presupuesto) es una función pura en
  `packages/core/finance/` con tests (TDD).
- La IA solo explica resultados que ya calculó el código (ver `lsp-ai-agents`).

## Producto y legal

- Mostrar que la app **no** ofrece asesoría financiera profesional.
- Si en el futuro se conectan bancos u open banking, es otra decisión: requiere proveedor
  regulado y revisión legal. No lo implementes sin decisión escrita en `docs/`.
