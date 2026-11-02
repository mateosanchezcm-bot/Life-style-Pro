---
name: lsp-ecosistema
description: Audita y verifica el ecosistema de desarrollo de LIFE STYLE PRO - plugins, servidores MCP, skills, variables de entorno y herramientas locales - y explica cómo dejar listo el entorno de un miembro del equipo. Usar cuando se pida "verificar el entorno", "qué falta instalar", "onboarding", "auditar plugins o MCP", "por qué no conecta el MCP" o tras cambiar `.mcp.json` o `.claude/settings.json`.
disable-model-invocation: false
---

# Ecosistema de desarrollo

Referencia completa: `docs/ECOSISTEMA.md` (inventario, prioridades, riesgos).

## Verificación

1. Ejecuta `bash scripts/check-ecosystem.sh`. Comprueba JSON válidos, herramientas locales y si
   las variables necesarias están definidas **sin mostrar sus valores**.
2. `claude mcp list` para el estado de cada servidor (conectado, requiere autenticación, falló).
3. `/plugin` para ver qué plugins del proyecto están instalados.

## Reglas

- No añadir servidores MCP ni plugins sin entrada en `docs/ECOSISTEMA.md` (función, prioridad,
  riesgo) y revisión en PR.
- Credenciales: siempre `${VAR}` en `.mcp.json`; nunca valores literales.
- Lo personal (servidores extra, permisos más amplios) va en `.claude/settings.local.json`
  o en ámbito `local`, nunca en los archivos compartidos.
- No modificar `~/.claude/settings.json` ni `~/.claude.json` de nadie sin permiso explícito.
- No reinstalar Filesystem MCP ni Sequential Thinking: están descartados por duplicados.
