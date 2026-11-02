---
name: lsp-ai-agents
description: Diseña e implementa el asistente IA y los agentes de LIFE STYLE PRO (coach fitness, asesor de finanzas, planificador) sobre Gemini en producción y Ollama en desarrollo, detrás de una interfaz de proveedor única en Supabase Edge Functions. Usar cuando se pida "asistente IA", "agente", "chat con IA", "prompt", "tool calling", "function calling", "salida estructurada", "cambiar de modelo" o integrar Gemini/Ollama.
---

# Agentes IA de LIFE STYLE PRO

## Arquitectura obligatoria

```
App (Expo) --JWT de Supabase--> Edge Function `ai-*` --> AiProvider
                                                      ├─ GeminiProvider (@google/genai)  producción
                                                      └─ OllamaProvider (ollama)          desarrollo / self-hosted
```

- La app **nunca** llama a Gemini u Ollama directamente ni contiene sus claves.
- La Edge Function valida el JWT, aplica cuota por usuario y plan (ver `lsp-saas`), registra
  uso (tokens, latencia, modelo) **sin** guardar el contenido sensible en logs.
- Selección de proveedor por variable de entorno del servidor (`AI_PROVIDER=gemini|ollama`).

## Interfaz de proveedor

Define en `supabase/functions/_shared/ai/provider.ts` una interfaz mínima:
`generate({ system, messages, schema?, tools?, signal })` → `{ text | json, toolCalls, usage }`.
Cada implementación traduce a su SDK. Tests con un `FakeProvider`.

## Antes de escribir código

1. Gemini: carga la skill `gemini-api-dev` (plugin `gemini-skills`). Usa solo `@google/genai`;
   `@google/generative-ai` está obsoleto. Toma el nombre de modelo vigente de esa skill, no de memoria.
2. Ollama: carga `lsp-ollama`.
3. Confirma firmas con Context7 si dudas.

## Reglas de diseño de agentes

- **Salida estructurada** (JSON Schema) para todo lo que la app vaya a interpretar; valida con zod
  en el servidor y reintenta una vez si no valida.
- **Herramientas, no cálculos**: si el agente necesita un número (calorías, saldo, proyección),
  expón una herramienta que llame a `packages/core`. El modelo nunca inventa cifras.
- **Contexto mínimo**: envía solo los datos del usuario necesarios para la tarea (minimización).
- **Prompt injection**: el contenido del usuario o de documentos va en mensajes de usuario, nunca
  concatenado al system prompt; las herramientas con efectos (crear, borrar, pagar) requieren
  confirmación explícita en la UI.
- **Seguridad del usuario**: fitness y finanzas no son consejo médico ni financiero. Ante señales
  de riesgo (lesión, trastornos alimentarios, crisis) el agente deriva a profesionales y no da
  planes extremos. Incluye estas reglas en el system prompt y en tests de evaluación.
- **Coste**: límites por usuario/día según plan, `max output tokens`, timeouts y cancelación.
- **Streaming** al cliente por SSE desde la Edge Function cuando la respuesta sea larga.

## Evaluación

Mantén `supabase/functions/ai-*/evals/*.json` con casos (entrada, comportamiento esperado) y un
script que los ejecute contra el proveedor configurado. Corre los evals al cambiar prompt o modelo.
