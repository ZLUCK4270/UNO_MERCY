# Apartado: Mesa, HUD y Diseño Responsive

- **Estado:** Listo (Fase 3 + optimización móvil cero-scroll e insets Android)
- **Última actualización:** 2026-12-04

## 1. Qué se hizo
- Se rediseñó la mesa principal en **3 columnas equilibradas** para escritorio (`Últimas jugadas` | `Arena central de mazos` | `Tu estado, turno y acciones`) más franja superior de oponentes y abanico inferior para `Tu Mano`.
- Se corrigió el descentrado del aro direccional giratorio y el tamaño reducido del cuadro **Últimas jugadas**.
- Se reemplazaron los scrollbars claros nativos de Windows por barras oscuras acordes al tapete.
- Se ajustó el abanico de la mano para mostrar **cartas completas sin solapamiento** cuando el ancho alcanza, activando superposición progresiva y scroll horizontal solo al superar el máximo legible, sin barra vertical ni recortes abajo.
- Se integraron los nuevos botones táctiles para **Robar hasta poder jugar**, **`¡CANTAR UNO!`** y **`¡Atrapar a <Rival> (+2)!`**, además de acceso rápido a **Reglas** desde la mesa.

## 2. Cómo se hizo
- **`apps/client/src/utils/cardPresentation.ts`:**
  - `computeResponsiveFanLayout`: usa `idealStep = cardWidth + (compact ? 6 : 10)` cuando hay espacio disponible y reduce progresivamente hasta `minReadableStep` (`24` compacto / `30` escritorio) al crecer hasta 24+ cartas.
  - `handNeedsHorizontalScroll`: habilita scroll horizontal únicamente cuando `(available - cardWidth) / (total - 1) < minReadableStep`.
  - `deterministicDiscardPose`: rotación/desplazamiento pseudoaleatorio estable por ID para dar volumen orgánico al descarte.
- **`apps/client/src/components/EventFeed.tsx`:** Ampliado a columna completa en escritorio (`h-52 sm:h-60 lg:h-full`), cabecera con contador tabular, filas diferenciadas para la última jugada e historial de hasta 16 eventos con iconos vectoriales alineados.
- **`apps/client/src/views/GameTableView.tsx`:**
  - Contenedor ampliado a `max-w-[1440px]` con grilla `lg:grid-cols-[minmax(320px,380px)_minmax(0,1fr)_minmax(270px,320px)]`.
  - Aro direccional SVG centrado mediante un wrapper `flex items-center justify-center` (evitando el conflicto entre `-translate-x-1/2` y la rotación animada de Framer Motion).
  - Panel derecho con nombre real del jugador activo, métricas tabulares (`Jugables`, `En pie`), botón de robo continuo, botones de `CallUno` / `CatchUno` y mensajes de castigo.
- **`apps/client/src/views/GameTableView.tsx` y `src/components/PlayerBadge.tsx` (Layout Móvil Cero-Scroll):**
  - Viewport bloqueado en `h-[100dvh] overflow-hidden` con `.safe-area-shell` para evitar scroll vertical en Android/móvil: **Oponentes compactos + Arena central (`size="sm"` `< sm`, cabecera `+N Mínimo` en `z-20`) + Franja de turno/acciones rápida + Mano en abanico** visibles al mismo tiempo en una sola pantalla.
  - Historial **Últimas jugadas** movido a un *ticker* táctil de 1 línea + modal deslizante (`Jugadas`) en `< lg`, manteniendo las 3 columnas completas en escritorio (`lg:`).
- **`apps/client/src-tauri/gen/android/.../MainActivity.kt` y `src/index.css`:** Ajuste real de `WindowInsetsCompat` (`systemBars() | displayCutout()`) y barras oscuras (`#090D11`) para evitar superposición con el reloj/Wi-Fi en Android.

## 3. Resultados y verificación
- `npm.cmd run typecheck` (`apps/client`): **0 errores**.
- `npm.cmd test` (`apps/client`): **8 archivos / 27 tests en verde** (incluye distribución sin solapamiento, compresión de abanico, scroll horizontal, *game feel* y contexto de arranque).
- `npm.cmd run build` (`apps/client`): **Build Vite exitoso (`exit 0`, 5.91s)**.
- Revisión `git diff`: todos los cambios de UI permanecieron desacoplados del motor Rust y del transporte Tauri/WebSocket.

## 4. Qué falta hacer
- Compilar nuevo APK (`v0.1.2`) y probar en vivo en celular Android los márgenes de barra de estado y la mesa sin scroll vertical.
