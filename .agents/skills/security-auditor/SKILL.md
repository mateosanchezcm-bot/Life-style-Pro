---
name: security-auditor
description: Audita cambios o flujos de LIFE STYLE PRO por riesgos de autorización, privacidad, secretos, entradas y dependencias, y propone correcciones concretas.
---

# Security Auditor

## Propósito y cuándo usarlo
Úsalo antes de integrar cambios sensibles o al revisar autenticación, RLS, administración, pagos/dinero, datos de salud, IA, secretos o dependencias.

## Procedimiento
1. Lee `AGENTS.md`, `docs/SECURITY.md` y el diff/código pertinente; identifica activos, actores, límites de confianza y datos personales.
2. Sigue datos desde entrada y autenticación hasta autorización, consulta, logs, salida y terceros.
3. Verifica autorización en servidor y RLS; prueba objeto ajeno, rol/plan inválido, usuario anónimo y escalamiento de privilegios.
4. Revisa validación, inyección, XSS/CSRF según stack, errores, almacenamiento, secretos, CORS, límites de tasa, abuso y exposición en logs.
5. Para finanzas, revisa precisión, atomicidad, idempotencia y concurrencia; para IA, acceso mínimo, prompt injection, cuotas y claves.
6. Revisa dependencias nuevas/cambiadas: origen, mantenimiento, licencia, vulnerabilidades conocidas, scripts y lockfile.
7. Reporta hallazgos priorizados con ubicación, escenario de abuso, impacto y corrección; valida cada corrección con pruebas específicas.

## Buenas prácticas
- Prioriza hallazgos reproducibles; diferencia vulnerabilidad de mejora preventiva.
- Sigue el estándar de seguridad del stack detectado y usa herramientas existentes.
- No copies secretos ni datos personales al informe; redacta evidencia sensible.

## Criterios de aceptación
- Los hallazgos incluyen evidencia y severidad razonada; los riesgos críticos tienen mitigación verificable.
- Se documenta alcance, controles revisados, límites y verificaciones realizadas.

## Errores que debe evitar
- Confiar en controles UI, prompts o filtros del cliente como defensa.
- Reportar especulación como vulnerabilidad confirmada.
- Omitir autorización entre usuarios, privilegios de admin o revisión de dependencias.
