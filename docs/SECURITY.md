# Seguridad

## Límites de confianza

- Las apps solo reciben URL y anon/publishable key de Supabase.
- `SUPABASE_SERVICE_ROLE_KEY` solo se usa en el script CLI de bootstrap del propietario, desde entorno privado. Nunca en app, navegador, Expo public env ni logs.
- No se confía en `user_metadata`, parámetros del cliente o visibilidad de componentes para conceder permisos.

## Roles y propietario

- Signup público crea `user`; la identidad del propietario se establece mediante `bootstrap_owner_once`.
- El RPC exige `service_role`, comprueba Auth user, serializa solicitudes con advisory lock y falla si ya existe un owner.
- `owner` controla roles, módulos, planes y flags; `admin` consulta consola con permisos limitados.
- Cambios sensibles generan audit log mediante triggers; usuarios normales no pueden escribir ni leer ese log.

## RLS y entitlements

RLS está activo en todas las tablas públicas de la fase. Perfil se lee por propietario y administradores; el usuario solo puede actualizar nombre/locale/moneda. Roles, planes, módulos y permisos tienen políticas de lectura/escritura separadas. Las futuras tablas de dominio deben exigir `owner_id = auth.uid()` y `private.has_module_access('<module>')` en la política, con pgTAP para dos usuarios, admin y anónimo.

Deudas, historial de pagos, snapshots de acuerdos y gastos negociables exigen propietario y acceso activo a Finanzas en RLS. No se concede escritura directa a clientes; RPCs `SECURITY DEFINER` fijan `search_path`, derivan el propietario de `auth.uid()` y validan cada operación. El pago bloquea la deuda con `FOR UPDATE`, aplica idempotencia y guarda evento/saldo atómicamente. El historial de acuerdos lo añade un trigger; clientes no pueden mutarlo. No se agregan pagos al libro ordinario.

Fitness y nutrición usan políticas `owner_id = auth.uid()` con `private.has_feature_access` en cada operación. No se conceden excepciones a `admin` u `owner`. Valores de comidas, medidas y ejercicios se validan tanto en Zod como en restricciones PostgreSQL; las claves de proveedor IA no se usan ni se exponen en el cliente.

Planes y sesiones programadas de fitness también están aislados por dueño y feature flag. Las escrituras pasan por RPC autenticadas; completar crea el workout log y cambia el estado de sesión en una sola transacción.

El coach Fitness llama su proveedor exclusivamente desde la Edge Function autenticada `fitness-coach`. Solo tras acción explícita se envían preferencias de entrenamiento acotadas y metadatos públicos del catálogo; no se envían historial, identidad, medidas, credenciales o secretos. El endpoint comprueba JWT, permiso de módulo, elegibilidad y cuota horaria por plan aplicada atómicamente, restringe orígenes web y valida la salida frente a IDs y rangos permitidos. La cuota configurable por el propietario está limitada a 0–120 solicitudes por usuario/hora; no es un presupuesto monetario. Las claves de proveedor son secretos de servidor. Ver `docs/AI_COACH.md`.

La biblioteca pública de ejercicios recibe solo una solicitud GET sin datos del usuario. Los IDs se tratan como referencias externas no confiables, se validan antes de persistir y las imágenes se resuelven exclusivamente bajo el host oficial y la ruta `images/flat/`; los fallos muestran un fallback. Revisar licencia y atribución en `docs/EXERCISE_CATALOG.md` antes de cambiar la fuente o almacenar medios.

## Secretos, validación y uso

Valida variables al crear clientes; no uses claves privilegiadas para consultas de usuario. Valida payloads compartidos en servidor y acciones. Rate limiting de login lo proporciona Auth; las rutas administrativas mutan datos solo con sesión owner/admin y RLS. AI y pagos no se integran en esta fase, por lo que no hay claves, límites ni estado de cobro inventados.

## Acceso con Google

El cliente móvil solicita OAuth con PKCE y vuelve a `/auth/callback`; ningún secreto de OAuth se incluye en la app. Para habilitarlo en el proyecto remoto, activa Google en Supabase Auth > Sign In / Providers, guarda ahí el Google Client ID y Client Secret, y agrega `https://<project-ref>.supabase.co/auth/v1/callback` como URI autorizada en Google Cloud. En Supabase Auth > URL Configuration agrega las URLs de callback locales `http://localhost:8081/auth/callback`, `http://localhost:8082/auth/callback`, `http://localhost:8083/auth/callback` y la URL HTTPS de producción a Redirect URLs. Para Supabase local, añade `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` y `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_SECRET` al `.env` raíz ignorado por Git. `supabase/config.toml` los lee sin incluir credenciales. Después de guardar ambos valores, reinicia Supabase local para aplicar la configuración. No los guardes en `.env.example` ni en archivos versionados. La URI autorizada en Google apunta al callback de Supabase (`http://127.0.0.1:54321/auth/v1/callback` en local); las Redirect URLs de Supabase apuntan a la app.

## Verificación del entorno local

El 2026-10-25 se ejecutaron pnpm supabase:reset y pnpm supabase:test; las 41 comprobaciones pgTAP pasaron. Solo se utilizó Supabase local; no se enlazó ni modificó un proyecto remoto.

## Revisión de dependencias (2026-10-25)

`pnpm audit --audit-level high` detectó dos advisories altos dentro del árbol de herramientas de Expo (`@expo/cli`): `node-forge@1.4.0` y una copia transitoria de Zod anterior a `4.6.6`. El advisory de `node-forge` no publica una versión corregida; no se fuerza un override criptográfico incompatible. Zod directo del proyecto está fijado desde `4.6.6`; la copia vulnerable es transitiva de Expo. Revisar de nuevo cuando Expo publique una cadena corregida y antes de habilitar builds de publicación.

Vitest se actualizó a `4.1.12` y `decode-uri-component` se resolvió a `0.5.x`; esos advisories ya no aparecen en la auditoría. La auditoría total conserva 2 findings de alta severidad y `pnpm audit --audit-level high` termina con código 1 hasta que el upstream corrija Expo.
