# Apartado: Animaciones y Game Feel ("Juice" — Fase 4)

- **Estado:** Listo (Fase 4 completada y verificada)
- **Última actualización:** 2026-12-04

## 1. Qué se hizo
- **Vuelo continuo y escalonamiento (*stagger*) al robar/repartir:** cuando el jugador roba 1 o varias cartas (robo continuo, castigo apilado, ruleta o atrapada), hasta 6 reversos `<UnoCardBack size="sm" />` vuelan en arco desde el mazo central hacia el panel de `Tu Mano`, mientras las cartas nuevas en el abanico entran de forma escalonada con resorte GPU (`transform` + `opacity`, tope total `<= 0.36s`).
- **Lanzamiento en arco al descarte:** cada carta jugada entra sobre la pila de descarte con trayectoria curva direccional (desde abajo si la jugaste tú o desde arriba si la lanzó un rival) y un pulso radial del color activo detrás de la carta superior.
- **Impactos pesados (*Screen Shake* + destello + emblema):** al jugarse `+6`, `+10`, castigos fuertes (`>= +6`), `uno_caught` (`¡ATRAPADO +2!`) o una eliminación por **Mercy Rule (`MERCY KO`)**, la mesa ejecuta un *screen shake* breve controlado (`0.34s`), un destello radial perimetral (`0.48s`) y un emblema arcade superior (`TableJuiceOverlay`).
- **Accesibilidad (`prefers-reduced-motion`):** los vuelos, el *screen shake* y los arcos agresivos se desactivan automáticamente cuando el sistema/usuario prefiere movimiento reducido (`useReducedMotion()` + `<MotionConfig reducedMotion="user">`), degradando a transiciones limpias por opacidad.
- **Hooks de audio (`playSfx`) y silencio en mesa:** módulo dedicado con API de disparo (`card_play`, `card_draw`, `stack_hit`, `mercy_ko`, `uno_call`, `uno_catch`, `reverse`, `victory`), síntesis Web Audio procedural por defecto, `registerSfxHandler` para conectar assets propios a futuro y botón de silenciado persistente en la barra superior.

## 2. Cómo se hizo
- **`apps/client/src/utils/sfx.ts`:** API `playSfx`, `registerSfxHandler`, `setSfxMuted` / `isSfxMuted` (persistencia en `localStorage` bajo `uno_mercy_sfx_muted`) y tonos procedurales con Web Audio API seguros en entorno headless/Vitest.
- **`apps/client/src/utils/gameFeel.ts`:** Función pura `classifyGameEvents(events, viewerId)` que prioriza impactos (`mercy_ko` > `+10` > `+6` > `stack_hit` > `uno_catch`), acumula cartas robadas para el jugador local, extrae cues `sfx` sin duplicados y calcula `computeDrawStaggerDelay(ordinal, totalNewCards)`.
- **`apps/client/src/components/TableJuiceOverlay.tsx`:** Capa overlay independiente que renderiza el destello perimetral, el emblema central y las ráfagas de vuelo mazo → mano exclusivamente mediante `x`, `y`, `scale`, `rotate` y `opacity`.
- **`apps/client/src/App.tsx` y `apps/client/src/views/GameTableView.tsx`:** Propagación de lotes `lastEventBatch`, referencias de coordenadas (`deckRef` → `handContainerRef`), envoltorio de *screen shake* controlado, botón `Audio` / `Sin audio`, pulso radial en el descarte y escalonamiento en el abanico de mano.

## 3. Resultados y verificación
- `npm run typecheck` (`apps/client`): **0 errores**.
- `npm test` (`apps/client`): **4 archivos / 16 tests en verde** (incluye 4 nuevos tests unitarios en `src/__tests__/gameFeel.test.ts` sobre clasificación de `+10`/`+6`/`MERCY KO`/`uno_caught`, tope de *stagger* y hooks `playSfx`/mute).
- `npm run build` (`apps/client`): **Build Vite exitoso (`exit 0`, 2014 módulos transformados, 4.88s)** generando `dist/assets/index-CfV04K3W.css` y `dist/assets/index-Dc_qW8Ll.js`.
- Alcance `git status`: cambios aislados al cliente frontend (`apps/client/src/`) y documentación (`docs/`); los crates de Rust (`crates/`) y `apps/client/src-tauri/` se mantuvieron intactos durante Fase 4.

## 4. Qué falta hacer
- *Opcional si se desea ampliar a futuro:* reemplazar la síntesis procedural de `sfx.ts` por archivos `.ogg`/`.mp3` reales usando `registerSfxHandler`, y ejecutar los **4 caminos concretos de cierre/expansión** propuestos al finalizar el plan maestro.
