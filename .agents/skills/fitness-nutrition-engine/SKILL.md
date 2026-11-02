---
name: fitness-nutrition-engine
description: Diseña rutinas, seguimiento del progreso y registros nutricionales con unidades, procedencia, privacidad y validación consistentes.
---

# Fitness & Nutrition Engine

## Propósito y cuándo usarlo
Úsalo para rutinas, ejercicios, series, cargas, medidas, objetivos, alimentos, nutrientes, hidratación o progreso en salud/fitness.

## Procedimiento
1. Inspecciona los modelos y flujos existentes; identifica el tipo de usuario, objetivo y límites del producto.
2. Define unidades canónicas y conversiones, zona horaria, fecha, fuente, precisión y estados de cada medida o registro.
3. Modela rutinas y sesiones de forma que preserve ejercicio, orden, series/repeticiones, carga y cambios históricos relevantes.
4. Para nutrición, distingue alimento y porción, cantidad, unidades, energía y nutrientes; registra fuente y evita mezclar valores estimados con medidos.
5. Valida rangos, conversiones y entradas incompletas en el límite de confianza; evita inferencias clínicas no respaldadas.
6. Protege datos de salud con autorización por usuario/RLS, mínima retención y exposición limitada en logs/IA.
7. Prueba cálculos, conversiones, fechas, progresión, entradas inválidas, aislamiento y visualización de estados vacíos/error.

## Buenas prácticas
- Conserva valor original y unidad si la conversión o el origen puede ser relevante.
- Explica estimaciones y deja que el usuario corrija registros.
- Separa recomendaciones generales del diagnóstico o tratamiento clínico.

## Convenciones de LIFE STYLE PRO
- La app usa Expo Router: las pantallas viven en `apps/mobile/app/(tabs)` y el acceso de salud en `apps/mobile/src/features/health`.
- Persiste mediante Supabase en `workout_logs`, `body_measurements` y `nutrition_entries`; toda lectura y escritura usa el cliente autenticado y RLS.
- Unidades canónicas: peso kg, cintura cm, porción g, energía kcal y agua ml. PostgreSQL usa `numeric` decimal para nutrientes/medidas y entero para mililitros.
- Guarda la fecha según el día local y presenta los valores almacenados como snapshots. Los alimentos se ingresan manualmente; no se integran wearables ni objetivos clínicos.
- El catálogo RepDB se limita a ejercicios públicos, sin enviar registros personales.
- Para el catálogo de ejercicios, sigue `docs/EXERCISE_CATALOG.md`: usa el ID y contenido en español de un mismo registro, atribuye la fuente y representa medios ausentes con un fallback.
- Fitness y Nutrición están habilitados para Free mediante `modules`, `plan_entitlements` y flags. Los roles admin/owner nunca pueden acceder a registros personales de salud.

## Criterios de aceptación
- Registros interpretables y consistentes, historial sin cambios accidentales y unidades claras.
- Autorización probada y cobertura de límites, conversión y estados principales.

## Errores que debe evitar
- Asumir unidades, fechas locales o precisión uniforme.
- Sobrescribir progreso histórico o presentar estimaciones como exactas.
- Enviar datos de salud a servicios externos sin necesidad y controles explícitos.
