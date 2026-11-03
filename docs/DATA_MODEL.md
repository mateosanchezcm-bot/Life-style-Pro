# Modelo de datos

## Identidad

- `auth.users` (Supabase Auth): identidad y credenciales.
- `profiles.id` → `auth.users.id`: perfil, correo sincronizado por trigger, nombre, locale `es-PE`, moneda `PEN`.
- `user_roles.user_id` → `auth.users.id`: roles `user`, `admin`, `owner`; una fila por usuario y rol. Bootstrap es la única vía inicial para owner.

## Catálogo y acceso

- `modules.key`: `finance`, `fitness`, `nutrition`, `habits`; activación global.
- `plans.id`: Free y Pro, estado, moneda PEN y precio en unidades menores. Precio Pro permanece nulo hasta definirse.
- `plan_entitlements(plan_id, module_key)`: acceso por plan y límites JSON.
- `user_subscriptions.user_id`: plan actual, estado, proveedor y verificación de pago. Único registro vigente por usuario en esta fase; historial de eventos de cobro queda para integración de billing.
- `feature_flags.key`: flags por función vinculables a módulos.
- `audit_logs`: cambios de administración escritos por triggers con actor, tabla afectada y snapshots del catálogo/roles.

## Finanzas — Fase 2

- `finance_accounts`: cuentas manuales PEN del usuario; `opening_balance_minor` guarda el saldo inicial y `account_type=credit_card` representa la deuda inicial como importe negativo. El usuario puede crear cuentas; los saldos iniciales quedan fijos después de crearlas.
- `finance_categories`: categorías de ingresos/gastos del usuario; cada usuario recibe 11 categorías iniciales. Las categorías del sistema no se pueden cambiar; el usuario puede crear categorías propias.
- `finance_transactions`: libro de movimientos con tipo `income`, `expense` o `transfer`, importe exacto en céntimos PEN, fecha local y nota opcional. Una transferencia es un único asiento con cuenta de origen y destino y actualiza ambos saldos dentro de la misma fila/transacción.
- `finance_budgets`: límite mensual por categoría de gasto, con una fila por categoría y primer día del mes.
- `finance_debts`: acuerdos privados entre el usuario y una contraparte, con importe original y saldo pendiente exactos en céntimos PEN, condiciones opcionales y estado. La app no puede escribir ni editar el saldo directamente.
- `finance_debt_events`: historial inmutable de pagos y liquidaciones. `finance_record_debt_payment(...)` bloquea la deuda y reduce el saldo en la misma transacción; no crea un gasto del libro financiero. Una clave de idempotencia evita duplicar un pago ante reintentos.
- `finance_debt_agreement_events`: snapshots append-only de la creación y cambios reales a condiciones/estado de un acuerdo de deuda; un trigger los registra en la misma transacción.
- `finance_negotiable_expenses`: gastos revisables enlazables a una transacción de gasto existente del mismo usuario. El delta entre importe actual y objetivo es potencial; `confirmed_savings_minor` es un dato separado y no modifica por sí solo el presupuesto ni el libro.
- `finance_account_balances`, `finance_transaction_rows` y `finance_budget_rows`: vistas acotadas por `auth.uid()` y acceso al módulo. Los importes se convierten a texto en SQL para evitar perder precisión al decodificar JSON en JavaScript.
- `finance_month_summary(month)`: agrega ingresos y gastos por categoría en PostgreSQL; devuelve los importes como texto decimal exacto.
- El panel de análisis usa los resúmenes mensuales existentes y vistas/RLS de cuentas, deudas, eventos de deuda y negociaciones. Un motor determinista en cliente (inanceAnalysis.ts, aritmética entera BigInt) separa filas **reales** (libro), **planificadas** (límites mensuales) y **estimadas** (proyección). El saldo histórico de fin de mes se reconstruye hacia atrás desde el saldo PEN actual con el neto mensual del libro, solo cuando el período termina en el mes actual. La deuda pendiente histórica se deriva de importe original menos eventos. Las proyecciones a 3/6/12 meses usan el promedio del período con escenarios base, conservador (ingresos −10 %, gastos +10 %) u optimista (gastos −10 %) y un simulador temporal (variación % de ingresos/gastos y ahorro mensual); la deuda se amortiza con la cuota registrada e interés anual simple mensual. Nada de esto se persiste ni invoca RPC de escritura. La tabla tipo Excel se exporta a CSV con importes decimales exactos mediante el menú nativo de compartir. Cada deuda muestra su historial de amortización (saldo restante tras cada pago/liquidación).
- `finance_create_transaction(...)`: RPC transaccional que deriva el propietario de `auth.uid()`, valida titularidad/categoría/cuenta y hace idempotentes los reintentos con la misma clave y payload.
- `finance_void_transaction(id)`: anula un asiento sin borrar historial; la vista de saldo lo excluye y un reintento de anulación no tiene efectos extra.
- `finance_upsert_budget(...)`: valida que la categoría sea de gasto y guarda el límite mensual con upsert atómico.
- `finance_create_debt(...)`, `finance_update_debt(...)`, `finance_record_debt_payment(...)` y `finance_settle_debt(...)`: operaciones de servidor con validación de titular, control de saldo y auditoría de eventos.
- `finance_upsert_negotiable_expense(...)`: valida propiedad de la transacción vinculada, persistencia de datos y confirmación de ahorro solo para acuerdos alcanzados.

Por alcance, el módulo soporta registro manual únicamente en PEN. No integra bancos, conversión de moneda, cargos automáticos ni operaciones recurrentes; la exportación es CSV del análisis. El análisis permite filtrar este mes y 3/6/12 meses; no tiene rango personalizado ni vista anual dedicada. El saldo histórico es una reconstrucción agregada (no por cuenta) y la amortización proyectada no modela comisiones ni calendarios bancarios. Los pagos de acuerdos son historial separado del libro contable; el panel los presenta aparte y no los descuenta nuevamente del saldo de cuentas. Los movimientos de la pantalla principal se consultan por mes; muestra los últimos 50 del periodo y el resumen se agrega en PostgreSQL sin límite de filas de cliente.

El asistente financiero (Edge Function `finance-assistant`, ver `docs/AI_COACH.md`) lee con el JWT del usuario y RLS solo cuentas, categorías, deudas activas y totales de los últimos 3 meses; no lee notas de movimientos ni guarda conversaciones. Gemini solo interpreta: las cifras salen de un cálculo determinista del backend y cada propuesta (movimiento o pago de deuda) se valida contra filas del propio usuario. La función nunca escribe; el usuario confirma y la app invoca `finance_create_transaction` o `finance_record_debt_payment`, que vuelven a validar titularidad. `private.finance_ai_usage` y `consume_finance_ai_request()` aplican el flag `finance.ai_assistant` y la cuota horaria `ai_requests_per_hour` del entitlement Finanzas (10 por defecto).

## Invariantes

- Roles son independientes de metadatos editables de Auth.
- El trigger de registro asigna rol `user` y plan Free; las operaciones privilegiadas no se exponen por RPC a `anon` o `authenticated`.
- `private.has_module_access` exige módulo/plan activos, entitlement y suscripción vigente; planes de pago además requieren `payment_verified`.
- Email no se puede cambiar desde la API de perfiles; el cambio pasa por Supabase Auth.
- Dinero en `numeric(20,0)` de unidades menores PEN; no se usa `real`, `double precision` ni aritmética IEEE-754.
- Saldos son derivados del saldo inicial y del libro; nunca se guardan saldos recalculados parcialmente.
- El cliente no puede insertar, editar ni borrar asientos. Correcciones son anulaciones y un asiento nuevo; las transferencias se reflejan de forma atómica.
- RPCs y vistas financieras exigen usuario autenticado, acceso al módulo y titularidad. El rol owner/admin de LIFE STYLE PRO no otorga acceso a las finanzas personales.
- Categorías y cuentas de otro usuario no se pueden asociar; presupuestos solo aceptan categorías activas de gasto del mismo usuario.
- El seguimiento de salud aplica las unidades y reglas de acceso descritas en la sección de Fase 3. El recomendador local de ejercicios no lee ni persiste historial personal; un coach conversacional contextualizado queda para una fase posterior.

## Salud — Fase 3

- `workout_logs` conserva cada sesión: fecha local, duración opcional y snapshot JSON de ejercicios, series y repeticiones. Editar un registro no depende de un catálogo mutable.
- `fitness_routines` conserva plantillas privadas reutilizables con nombre y snapshots de ejercicio, series y repeticiones. `exerciseId` referencia el catálogo RepDB solo como metadato; el historial mantiene su propio nombre y valores aunque cambie el catálogo. `location` opcional (`home` | `gym`) distingue rutinas de casa y gimnasio; el coach IA puede guardar su recomendación completa (hasta 6 ejercicios) como rutina tras una acción explícita del usuario. Las estadísticas de progreso (sesiones 7/30 días, minutos, volumen = series × repeticiones, sesiones por semana y ejercicios frecuentes) se calculan en cliente desde los últimos 70 días de `workout_logs`, sin estimaciones.
- `fitness_training_plans` define días de semana, rango local de fechas y snapshot de rutina. `fitness_scheduled_sessions` materializa una fila por sesión prevista al crear el plan; abrir el calendario no crea ni altera sesiones. Los cambios de fecha preservan el día original y completar enlaza una sola fila al historial `workout_logs` dentro de una RPC.
- `body_measurements` conserva peso en kg y cintura en cm como `numeric` exacto de escala 2, además de fecha y procedencia (`self_reported` o `device`). Una fila requiere al menos una medida.
- `body_measurements` también guarda `body_fat_pct` (%), `muscle_mass_kg` y `height_cm`; `bmi` es una columna generada en PostgreSQL a partir de peso y altura de la misma fila y el cliente no puede escribirla. Una fila exige al menos peso, cintura, grasa o músculo (la altura sola no cuenta).
- `body_metrics` guarda indicadores de composición: grasa visceral (nivel), BMR (kcal enteras), agua corporal (%), masa ósea (kg), edad metabólica y frecuencia cardiaca en reposo, con fecha y procedencia (`self_reported`, `device`, `estimated`). Son estimaciones de báscula o del usuario, no resultados clínicos.
- `workout_logs` es la tabla de sesiones de entrenamiento (equivale a `workout_sessions`); no se duplica. `exercise_logs` guarda el detalle por serie de una sesión: orden del ejercicio, nombre, `exerciseId` opcional, número de serie, repeticiones, carga en kg (`numeric`, nula para peso corporal), RPE opcional y calentamiento. Una FK compuesta `(owner_id, workout_log_id)` impide colgar series de una sesión ajena y borrar la sesión borra sus series. El snapshot JSON de `workout_logs.exercises` sigue siendo el resumen que usa la app hoy.
- `nutrition_entries` es el diario de calorías y macronutrientes (equivale a `nutrition_logs`); no cambia en esta fase.
- `body_photos` guarda metadatos de fotos de progreso (fecha, pose `front`/`side`/`back`/`other`, notas y enlace opcional a una medición). El archivo vive en el bucket privado de Storage `body-photos` (10 MB, JPEG/PNG/WebP/HEIC) bajo `<owner_id>/<archivo>`; un check exige que `storage_path` esté en la carpeta del dueño y las políticas de `storage.objects` limitan lectura/subida/borrado a esa carpeta y al flag de fitness. La app borra el objeto antes que la fila y sirve las imágenes con URLs firmadas de corta duración.
- `fitness_goals` guarda objetivos con tipo (`weight`, `body_fat`, `muscle_mass`, `waist`, `strength`, `workout_frequency`, `calories`, `custom`), unidad, valor inicial opcional, valor objetivo, fecha de inicio y fecha objetivo (máximo 10 años), estado (`active`, `achieved`, `abandoned`) y fecha de logro. Un objetivo de fuerza exige nombre de ejercicio.
- `nutrition_entries` registra comidas con porción en gramos, kcal, proteína, carbohidratos, grasa, fibra opcional y fuente (`label`, `estimated`, `measured`). Los valores quedan como snapshot decimal. El tipo agua registra ml enteros en una fila separada.
- Cada tabla exige `owner_id = auth.uid()` y su feature flag habilitado en RLS. Los roles de plataforma, incluido owner/admin, no permiten leer registros de salud.
- La biblioteca de ejercicios se consulta como contenido público directamente desde RepDB; no se copia su dataset en tablas del producto. La app limita las imágenes al host y rutas oficiales y conserva la atribución indicada en `docs/EXERCISE_CATALOG.md`.
- En la primera entrega Free habilita seguimiento básico de fitness y nutrición. El diario no prescribe objetivos médicos ni una ingesta de agua clínica.

## JARVIS — Entrega 1

- El módulo `habits` del catálogo se muestra como **JARVIS** y se habilita en Free. Flags: `habits.daily_tracking` (hábitos) y `jarvis.planner` (agenda y tareas).
- `profiles.timezone`: zona IANA del usuario (por defecto `America/Lima`), validada contra `pg_timezone_names`. Resuelve «hoy» y las fechas relativas.
- `calendar_events`: citas con `starts_at`/`ends_at` (`timestamptz`), zona horaria de origen, lugar, participantes, estado (`confirmed`/`cancelled`) y procedencia (`app`, `assistant`, `voice`). Máximo 31 días de duración.
- `jarvis_tasks`: tareas con prioridad, vencimiento opcional y estado; `completed_at` existe si y solo si la tarea está hecha.
- `habits` (meta semanal 1–7, nombre activo único sin distinguir mayúsculas) y `habit_logs` (una fila por hábito y día local, FK compuesta con el dueño).
- Los clientes solo leen estas tablas (RLS por `owner_id` + flag). Toda escritura pasa por RPC que derivan el dueño de `auth.uid()`: `jarvis_create_event` y `jarvis_create_task` (clave de idempotencia; misma clave con otro contenido = error), `jarvis_update_event`, `jarvis_cancel_event`, `jarvis_set_task_status`, `jarvis_create_habit` (reintento devuelve el mismo hábito), `jarvis_archive_habit`, `jarvis_log_habit` (marcar/desmarcar idempotente, solo hoy o los últimos 60 días).
- `jarvis_event_conflicts(desde, hasta)` lista citas solapadas; `jarvis_briefing(día)` devuelve en JSON las citas, hasta 10 tareas abiertas (prioridad y vencidas) y los hábitos del día. Son la base del asistente y de OpenJarvis; nada se estima.

## JARVIS — Entrega 2 (avisos)

- `profiles.briefing_enabled`, `briefing_time` (hora local, por defecto 06:30) y `event_reminder_minutes` (0–1440, por defecto 15; 0 desactiva). Se sincronizan entre dispositivos por el perfil.
- Los avisos son **notificaciones locales** (`expo-notifications`): cada dispositivo reconstruye su plan desde las citas y tareas de los próximos 8 días con `reminderPlan.ts` (determinista y probado): un resumen matutino por día durante 7 días con conteos reales, un aviso antes de cada cita y uno al vencer cada tarea, máximo 60 (límite de iOS: 64). Funcionan con la app cerrada en Android e iOS. Un cambio hecho en otro dispositivo se refleja al abrir la app en este. La web no tiene avisos.
- Pendiente: push desde el servidor (Expo Push + tokens de dispositivo + `pg_cron`) para avisar sin abrir la app tras cambios en otro dispositivo; requiere development build con EAS.

## JARVIS — Entrega 3 (voz)

- Sin cambios de esquema. La voz usa `expo-speech` (respuestas habladas) y `expo-speech-recognition` 3.1.3 (dictado, versión para SDK 55; en web usa la Web Speech API del navegador). El micrófono solo se activa al tocar el orbe; no se guarda audio.
- `voiceCommand.ts` interpreta órdenes en español sin IA ni red (citas con día y hora relativos, tareas con prioridad, hábitos hechos, «qué tengo hoy») y devuelve `unknown` en vez de adivinar. Toda acción se confirma («¿Confirmo, señor?») antes de llamar a las RPC `jarvis_*`. Gemini se añadirá al final para órdenes libres.
- Wake word «OK JARVIS» con la app cerrada sigue fuera de alcance (ver plan: Android con detector local, iPhone con Siri/Atajos).
