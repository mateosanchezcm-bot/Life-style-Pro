---
name: supabase-postgres-rls
description: Diseña cambios de PostgreSQL y Supabase con migraciones seguras, RLS por usuario y pruebas de autorización.
---

# Supabase / PostgreSQL / RLS

## Propósito y cuándo usarlo
Úsalo al cambiar tablas, funciones SQL, consultas, autenticación, Storage, políticas RLS o migraciones en `supabase/`.

## Procedimiento
1. Lee `supabase/config.toml`, migraciones, seeds, tipos y pruebas actuales; confirma versión y herramientas instaladas.
2. Identifica actores, propietario/tenant, operaciones permitidas, integridad requerida y exposición por API.
3. Diseña la migración nueva con claves foráneas, restricciones, índices, tipos y defaults apropiados; conserva las migraciones compartidas.
4. Habilita RLS en tablas expuestas. Formula políticas de mínimo privilegio para SELECT/INSERT/UPDATE/DELETE; valida `auth.uid()` y pertenencia/rol desde fuentes confiables.
5. Mantén privilegios `service_role` solo en servidor. Revisa `SECURITY DEFINER`, search path fijo, permisos de ejecución y funciones que puedan eludir RLS.
6. Añade pruebas SQL que cubran dueño, usuario distinto, anónimo, admin autorizado y cambios de rol/plan; verifica lecturas y escrituras.
7. Valida migración, consultas y tipos con comandos ya existentes; documenta backfill, compatibilidad y reversión.

## Buenas prácticas
- Denegar por defecto y limitar columnas/operaciones expuestas.
- Usa `numeric` para cantidades exactas y transacciones para invariantes financieras.
- Mantén policies legibles, explícitas y revisables; indexa columnas usadas por policies y relaciones.
- Evita filtrar PII y secretos desde vistas, RPC o errores SQL.

## Criterios de aceptación
- Migración ordenada y compatible, restricciones correctas, RLS activo y autorización comprobada con identidades distintas.
- Ninguna clave privilegiada llega a móvil o navegador; tipos, seeds y docs pertinentes están alineados.

## Errores que debe evitar
- Confiar en filtros de cliente como aislamiento.
- Usar una política amplia `true`, rol declarado por cliente o `service_role` en frontend.
- Editar historia aplicada, omitir pruebas de acceso denegado o usar `float` para dinero.
