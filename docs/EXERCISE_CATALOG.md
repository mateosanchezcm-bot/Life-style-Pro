# Catálogo de ejercicios

La app consulta el catálogo público de [RepDB](https://github.com/RepDB/exercise-dataset) desde `https://exercise-dataset.com/exercises.json`. El adaptador usa el ID y los campos en español (`name_es`, `description_es`, `instructions_es`, `tips_es`) del mismo registro. No carga el ZIP adjunto ni duplica el dataset dentro del repositorio o Supabase.

## Licencia y atribución

La licencia publicada por RepDB permite uso comercial del contenido dentro de aplicaciones sin costo, con atribución visible. La interfaz muestra **“Exercise data by RepDB (repdb.co)”** con enlace al sitio del proveedor. Antes de publicar, confirma la licencia y el texto de atribución vigente en [LICENSE-DATA.md](https://github.com/RepDB/exercise-dataset/blob/main/LICENSE-DATA.md) y [ATTRIBUTION.md](https://github.com/RepDB/exercise-dataset/blob/main/ATTRIBUTION.md).

El permiso para integrar contenido en la app no equivale a permiso para volver a publicar el dataset o exponerlo como API propia. No incluir el dataset completo en un bundle, export, seed SQL ni endpoint de LIFE STYLE PRO. No usar imágenes del catálogo para generar contenido con IA. Los ejemplos de evaluación premium no se usan en producción; no se inventan ni se extraen URLs de videos.

## Integración y fallos

- El cliente realiza una solicitud GET pública sin añadir identidad ni registros del usuario.
- Solo se aceptan imágenes relativas que coincidan con `images/flat/<slug>.(webp|png|jpg)` y se resuelven en el host oficial. Registros o rutas incompatibles quedan sin imagen.
- Un error de red, formato o imagen debe permitir mostrar estados vacíos/error y un fallback visual. No bloquear el registro de entrenamiento por una imagen ausente.
- Al guardar, los registros de rutina y entrenamiento conservan snapshots de nombre, series y repeticiones; `exerciseId` es una referencia informativa, no una dependencia para mostrar el historial.
- No sincronizar el contenido del catálogo ni imágenes en tablas de usuario. Las rutinas y registros siguen privados bajo RLS de Supabase.

## Revisión antes de publicación

1. Verificar la licencia de datos e imágenes, la atribución requerida y las restricciones vigentes en las páginas oficiales enlazadas.
2. Confirmar que la atribución es visible en la pantalla que usa el catálogo y que su enlace abre el sitio de RepDB.
3. Probar respuesta válida, formato incompatible, red no disponible e imagen fallida.
4. Confirmar que ninguna petición incluye token, datos de salud, identificador de usuario ni información personal.
5. Si se cambia la fuente o se empaquetan medios, documentar el permiso específico y repetir la revisión de seguridad y dependencias.
