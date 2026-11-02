---
name: personal-finance-engine
description: Implementa o revisa presupuestos, cuentas, transacciones y saldos con precisión decimal, atomicidad y privacidad por usuario.
---

# Personal Finance Engine

## Propósito y cuándo usarlo
Úsalo para finanzas personales, categorías, presupuestos, pagos, transferencias, saldos o reportes que alteren o expongan importes.

## Procedimiento
1. Localiza modelo, moneda, reglas de negocio, contratos y persistencia existentes; pregunta por reglas ambiguas en vez de inventarlas.
2. Fija moneda, escala, redondeo, signo, zona horaria y política de estados; define qué es fuente de verdad del saldo.
3. Representa dinero en unidades menores enteras o decimal exacto; usa `numeric` en PostgreSQL y una librería decimal en la app. Nunca uses IEEE float para cálculo financiero.
4. Ejecuta movimiento y efectos de saldo en una transacción DB, con restricciones de no negatividad si aplica, claves de idempotencia y control de concurrencia/reintentos.
5. Aplica autorización por propietario y RLS; no aceptes `user_id`, saldo final o rol del cliente como autoridad.
6. Prueba escalas, redondeo, monedas, límites, duplicados, concurrencia, rollback, reintentos y acceso entre usuarios.
7. Revisa logs, analítica y exportaciones para minimizar datos; documenta cambios de esquema y compatibilidad.

## Buenas prácticas
- Conserva el libro de movimientos como fuente auditable; evita editar movimientos confirmados sin una regla de reverso.
- Valida invariantes en servidor y base de datos.
- Muestra moneda y redondeo explícitos; separa importes originales y convertidos con tasa/procedencia/fecha.

## Criterios de aceptación
- Ningún camino produce pérdida de precisión, saldo parcial ni doble aplicación en reintentos.
- Pruebas verifican autorización, atomicidad y cálculos límite; los datos quedan aislados por usuario.

## Errores que debe evitar
- `parseFloat`, `Number` o SQL `real/double precision` para dinero.
- Actualizar saldo y movimiento en operaciones separadas no atómicas.
- Confiar en el cliente para saldo, propietario, moneda o permiso.
