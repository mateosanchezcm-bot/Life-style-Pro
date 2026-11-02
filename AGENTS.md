# LIFE STYLE PRO — instrucciones para agentes

## Estado y arquitectura

La estructura descrita en `README.md` y en la solicitud define el monorepo objetivo: `apps/mobile`, `apps/admin`, paquetes compartidos y Supabase. Antes de implementar, inspecciona el código y los manifiestos (`package.json`, configuración de cada app y Supabase) para confirmar frameworks, versiones, comandos y dependencias. La carpeta puede estar incompleta; no inventes un stack ni migres a Expo, Next.js u otro framework sin una decisión técnica documentada.

- Mantén límites por dominio en `apps/*/features`; reutiliza contratos, validación y lógica compartida desde `packages/*` cuando exista una necesidad real.
- Mantén UI, lógica de dominio, acceso a datos y validación separados. Evita dependencias circulares y duplicación de reglas.
- `apps/admin` es una superficie administrativa privilegiada: aplicar autorización en servidor y base de datos, además de ocultar controles en UI.
- Consulta `docs/ARCHITECTURE.md`, `DATA_MODEL.md`, `FEATURE_MATRIX.md`, `SECURITY.md` y `TESTING.md` cuando existan; actualiza los documentos afectados junto con el cambio.

## Seguridad, identidad y administración

- Deniega por defecto. Autoriza cada operación en el servidor; nunca confíes en identificadores, roles, planes ni permisos enviados por el cliente.
- Aísla filas por usuario/tenant en cada consulta y política RLS. Prueba acceso permitido y denegado, incluyendo intentos de leer o modificar datos ajenos.
- Administra roles, planes y permisos de módulos mediante reglas explícitas y verificadas en servidor/RLS. La UI solo refleja los permisos; no los concede.
- Valida entradas en límites de confianza, usa consultas parametrizadas, limita privilegios y no registres secretos ni datos personales innecesarios.
- No guardes secretos en el repositorio. Mantén `.env.example` sin valores reales y documenta únicamente nombres y propósito de variables.
- Para funciones de IA, envía solo datos necesarios, aplica consentimiento y límites de uso/coste, valida salidas antes de actuar y mantén claves exclusivamente en el servidor.

## Finanzas, salud y datos personales

- No uses `float`/`double` para dinero. Representa importes en unidades menores enteras o con decimal exacto (`numeric` en PostgreSQL y una librería decimal en aplicación); define moneda, escala y redondeo.
- Ejecuta transferencias, movimientos y actualizaciones de saldos en transacciones atómicas, con restricciones de integridad e idempotencia cuando haya reintentos. No derives el saldo con operaciones parciales expuestas al cliente.
- Conserva unidades, zona horaria, fecha de registro y procedencia para medidas, rutinas y nutrición. Valida rangos y conversiones; no presentes estimaciones como mediciones clínicas.
- Trata finanzas, salud y conversaciones del coach como datos sensibles: limita acceso, retención, exposición en logs y uso por servicios externos.

## Código y dependencias

- Sigue el lenguaje, formato, lint, tipado y patrones ya adoptados por cada paquete. Si faltan, acuerda el estándar antes de añadir tooling amplio.
- Prefiere cambios pequeños, módulos con responsabilidad clara, tipos explícitos en límites y errores accionables. No añadas abstracciones sin un caso de uso concreto.
- Revisa necesidad, mantenimiento, licencia, compatibilidad y avisos de seguridad antes de añadir o actualizar dependencias. Mantén el lockfile sincronizado; evita actualizaciones masivas no relacionadas.
- No alteres contratos públicos, datos persistidos o comportamiento de permisos sin documentar compatibilidad y migración.

## PostgreSQL y migraciones

- Añade cambios de esquema como nuevas migraciones ordenadas e inmutables en `supabase/migrations/`; no edites una migración ya aplicada salvo que el historial del proyecto demuestre que es local y aún no compartida.
- Toda tabla con datos de usuario debe tener claves y restricciones apropiadas, RLS habilitado, políticas explícitas y pruebas de autorización. No expongas `service_role` al cliente.
- Diseña migraciones repetibles donde la herramienta lo requiera, con índices y restricciones acordes a consultas y consistencia. Incluye estrategia de backfill/rollback cuando corresponda.
- Actualiza `seed.sql`, tipos/contratos derivados y pruebas SQL afectadas. Revisa el efecto sobre datos existentes antes de aplicar.

## Pruebas obligatorias y regresiones

Antes de cambiar código, identifica los comandos existentes en `package.json` y las convenciones del paquete. No inventes comandos ni afirmes que una prueba pasó si no se ejecutó.

- Cambios de lógica: pruebas unitarias para reglas, límites y errores.
- Cambios de persistencia, autorización o integración: pruebas de integración con PostgreSQL/Supabase que cubran políticas RLS y separación entre usuarios.
- Flujos principales de móvil y administración: pruebas E2E de éxito, errores, permisos y estados vacíos/carga relevantes.
- Cambios de esquema: validación de migración y pruebas SQL disponibles, además de regresión de contratos afectados.
- Ejecuta las verificaciones pertinentes ya configuradas (format, lint, tipos, pruebas). Si faltan, registra la brecha en el informe; no agregues infraestructura de pruebas por defecto.

## Cambios operativos

- Para cambios que afecten usuarios existentes, define compatibilidad, despliegue y recuperación antes de liberar. No ejecutes cambios destructivos sobre datos ni servicios externos sin autorización explícita.
- Mantén documentación de arquitectura, modelo, seguridad, matriz de funciones y pruebas alineada con el comportamiento real.

## Commits

- Usa Conventional Commits (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`) con asunto breve, imperativo y específico; añade scope cuando aclare el paquete (`feat(mobile): ...`).
- No mezcles cambios funcionales independientes. Incluye migraciones, pruebas y documentación relacionadas en el mismo cambio lógico.
- No crees commits salvo que el usuario lo solicite o el flujo de trabajo establecido en el repositorio lo requiera.

## Definición de terminado

Un cambio está terminado cuando cumple el comportamiento solicitado, respeta límites de paquetes y autorización, cubre los casos de prueba pertinentes, pasa las verificaciones configuradas o declara claramente los bloqueos, incluye migración y documentación cuando aplique, y no introduce secretos, cambios ajenos ni regresiones conocidas.

## Skills del proyecto

Invoca `$product-architect`, `$premium-mobile-ui`, `$supabase-postgres-rls`, `$personal-finance-engine`, `$fitness-nutrition-engine`, `$ai-coach-engineering`, `$security-auditor` o `$qa-e2e-testing` para los flujos especializados descritos en `.agents/skills/`. Lee su `SKILL.md` si la invocación por nombre no está disponible en la sesión. Los skills complementan estas reglas y no las reemplazan.

## Integración Ruflo

Para tareas complejas o de varios archivos, busca y usa los MCP de Ruflo disponibles mediante ToolSearch. Considera `memory_store`, `memory_search`, `hooks_route`, `swarm_init` y `agent_spawn` según corresponda; revisa cualquier sugerencia de patrón marcada `[INTELLIGENCE]` antes de trabajar. Usa coordinación multiagente solo cuando la tarea o el usuario la soliciten explícitamente.
