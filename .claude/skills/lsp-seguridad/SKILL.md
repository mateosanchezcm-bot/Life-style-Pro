---
name: lsp-seguridad
description: Checklist de seguridad y privacidad de LIFE STYLE PRO para revisar cambios antes de un PR o un despliegue - secretos, RLS, Edge Functions, IA, pagos, datos de salud y finanzas, dependencias. Usar cuando se pida "revisión de seguridad", "auditar", "¿es seguro?", "antes de mergear", "preparar release" o se toquen auth, pagos, RLS o datos sensibles.
---

# Revisión de seguridad

Complementa al plugin `security-guidance` (avisos automáticos). Revisa el diff y marca cada punto.

## Secretos
- [ ] Ningún secreto en código, commits, logs ni variables `EXPO_PUBLIC_*`.
- [ ] `.env*` sin commitear; nuevas variables añadidas por nombre a `.env.example`.
- [ ] Secretos del servidor solo vía `supabase secrets` / entorno del host.

## Supabase
- [ ] RLS activada en toda tabla nueva, con políticas para select/insert/update/delete.
- [ ] Probado con un segundo usuario: no ve ni modifica datos ajenos.
- [ ] `service_role` solo dentro de Edge Functions; nunca devuelto al cliente.
- [ ] Buckets de Storage privados para fotos y documentos; URLs firmadas.
- [ ] Migraciones revisadas; nada aplicado a producción sin aprobación humana.

## Edge Functions
- [ ] Verifican JWT (o firma del webhook) y validan la entrada con zod.
- [ ] Límite de peticiones en IA, auth y envío de emails.
- [ ] Errores sin filtrar detalles internos ni datos personales.

## IA
- [ ] Entrada del usuario separada del system prompt; acciones con efectos requieren confirmación.
- [ ] Salidas estructuradas validadas antes de usarse.
- [ ] Sin datos sensibles innecesarios en prompts ni en logs.

## Pagos
- [ ] Webhooks idempotentes con firma verificada; acceso decidido en el servidor.

## Cliente y dependencias
- [ ] Datos sensibles locales en `expo-secure-store`, no en AsyncStorage.
- [ ] `npm audit` sin vulnerabilidades altas sin justificar.
- [ ] Analítica y Sentry sin datos de salud/finanzas (scrubbing configurado).

Informa: puntos fallidos con archivo y línea, severidad (S1–S4) y la corrección propuesta.
