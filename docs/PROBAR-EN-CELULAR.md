# Probar JARVIS en tu celular (development build)

Expo Go no sirve para JARVIS: el dictado (`expo-speech-recognition`) y las notificaciones
programadas necesitan código nativo. Se instala una vez una **development build** (tu propia
"Expo Go" con estos módulos) y luego el código se recarga en vivo desde tu PC.

## 1. Una sola vez: crear la build

```bash
cd apps/mobile
npx eas-cli@latest login          # cuenta gratuita en expo.dev
npx eas-cli@latest init           # crea el proyecto en Expo y escribe projectId en app.json
# Android (APK instalable directo):
npx eas-cli@latest build --profile development --platform android
# iPhone (necesita Apple Developer, 99 USD/año; registra tu iPhone primero):
#   npx eas-cli@latest device:create
#   npx eas-cli@latest build --profile development --platform ios
```

La build tarda unos 10-20 min en los servidores de Expo. Al terminar, EAS muestra un enlace y un
QR: ábrelo en el celular e instala la app (en Android, permite "instalar apps desconocidas").

## 2. Supabase al que llega el celular

El celular **no** puede usar `127.0.0.1` (eso es el propio celular). Dos opciones:

- **Supabase local en tu PC** (misma red Wi‑Fi): en `apps/mobile/.env` usa la IP de la PC,
  por ejemplo `EXPO_PUBLIC_SUPABASE_URL=http://192.168.1.50:54321` (`ipconfig` en Windows para
  verla). Permite el puerto 54321 en el firewall de Windows.
- **Supabase en la nube**: aplica las migraciones (`supabase db push`, requiere tu confirmación)
  y pon la URL y la anon key del proyecto en `apps/mobile/.env`.

## 3. Cada vez que pruebes

```bash
pnpm dev:mobile        # en la raíz; muestra un QR
```

Abre la app instalada ("Life Style Pro"), escanea el QR o elige tu PC en la lista. Los cambios
de código se recargan solos; solo hay que repetir el paso 1 si se agrega otro módulo nativo.

## Qué probar

1. Pestaña **JARVIS** → toca el micrófono y di: «agenda una cita mañana a las cinco con Carlos».
2. JARVIS responde en voz alta y pide confirmar → **Confirmar**.
3. En **Avisos**, activa el resumen matutino y acepta el permiso de notificaciones.
4. Crea una cita para dentro de 20 min con aviso de 15 min y bloquea el celular: debe llegar.
