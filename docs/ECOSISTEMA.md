# Ecosistema de desarrollo — LIFE STYLE PRO

Auditado el 2026-11-02 con Claude Code 2.1.316, contra el catálogo oficial
`anthropics/claude-plugins-official` y los repositorios de cada proveedor.

Estados: **Disponible** (existe y es compatible) · **Instalado** (ya en el repo o en la sesión) ·
**Pendiente** (falta credencial o creación) · **Descartado** (incompatible o duplicado).

## 1. Skills

| Elemento              | Fuente                                                                     | Tipo                          | Estado                  | Prioridad      | Dependencias                                     |
| --------------------- | -------------------------------------------------------------------------- | ----------------------------- | ----------------------- | -------------- | ------------------------------------------------ |
| Replica (11)          | `Jakeschincariol/replica-skill` MIT, copiado en `.claude/skills/replica-*` | Skill                         | Instalado               | Recomendable   | Python ≥ 3.8                                     |
| Expo / React Native   | plugin `expo`                                                              | Plugin (23 skills + MCP)      | Disponible              | Imprescindible | Cuenta Expo                                      |
| Supabase / PostgreSQL | plugin `supabase`                                                          | Plugin (2 skills + MCP)       | Disponible              | Imprescindible | Cuenta Supabase                                  |
| Gemini                | marketplace `google-gemini/gemini-skills`                                  | Plugin (skills)               | Disponible              | Imprescindible | —                                                |
| TypeScript            | plugin `typescript-lsp`                                                    | Plugin (LSP)                  | Disponible              | Recomendable   | `npm i -g typescript-language-server typescript` |
| UI/UX                 | plugin `frontend-design` (+ skills de `figma`, opcional)                   | Plugin                        | Disponible              | Recomendable   | —                                                |
| Next.js               | plugin `vercel`                                                            | Plugin (skills + hooks + MCP) | Disponible, no activado | Opcional       | Solo si la web va en Vercel                      |
| Testing               | plugin `superpowers` (TDD) + `replica-test`                                | Plugin/Skill                  | Disponible              | Recomendable   | Playwright para web                              |
| Seguridad             | plugin `security-guidance` + `lsp-seguridad`                               | Plugin (hooks) + Skill        | Disponible / Instalado  | Recomendable   | —                                                |
| Ollama                | sin skill oficial → `lsp-ollama`                                           | Skill propio                  | Instalado               | Recomendable   | Ollama local o servidor                          |
| Agentes IA            | `lsp-ai-agents`                                                            | Skill propio                  | Instalado               | Imprescindible | Gemini, Supabase                                 |
| Finanzas              | `lsp-finanzas`                                                             | Skill propio                  | Instalado               | Imprescindible | —                                                |
| Proyecciones          | `lsp-proyecciones`                                                         | Skill propio                  | Instalado               | Imprescindible | —                                                |
| Fitness               | `lsp-fitness`                                                              | Skill propio                  | Instalado               | Imprescindible | —                                                |
| SaaS                  | `lsp-saas` + plugins `revenuecat`, `stripe`                                | Skill propio + plugins        | Instalado / Disponible  | Imprescindible | Cuentas RevenueCat/Stripe                        |
| Ecosistema            | `lsp-ecosistema` + `scripts/check-ecosystem.sh`                            | Skill propio                  | Instalado               | Recomendable   | —                                                |

## 2. Plugins y MCP

Los MCP llegan dentro de los plugins oficiales (`enabledPlugins` en `.claude/settings.json`).
`.mcp.json` solo redefine Supabase para forzar solo lectura (el ámbito de proyecto tiene prioridad
sobre el servidor del plugin).

| Servicio            | Endpoint oficial                                            | Auth                           | Estado                                     | Prioridad          |
| ------------------- | ----------------------------------------------------------- | ------------------------------ | ------------------------------------------ | ------------------ |
| Supabase            | `https://mcp.supabase.com/mcp?project_ref=…&read_only=true` | OAuth                          | Pendiente (login + `SUPABASE_PROJECT_REF`) | Imprescindible     |
| Expo                | `https://mcp.expo.dev/mcp`                                  | OAuth                          | Pendiente (login)                          | Imprescindible     |
| Context7            | `https://mcp.context7.com/mcp`                              | Ninguna                        | Disponible                                 | Imprescindible     |
| RevenueCat          | `https://mcp.revenuecat.ai/mcp`                             | OAuth                          | Pendiente                                  | Imprescindible     |
| GitHub              | `https://api.githubcopilot.com/mcp/`                        | `GITHUB_PERSONAL_ACCESS_TOKEN` | Pendiente (token)                          | Recomendable       |
| Playwright          | `npx @playwright/mcp@latest`                                | Ninguna                        | Disponible                                 | Recomendable (web) |
| Sentry              | `https://mcp.sentry.dev/mcp`                                | OAuth                          | Pendiente                                  | Recomendable       |
| Stripe              | `https://mcp.stripe.com`                                    | OAuth                          | Pendiente                                  | Recomendable       |
| Resend              | `https://mcp.resend.com/mcp`                                | OAuth / clave                  | Pendiente                                  | Recomendable       |
| Figma               | `https://mcp.figma.com/mcp`                                 | OAuth                          | Disponible, no activado                    | Opcional           |
| PostHog             | `https://mcp.posthog.com/mcp`                               | OAuth                          | Disponible, no activado                    | Opcional           |
| Filesystem          | `@modelcontextprotocol/server-filesystem`                   | —                              | **Descartado**                             | —                  |
| Sequential Thinking | `@modelcontextprotocol/server-sequential-thinking`          | —                              | **Descartado**                             | —                  |

Opcionales: actívalos solo en tu `.claude/settings.local.json`:

```json
{
  "enabledPlugins": {
    "figma@claude-plugins-official": true,
    "posthog@claude-plugins-official": true,
    "vercel@claude-plugins-official": true
  }
}
```

## 3. Integraciones del producto

| Integración               | Paquete / servicio                      | Dónde corre             | Prioridad      | Nota                                                 |
| ------------------------- | --------------------------------------- | ----------------------- | -------------- | ---------------------------------------------------- |
| Supabase                  | `@supabase/supabase-js`, Edge Functions | App + servidor          | Imprescindible | Anon key en la app, service_role solo en el servidor |
| Gemini API                | `@google/genai`                         | Edge Functions          | Imprescindible | `@google/generative-ai` está obsoleto                |
| RevenueCat                | `react-native-purchases`                | App + webhooks          | Imprescindible | No funciona en Expo Go                               |
| Expo Notifications        | `expo-notifications` + EAS              | App + servidor          | Recomendable   | Requiere development build                           |
| Almacenamiento multimedia | Supabase Storage                        | Servidor                | Recomendable   | Buckets privados + URLs firmadas                     |
| Resend                    | `resend`                                | Edge Functions          | Recomendable   | Dominio verificado (SPF/DKIM)                        |
| Stripe                    | Stripe Checkout/Portal                  | Web + webhooks          | Opcional       | No para suscripciones dentro de la app               |
| Ollama                    | `ollama`                                | Local / servidor propio | Opcional       | Nunca en el móvil                                    |

No se instaló ningún paquete npm: el repositorio aún no tiene código de aplicación.

## 4. Duplicaciones resueltas

- Filesystem MCP ≈ herramientas nativas Read/Write/Edit → descartado (además amplía acceso a disco).
- Sequential Thinking ≈ razonamiento extendido del modelo → descartado.
- `revenuecat` y `rc` del catálogo apuntan al mismo código → solo `revenuecat`.
- GitHub MCP ≈ `gh` CLI → se mantiene para issues/PRs; `gh` sigue siendo válido.
- `replica-design` ≈ `frontend-design`: Replica para analizar referencias; frontend-design para UI propia.
- `replica-test` ≈ Playwright: Replica define el plan; Playwright lo ejecuta en web.
- Stripe ≈ RevenueCat: RevenueCat para móvil, Stripe solo web.
- `security-guidance` ≈ `claude-security`: se elige `security-guidance` (más ligero).

## 5. Riesgos y mitigaciones

| Riesgo                                          | Mitigación aplicada                                                                                                                              |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Claves de IA/pagos en el binario                | Regla 1 de `CLAUDE.md`; variables separadas en `.env.example`                                                                                    |
| Claude leyendo `.env`, certificados o keystores | `permissions.deny` en `.claude/settings.json`                                                                                                    |
| MCP de Supabase escribiendo en producción       | `read_only=true` + `project_ref` de desarrollo                                                                                                   |
| Despliegues accidentales                        | `ask` para `supabase db push`, `functions deploy`, `eas build/update`, `git push`; `deny` para `eas submit`, `db reset --linked`, `push --force` |
| Stripe MCP en modo live                         | Autorizar solo con la cuenta en modo prueba                                                                                                      |
| Hooks de plugins de terceros                    | Solo plugins necesarios; `vercel`/`posthog` fuera por defecto                                                                                    |
| Datos de salud/finanzas                         | RLS, buckets privados, scrubbing en analítica (`lsp-fitness`, `lsp-seguridad`)                                                                   |
| Ollama expuesto                                 | Solo local o tras proxy autenticado (`lsp-ollama`)                                                                                               |

## 6. Puesta en marcha para cada miembro del equipo

1. Clonar el repo y abrirlo con `claude`; aceptar el diálogo de confianza del proyecto.
2. Instalar los plugins del proyecto (los de fuentes externas no se instalan solos):
   ```bash
   claude plugin marketplace add anthropics/claude-plugins-official   # si aún no está registrado
   claude plugin marketplace add google-gemini/gemini-skills
   for p in expo supabase context7 revenuecat typescript-lsp frontend-design security-guidance \
            superpowers github playwright sentry stripe resend; do
     claude plugin install "$p@claude-plugins-official" --scope project
   done
   claude plugin install gemini-skills@gemini-skills --scope project
   ```
3. Variables en tu shell (no en archivos del repo): `SUPABASE_PROJECT_REF`, `GITHUB_PERSONAL_ACCESS_TOKEN`.
4. Autenticar los MCP con OAuth desde `/mcp` (Supabase, Expo, RevenueCat, Sentry, Stripe, Resend).
5. `npm i -g typescript-language-server typescript` para el plugin TypeScript.
6. `bash scripts/check-ecosystem.sh` y `claude mcp list`.
