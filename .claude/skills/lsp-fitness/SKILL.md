---
name: lsp-fitness
description: Reglas para el módulo fitness de LIFE STYLE PRO - entrenamientos, ejercicios, progreso, métricas corporales, nutrición y hábitos - con fórmulas citadas, límites de seguridad y datos de salud protegidos. Usar cuando se toque "fitness", "entrenamiento", "rutina", "ejercicio", "calorías", "macros", "peso", "IMC", "pasos" o "hábitos".
---

# Fitness y salud

## Datos de salud = datos sensibles

- Tablas con RLS estricta (`user_id = auth.uid()`), nunca accesibles por `anon`.
- Fotos de progreso en bucket **privado** de Supabase Storage con URLs firmadas de vida corta.
- No enviar datos de salud a analítica (PostHog/Sentry): filtra propiedades y breadcrumbs.
- Integraciones con Apple Health / Health Connect solo tras decisión documentada; requieren
  permisos y declaraciones específicas en las tiendas.

## Cálculos

- En `packages/core/fitness/`, funciones puras con test y **fuente citada** en el comentario
  (p. ej. ecuación de Mifflin-St Jeor para metabolismo basal). Unidades métricas internamente.
- La IA nunca calcula calorías ni cargas; llama a estas funciones (ver `lsp-ai-agents`).

## Límites de seguridad (producto)

- Nada de déficits o ritmos de pérdida extremos: define límites mínimos/máximos en
  `packages/core/fitness/limits.ts` y aplícalos en planes, proyecciones y respuestas de la IA.
- Avisos claros: no sustituye a un médico; consultar antes de empezar si hay condiciones de salud.
- Ante señales de trastorno alimentario o lesión, la app deriva a ayuda profesional en lugar de
  ajustar el plan.

## UX

- Registro rápido (pocas pulsaciones), funciona con mala conexión (cola local y sincronización).
- Notificaciones de hábitos con `expo-notifications`, configurables y con horario silencioso.
