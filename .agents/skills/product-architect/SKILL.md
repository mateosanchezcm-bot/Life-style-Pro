---
name: product-architect
description: Define alcance, módulos, contratos y arquitectura de LIFE STYLE PRO antes de cambios de producto o decisiones entre apps y paquetes.
---

# Product Architect

## Propósito y cuándo usarlo
Convierte una necesidad de producto en una decisión implementable que encaje con el monorepo de LIFE STYLE PRO. Úsalo para nuevas funciones, límites entre `apps/mobile`, `apps/admin`, `packages/*` y Supabase, o cambios de arquitectura.

## Procedimiento
1. Lee `AGENTS.md`, README y los documentos existentes de arquitectura, modelo de datos y matriz de funciones; inspecciona los manifiestos y código implicado.
2. Separa hechos comprobados, supuestos y preguntas abiertas. No infieras framework ni capacidades por los nombres de carpetas.
3. Define usuario, problema, alcance, estados, errores, datos tratados y criterios de éxito. Incluye roles, planes y permisos de módulos si corresponde.
4. Traza flujo UI → contratos/validación → servicio/dominio → persistencia; asigna cada responsabilidad al paquete ya existente más cercano.
5. Evalúa privacidad, aislamiento, RLS, integridad financiera/salud, accesibilidad, fallos y coste operativo.
6. Propón el cambio mínimo, impactos de datos/APIs, migración, pruebas y documentos que cambian. Registra decisiones duraderas en `docs/ARCHITECTURE.md` cuando exista.

## Buenas prácticas
- Conserva las tecnologías existentes; registra una decisión técnica antes de una migración justificada.
- Define contratos compartidos sin mover lógica de dominio a componentes UI.
- Diseña permisos en servidor y base de datos; considera estados degradados y compatibilidad con datos existentes.

## Criterios de aceptación
- Alcance, responsabilidades, contratos, riesgos, permisos y pruebas quedan claros y consistentes con el repositorio.
- Las decisiones distinguen evidencia de supuestos y no crean módulos/abstracciones sin necesidad.

## Errores que debe evitar
- Inventar frameworks, dependencias, métricas o requisitos.
- Diseñar toda la plataforma para resolver una función pequeña.
- Tratar ocultar un botón como autorización o ignorar migraciones y compatibilidad.
