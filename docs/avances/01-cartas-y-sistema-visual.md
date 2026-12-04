# Apartado: Cartas y Sistema Visual

- **Estado:** Listo (Fases 2 y 3 implementadas)
- **Última actualización:** 2026-12-04

## 1. Qué se hizo
- Se definió el sistema de diseño **Tactile Arcade Tabletop** eliminando degradados morado/azul de SaaS, paneles translúcidos con `backdrop-blur` y emojis del sistema operativo.
- Se calibró una paleta física de impresión para los cuatro colores y las cartas negras **Obsidiana No Mercy** (`Wild Reverse +4`, `Wild +6`, `Wild +10`, `Color Roulette`).
- Se reconstruyó el componente `<UnoCard />` con proporción física `5 / 7`, capas de cartón y bordes limpios, además del reverso `<UnoCardBack />` para mazos y oponentes.
- Se separaron todos los símbolos especiales e iconos de eventos en un módulo SVG vectorial dedicado.
- Se rediseñó el selector de color como una **rueda radial interactiva SVG** de 4 cuadrantes.

## 2. Cómo se hizo
- **`apps/client/index.html` y `apps/client/tailwind.config.ts`:** Integración de las fuentes geométricas `Rubik` (títulos y números de carta) y `Plus Jakarta Sans` (HUD tabular), junto con tokens de color `uno.*` y `arcade.*`.
- **`apps/client/src/styles/tokens.css` y `apps/client/src/index.css`:** Definición de variables CSS de tapete (`.tabletop-felt` con ruido SVG fino e iluminación cenital), paneles sólidos biselados (`.arcade-panel`), utilidades numéricas tabulares (`.num-tabular`) y scrollbars oscuros (`.arcade-scroll`, `.hand-scroll`).
- **`apps/client/src/components/card/CardSymbols.tsx`:** Implementación de `CardSymbol`, `CornerIndex`, `NoMercyBackEmblem`, `EventIcon` (incluyendo minicartas por color, robo, `uno_called` y `uno_caught`), `MercySkullIcon`, `StackDangerIcon`, `SwapHandsIcon`, `TrophyCrestIcon` y `ColorWheelIcon`.
- **`apps/client/src/components/UnoCard.tsx`:** Componente multicapa con borde exterior blanco cálido (`#F6F4EC`), bisel inferior, óvalo inclinado, índices invertidos en esquinas opuestas y distinción visual entre carta jugable y no jugable.
- **`apps/client/src/components/ColorPickerModal.tsx`:** Rueda radial SVG con los cuatro sectores interactivos calibrados y soporte tanto para comodines propios como para Ruleta de Color.

## 3. Resultados y verificación
- `npm run typecheck` (`apps/client`): **0 errores**.
- `npm test` (`apps/client`): **3 archivos / 12 tests en verde** (incluye `src/__tests__/cardPresentation.test.ts` y `src/__tests__/gameUtils.test.ts`).
- `npm run build` (`apps/client`): **Build Vite exitoso (`exit 0`)**, generando `dist/assets/index-*.css` y `dist/assets/index-*.js` sin errores.

## 4. Qué falta hacer
- Conectar las micro-interacciones de **Fase 4 ("Juice")**: vuelo continuo mazo → mano / mano → descarte, destellos de carta especial e integración con `playSfx`.
