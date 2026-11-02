---
name: lsp-proyecciones
description: Construye proyecciones de LIFE STYLE PRO (ahorro, pago de deudas, metas financieras, evolución de peso o rendimiento) como funciones puras deterministas con supuestos explícitos, escenarios y tests. Usar cuando se pida "proyección", "simulación", "cuánto tendré", "cuándo llegaré a mi meta", "forecast", "escenarios" o "tendencia".
---

# Proyecciones

## Principios

1. **Determinista y puro**: `project(inputs, assumptions) -> series` en `packages/core/projections/`.
   Sin red, sin fecha actual implícita (la fecha "hoy" entra como parámetro), sin LLM.
2. **Supuestos visibles**: cada proyección devuelve los supuestos usados (tasa, aporte, frecuencia,
   ritmo semanal) y la UI los muestra y permite editarlos.
3. **Escenarios, no promesas**: devolver al menos conservador / base / optimista cuando el supuesto
   es incierto. Textos: "si se mantiene X, estimamos Y", nunca "lograrás Y".
4. **Unidades explícitas**: dinero en unidad menor (ver `lsp-finanzas`), peso en kg, fechas en UTC
   y mostradas en la zona del usuario.

## Fórmulas

- Usa fórmulas estándar documentadas en el código con su fuente (p. ej. interés compuesto con
  aportes periódicos; amortización francesa para deudas).
- Proyecciones corporales: solo tendencias suaves basadas en datos registrados del usuario
  (p. ej. media móvil), con límites de seguridad de `lsp-fitness`. No extrapolar ritmos extremos.

## Tests

- Casos con resultados calculados a mano o con una hoja de cálculo de referencia guardada en
  `packages/core/projections/__fixtures__/`.
- Propiedades: con aporte 0 y tasa 0 la serie es constante; más aporte nunca reduce el resultado.
