---
name: lsp-ollama
description: Usa Ollama para modelos locales en LIFE STYLE PRO (desarrollo sin coste, pruebas offline o servidor propio) con la librería oficial `ollama` de npm. Usar cuando se mencione "Ollama", "modelo local", "LLM local", "self-hosted", "sin API key" o probar el asistente sin Gemini.
---

# Ollama en LIFE STYLE PRO

Fuente: librería oficial `ollama` (github.com/ollama/ollama-js). Verifica detalles con Context7
(`/ollama/ollama-js`) antes de usar opciones nuevas.

## Dónde puede correr

- **Sí**: máquina del desarrollador (`http://127.0.0.1:11434`), servidor propio detrás de un
  proxy con autenticación, u Ollama Cloud (`https://ollama.com`, clave en `OLLAMA_API_KEY`).
- **No**: dentro de la app móvil, ni expuesto a internet sin autenticación.
- Las Edge Functions de Supabase alojadas **no** alcanzan `localhost` del desarrollador: para
  probar con Ollama ejecuta las funciones en local (`supabase functions serve`) o apunta
  `OLLAMA_HOST` a un servidor accesible y protegido.

## Uso (detrás de `OllamaProvider`, ver `lsp-ai-agents`)

```ts
import { Ollama } from 'ollama'

const client = new Ollama({ host: Deno.env.get('OLLAMA_HOST') ?? 'http://127.0.0.1:11434' })

const res = await client.chat({
  model: Deno.env.get('OLLAMA_MODEL')!,   // el equipo fija el modelo en el entorno
  messages,
  format: jsonSchema,                     // salida estructurada con JSON Schema
  options: { temperature: 0 },
})
const data = JSON.parse(res.message.content)
```

- Streaming: `chat({ ..., stream: true })` devuelve un iterador asíncrono abortable.
- En Deno (Edge Functions) importa con el especificador `npm:ollama`.
- Herramientas: `tools` en `chat`; solo con modelos que las soporten.

## Reglas

- Ollama no es la referencia de calidad: los evals de producción se corren contra Gemini.
- No descargues modelos (`ollama pull`) ni instales Ollama en la máquina de nadie sin pedirlo.
- Nunca registres prompts con datos personales.
