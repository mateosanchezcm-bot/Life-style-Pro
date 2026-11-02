# Crear la app móvil (apps/mobile)

La sesión que preparó el repositorio no tenía acceso al registro de npm, así que la app Expo se
crea con estos comandos en una máquina con conexión. Fuentes: guía de monorepos de Expo y
quickstart oficial de Supabase para Expo (consultadas el 2026-11-02 con Context7).

## 1. Crear la app dentro del monorepo

```bash
# desde la raíz del repo
npx create-expo-app@latest apps/mobile
npm install            # instala desde la raíz para enlazar los workspaces
```

- El template por defecto ya trae TypeScript y Expo Router.
- Desde SDK 52, Expo configura Metro para monorepos automáticamente: no añadas `watchFolders`
  ni `resolver.*` a mano en `metro.config.js`.
- Para usar la lógica de dominio: añade `"@lifestylepro/core": "*"` a `apps/mobile/package.json`
  y `npm install` en la raíz.

## 2. Cliente de Supabase

```bash
cd apps/mobile
npx expo install @supabase/supabase-js react-native-url-polyfill expo-sqlite
```

`apps/mobile/lib/supabase.ts`, según el quickstart oficial:

```ts
import 'react-native-url-polyfill/auto';
import 'expo-sqlite/localStorage/install';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const supabasePublishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

export const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  auth: {
    storage: localStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
```

Pon los valores en `apps/mobile/.env.local` (ignorado por git). Solo la URL y la publishable key:
nunca la `service_role`.

## 3. Base de datos

```bash
npx supabase init            # crea supabase/config.toml (las migraciones ya existen)
npx supabase start           # Supabase local (requiere Docker)
npx supabase db reset        # aplica supabase/migrations/ en local
npx supabase link --project-ref <ref-de-desarrollo>
npx supabase db push         # pide confirmación (ver .claude/settings.json)
```

Antes de cada push: `npm run test:db`.

## 4. Siguientes integraciones

En este orden, cada una con su skill: auth (email + Apple/Google) → `lsp-finanzas` →
`lsp-fitness` → `lsp-proyecciones` → `lsp-ai-agents` (Gemini en Edge Function) → `lsp-saas`
(RevenueCat; requiere development build: `npx expo install expo-dev-client`) →
`expo-notifications`.
