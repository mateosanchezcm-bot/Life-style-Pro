# Coach de fitness con IA

El coach de Fitness solicita recomendaciones estructuradas al usuario actual por medio de la Edge Function `fitness-coach`. La app no llama directamente a proveedores de modelos ni incluye credenciales del proveedor en el bundle.

## Privacidad y límites

- Solo se envían objetivo, nivel, minutos, equipo y hasta 50 ejercicios públicos candidatos (ID, nombre, dificultad, equipo y músculos principales). No se envían identidad, historial, medidas, rutinas guardadas, comidas, tokens ni conversaciones.
- La petición solo inicia tras tocar **Recomendar ejercicios**. La interfaz compacta mantiene las preferencias bajo **Personalizar**.
- La función exige JWT válido, valida las entradas, comprueba el permiso `fitness.ai_coach`, aplica atómicamente el límite del entitlement Fitness del plan del usuario y limita la salida a IDs del catálogo, campos y rangos permitidos.
- El propietario configura el límite por plan desde Administración > Planes: `0` desactiva el coach; se aceptan de `0` a `120` solicitudes por usuario y hora. La migración asigna `10` a cada plan existente para conservar el comportamiento. El límite es una cuota de frecuencia, no un presupuesto monetario; no habilites planes de pago hasta definir y verificar su presupuesto de proveedor.
- Las solicitudes web requieren un origen exacto incluido en `FITNESS_COACH_ALLOWED_ORIGINS`. No uses comodines. Para Expo local configura `http://localhost:8081,http://127.0.0.1:8081`; agrega el origen web de producción al desplegar.
- Las credenciales del modelo viven en secretos de Edge Functions, nunca en `EXPO_PUBLIC_*`, `NEXT_PUBLIC_*`, el repositorio o el cliente. Una credencial expuesta en captura debe revocarse y reemplazarse antes de probar.
- Para producción, usa el nivel de API vinculado a facturación: el nivel gratuito puede usar prompts y respuestas para mejorar productos. Revisa las [condiciones de datos](https://ai.google.dev/gemini-api/docs/pricing) antes de cambiar nivel o proveedor.
- Las recomendaciones son orientación general, no diagnóstico ni tratamiento. No se guardan automáticamente.

## Configuración

1. Revoca las claves de proveedor que hayan aparecido en capturas, mensajes o repositorios y genera una nueva en la consola del proveedor.
2. En Supabase Dashboard > Edge Functions > Secrets, define `GEMINI_API_KEY` y `FITNESS_COACH_ALLOWED_ORIGINS`. Para desarrollo local, guarda esos valores en un archivo local ignorado por Git y úsalo con `supabase functions serve fitness-coach --env-file supabase/.env.local`.
3. Aplica las migraciones y despliega `fitness-coach`. La función debe conservar `verify_jwt = true`.
4. Habilita o deshabilita `fitness.ai_coach` desde la administración de módulos/flags y ajusta la cuota de cada plan en Administración > Planes. La función también exige la elegibilidad del módulo Fitness del usuario y que el plan de pago esté verificado.
5. Abre Fitness, personaliza si hace falta y solicita una recomendación. Sin sesión válida, permiso o secreto de servidor, la operación falla de forma cerrada.

No hay una clave válida configurada ni se ha enviado una petición de inferencia real en esta implementación local.

## Estado de Fase 4

El recomendador contextualizado por preferencias está disponible y su cuota ahora depende del plan. El chat con historial, consulta de datos financieros/sanitarios, acciones confirmables y compras Apple/Google/Stripe todavía no están activados. Para el chat se requieren consentimiento revocable y versionado, retención y borrado del historial, contexto permitido por intención, presupuesto monetario por plan, evaluación de respuestas y un flujo de confirmación de acciones implementado exclusivamente con RPC existentes.

## Asistente financiero

Edge Function `finance-assistant` (`verify_jwt = true`). Conversación en español para registrar ingresos/gastos, clasificarlos, consultar totales, explicar proyecciones y preparar pagos de deuda.

- **Gemini interpreta, el backend valida, el usuario confirma.** La función lee con el JWT del usuario (RLS, sin service role) cuentas, categorías, deudas activas y totales de 3 meses. Las cifras y proyecciones (saldo + neto promedio × 3/6/12) se calculan en `logic.ts` con enteros; el prompt prohíbe calcular o inventar importes.
- La salida pasa por `validateAssistantOutput`: intents cerrados, importes decimales estrictos (> 0, máximo S/ 100 M), categoría del mismo tipo, cuenta y deuda del usuario, fecha válida entre hoy −366 días y hoy, pago ≤ saldo pendiente. Si algo no cuadra se descarta la propuesta y se pide aclaración.
- La función **no escribe** ni ejecuta SQL. El botón «Revisar y confirmar» de la app llama a `finance_create_transaction` / `finance_record_debt_payment` con clave de idempotencia.
- Privacidad: no se envían notas de movimientos, correo ni identificadores de usuario; el chat vive solo en memoria del cliente (máx. 6 turnos por petición) y no se persiste. La app muestra un aviso antes del primer mensaje de cada sesión.
- Cuota: flag `finance.ai_assistant` y `ai_requests_per_hour` en el entitlement Finanzas (0–120, por defecto 10), aplicada atómicamente por `consume_finance_ai_request()`. Aún no hay control en Administración > Planes para esta cuota; se cambia por SQL o migración.
- Secretos: `GEMINI_API_KEY` y opcionalmente `FINANCE_ASSISTANT_ALLOWED_ORIGINS` (si falta, usa `FITNESS_COACH_ALLOWED_ORIGINS`). Despliegue: `supabase functions deploy finance-assistant`.
- Pruebas: `vitest run supabase/functions` (lógica) y `supabase/tests/database/finance_ai_test.sql` (cuota y flag). No se ha ejecutado una inferencia real: no hay clave configurada.
