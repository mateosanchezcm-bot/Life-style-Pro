---
name: premium-mobile-ui
description: Diseña o implementa pantallas móviles accesibles y pulidas para LIFE STYLE PRO siguiendo el framework y el design system que realmente use la app.
---

# Premium Mobile UI

## Propósito y cuándo usarlo
Mejora flujos visuales y de interacción en `apps/mobile`. Úsalo para pantallas, navegación, componentes, estados de carga/error y adaptación de diseños de referencia.

## Procedimiento
1. Inspecciona la configuración móvil, navegación, librerías, componentes, tema y pruebas existentes; confirma si usa Expo/React Native u otra tecnología.
2. Revisa `packages/design-system` y patrones de accesibilidad. Aclara el objetivo del flujo, datos y acciones disponibles.
3. Define jerarquía, navegación, estados de carga/vacío/error/éxito, validación y comportamiento con teclado, notch y áreas seguras.
4. Implementa en componentes reutilizables acordes al stack; usa tokens existentes y añade tokens solo si el sistema los necesita.
5. Comprueba contraste, tamaño de objetivos táctiles, etiquetas de lector de pantalla, escalado de texto y navegación por teclado cuando aplique.
6. Añade o actualiza pruebas del flujo y verifica en simulador/dispositivo con las herramientas ya configuradas; documenta lo no verificable.

## Buenas prácticas
- Sigue plataforma y navegación existentes; no añadas una librería visual para una sola pantalla sin justificarla.
- Usa estados explícitos, feedback oportuno y formularios tolerantes a errores de red.
- Mantén datos sensibles fuera de capturas, telemetría y logs.

## Criterios de aceptación
- La pantalla respeta el design system, funciona en tamaños compatibles y contempla estados y errores.
- Acciones y contenido son accesibles; las pruebas existentes relevantes pasan.

## Errores que debe evitar
- Suponer Expo, React Native, router o tokens que no existan.
- Priorizar animaciones sobre claridad, rendimiento y accesibilidad.
- Hacer consultas directas inseguras desde UI o mostrar permisos sin validarlos en backend.
