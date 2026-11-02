---
name: ai-coach-engineering
description: Diseña funciones de coach con IA con contexto mínimo, permisos del usuario, límites de uso y protección de secretos.
---

# AI Coach Engineering

## Propósito y cuándo usarlo
Úsalo para chat de coaching, recomendaciones generadas, resúmenes, prompts, herramientas o integración con proveedores de IA.

## Procedimiento
1. Inspecciona proveedores, backend, políticas de privacidad y datos disponibles; confirma qué se envía y con qué consentimiento.
2. Define tarea, límites, casos de escalamiento y fuentes autorizadas. No permitas que el modelo determine identidad o permisos.
3. Construye un contexto mínimo mediante un servicio servidor que filtre por usuario y finalidad; excluye campos no necesarios.
4. Guarda claves en secretos del servidor. Aplica cuota por usuario/plan, rate limit, presupuesto y timeout; registra consumo con datos mínimos.
5. Trata texto de usuario y salida del modelo como datos no confiables; valida esquema y herramientas, restringe acciones y evita ejecución SQL arbitraria.
6. Gestiona errores, indisponibilidad, respuestas inseguras y solicitudes sensibles con fallback y límites claros; permite revisión humana donde corresponda.
7. Prueba aislamiento de contexto, filtrado, prompt injection, cuotas, secretos ausentes, salida inválida y no repetición costosa.
8. Documenta proveedor, datos, retención, coste y controles en `docs/SECURITY.md` cuando exista.

## Buenas prácticas
- Mantén proveedores externos en servidor y registra métricas agregadas sin contenido sensible. Exige acción explícita, minimiza el contexto, aplica cuota de servidor y valida salidas en servidor y cliente.
- Separa recuperación de datos, generación y acciones; cada herramienta valida autorización independientemente.
- Informa al usuario cuando contenido es generado y limita consejos médicos/financieros según alcance del producto.

## Criterios de aceptación
- Cada solicitud tiene acceso mínimo y límites aplicados; secretos nunca llegan al cliente/log.
- Pruebas demuestran que un usuario no recibe contexto ajeno y que fallos/cuotas no ejecutan acciones.

## Errores que debe evitar
- Enviar perfiles completos por conveniencia o mezclar conversaciones entre usuarios.
- Confiar en el prompt como control de seguridad o ejecutar texto generado directamente.
- Exponer API keys, habilitar llamadas ilimitadas o ignorar coste y retención.
