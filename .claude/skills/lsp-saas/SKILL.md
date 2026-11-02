---
name: lsp-saas
description: Monetización SaaS de LIFE STYLE PRO - planes, entitlements, paywall, RevenueCat en la app, Stripe solo en la web, webhooks a Supabase como fuente de verdad, cuotas de IA por plan y cancelación sencilla. Usar cuando se pida "suscripción", "plan premium", "paywall", "RevenueCat", "Stripe", "precios", "prueba gratis", "entitlement" o "webhook de pagos".
---

# Suscripciones y SaaS

## Reparto de responsabilidades

| Canal | Herramienta |
| --- | --- |
| Compras dentro de la app iOS/Android | RevenueCat (`react-native-purchases`, requiere development build) |
| Pagos web (si existe `apps/web`) | Stripe Checkout + Customer Portal |
| Fuente de verdad del acceso | Tabla `entitlements` en Supabase, actualizada solo por webhooks |

- Antes de implementar, carga las skills oficiales: `revenuecat` / `integrate-revenuecat`
  (plugin `revenuecat`) y `stripe-best-practices` (plugin `stripe`).
- Revisa las normas vigentes de App Store (Guideline 3.1 Payments) y Google Play Billing antes de
  ofrecer contenido digital fuera de la compra integrada. No asumas excepciones.

## Implementación

- Identifica al usuario en RevenueCat con el `id` de Supabase (`Purchases.logIn`).
- Webhooks (RevenueCat y Stripe) en Edge Functions: verificar autenticación/firma, guardar el id
  del evento, handlers idempotentes, escribir con `service_role` solo en el servidor.
- La app lee el acceso de RevenueCat para la UI, pero el **servidor** decide con `entitlements`
  (p. ej. cuota de IA en `lsp-ai-agents`).
- Claves: públicas de RevenueCat en `EXPO_PUBLIC_*`; secretas solo en `supabase secrets`.
- Modo prueba (sandbox / `sk_test_`) hasta el lanzamiento.

## Producto

- Máximo 3 planes. Cancelación en un paso y recordatorio antes de renovar.
- Paywall con precios localizados que vienen de RevenueCat, nunca hardcodeados.
- Las métricas de negocio (MRR, churn) se consultan con el MCP de RevenueCat/Stripe en solo lectura.
