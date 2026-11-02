#!/usr/bin/env bash
# Verifica el ecosistema Claude Code de LIFE STYLE PRO sin mostrar secretos.
# Uso: bash scripts/check-ecosystem.sh
set -u
cd "$(dirname "$0")/.." || exit 1

fail=0
ok()   { printf '  \033[32mOK\033[0m   %s\n' "$1"; }
warn() { printf '  \033[33mFALTA\033[0m %s\n' "$1"; }
bad()  { printf '  \033[31mERROR\033[0m %s\n' "$1"; fail=1; }

echo "== Archivos de configuración"
for f in .claude/settings.json .mcp.json; do
  if node -e "JSON.parse(require('fs').readFileSync('$f','utf8'))" 2>/dev/null; then ok "$f es JSON válido"; else bad "$f no es JSON válido"; fi
done
if grep -Eq '"(sk|pk|rk)_(live|test)_|eyJ[A-Za-z0-9_-]{20,}|ghp_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{20,}' .mcp.json .claude/settings.json CLAUDE.md .env.example 2>/dev/null; then
  bad "posible secreto literal en archivos compartidos"
else ok "sin secretos literales en archivos compartidos"; fi
if git ls-files --error-unmatch .env .env.local >/dev/null 2>&1; then bad ".env versionado en git"; else ok ".env no versionado"; fi

echo "== Skills del proyecto"
n=0
for d in .claude/skills/*/; do
  if [ -f "$d/SKILL.md" ] && head -1 "$d/SKILL.md" | grep -q '^---$' && grep -q '^description:' "$d/SKILL.md"; then n=$((n+1)); else bad "skill sin frontmatter válido: $d"; fi
done
ok "$n skills con SKILL.md válido"

echo "== Herramientas locales"
for t in node npm git claude; do command -v "$t" >/dev/null && ok "$t $($t --version 2>/dev/null | head -1)" || warn "$t no instalado"; done
for t in npx python3 gh supabase eas typescript-language-server; do
  command -v "$t" >/dev/null && ok "$t" || warn "$t no instalado (ver docs/ECOSISTEMA.md)"
done

echo "== Variables para MCP/plugins (solo se comprueba si existen)"
for v in SUPABASE_PROJECT_REF GITHUB_PERSONAL_ACCESS_TOKEN; do
  if [ -n "${!v:-}" ]; then ok "$v definida"; else warn "$v no definida"; fi
done

echo
[ "$fail" -eq 0 ] && echo "Resultado: sin errores bloqueantes." || echo "Resultado: hay errores que corregir."
exit "$fail"
