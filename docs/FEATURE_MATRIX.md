# Matriz de funciones

| Módulo          | Catálogo |                                                                      Estado inicial |            Acceso Free |           Acceso Pro | Interfaz                         |
| --------------- | -------- | ----------------------------------------------------------------------------------: | ---------------------: | -------------------: | -------------------------------- |
| Finanzas        | Sí       |                       Límites mensuales, acuerdos de deuda y gastos negociables PEN | Habilitado por defecto | Preparado, sin cobro | Implementado                     |
| Fitness         | Sí       | Sesiones, rutinas casa/gimnasio (manuales e IA), calendario, estadísticas y medidas | Habilitado por defecto |            Preparado | Implementado                     |
| Nutrición       | Sí       |                                             Comidas, snapshots nutricionales y agua | Habilitado por defecto |            Preparado | Implementado                     |
| JARVIS (habits) | Sí       |                                           Agenda, tareas, hábitos y resumen del día | Habilitado por defecto |            Preparado | Implementado (sin voz ni IA aún) |

## Foundation

| Capacidad                                                                                                                           | Estado                                                                            |
| ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Registro, inicio de sesión, recuperación                                                                                            | Implementado con Supabase Auth                                                    |
| Inicio protegido y navegación móvil                                                                                                 | Implementado; módulos futuros explicitan su estado                                |
| Console owner/admin y roles                                                                                                         | Implementado con comprobación servidor/RLS                                        |
| Catálogo de módulos, planes y permisos                                                                                              | Implementado; escritura de owner                                                  |
| Audit log de administración                                                                                                         | Implementado por triggers SQL                                                     |
| Compra Apple/Google/Stripe                                                                                                          | No implementada; ninguna compra se declara verificada                             |
| Cuentas, ingresos/gastos, transferencias, presupuestos mensuales, deudas/pagos y gastos negociables                                 | Implementado con importes exactos, RPC y RLS                                      |
| Análisis financiero móvil: flujos, saldo y deuda históricos, presupuesto vs. real, proyecciones 3/6/12, escenarios, simulador y CSV | Implementado sobre datos agregados existentes; alcance y límites en DATA_MODEL.md |
| Sincronización bancaria, cambio de moneda y movimientos recurrentes                                                                 | Fuera de alcance de Finanzas v1                                                   |
| Asistente financiero IA: propuestas confirmables, sin historial guardado                                                            | Implementado; requiere GEMINI_API_KEY en secretos de Edge Functions               |
| Coach conversacional con historial, planes médicos, catálogo de alimentos y sincronización de wearables                             | Fuera de alcance; recomendador de ejercicios por IA disponible                    |
