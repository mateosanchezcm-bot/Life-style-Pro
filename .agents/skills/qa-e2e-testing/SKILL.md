---
name: qa-e2e-testing
description: Diseña pruebas unitarias, integración y E2E para flujos de móvil, administración, Supabase y aislamiento de usuarios.
---

# QA / E2E Testing

## Propósito y cuándo usarlo
Úsalo para planificar o añadir cobertura de una función, cambio de persistencia, permisos o regresión de los flujos críticos.

## Procedimiento
1. Inspecciona scripts, runner, fixtures, configuración CI y pruebas existentes; utiliza las herramientas ya elegidas.
2. Traduce criterios de aceptación en escenarios exitosos, errores, límites, permisos y estados de interfaz.
3. Coloca reglas puras en unit tests; interacciones de servicios, API y PostgreSQL/RLS en integration tests; recorridos representativos del usuario en E2E.
4. Para autorización, usa al menos dos usuarios y prueba lectura/escritura cruzada denegada, además de rol admin autorizado y no autorizado.
5. Para dinero cubre redondeo, moneda, duplicados, concurrencia y rollback; para salud cubre unidades/fechas; para IA cuotas, aislamiento y fallos.
6. Mantén fixtures deterministas, datos sintéticos y limpieza aislada. Evita depender de servicios externos reales si el proyecto ofrece dobles seguros.
7. Ejecuta verificaciones configuradas para el alcance y reporta comandos, resultados y límites; corrige las regresiones encontradas.

## Buenas prácticas
- Prueba comportamiento observable y permisos reales; evita acoplarse a detalles internos sin razón.
- Aísla datos por prueba, evita orden dependiente y registra fallos con contexto no sensible.
- Mantén pruebas E2E enfocadas en journeys críticos y deja combinaciones exhaustivas a niveles inferiores.

## Criterios de aceptación
- Cada criterio importante tiene cobertura en el nivel adecuado, incluida autorización denegada.
- Ejecuciones repetidas producen resultados estables y no requieren datos reales.

## Errores que debe evitar
- Probar solo el camino feliz o afirmar cobertura por tener tests que no ejercitan el control.
- Usar únicamente mocks para probar RLS o transacciones.
- Crear runner, CI o fixtures de gran alcance sin necesidad ni alineación con el repositorio.
