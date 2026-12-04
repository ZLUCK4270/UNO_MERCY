# Apartado: Jugadores y Bots de Inteligencia Artificial

- **Estado:** Listo (4 niveles operativos: Fácil, Normal, No Mercy y Despiadado)
- **Última actualización:** 2026-12-04

## 1. Qué se hizo
- Se añadió un **4.º nivel de dificultad más difícil y agresivo** llamado **`Ruthless` ("Despiadado")** sobre el nivel existente `Hard` ("No Mercy").
- Se dotó a los 4 niveles de IA de comportamiento diferenciado tanto en jugadas tácticas como en las nuevas mecánicas de **cantar `¡UNO!`** y **atrapar rivales distraídos** (`CatchUno`).
- Se actualizaron los indicadores visuales de jugadores (`PlayerBadge`), la configuración Offline (`OfflineSetupView`), el lobby Online (`OnlineLobbyView`) y la consola CLI (`uno_cli`).

## 2. Cómo se hizo
- **`crates/engine-core/src/types.rs`:** Añadida la variante `BotDifficulty::Ruthless` (serializada en JSON como `"ruthless"`).
- **`crates/game-uno-nomercy/src/bot.rs`:**
  - Helpers posicionales (`active_order_from_viewer`, `turns_away`) que calculan exactamente quién juega **después** (`next_opp`) y quién juega **antes** (`prev_opp`) según la dirección actual (`Clockwise` / `CounterClockwise`) saltando eliminados.
  - **`score_action_ruthless` (Bot Despiadado):**
    1. **Remate / Victoria instantánea:** prioriza vaciar mano al instante (incluyendo `DiscardAll` que elimine el resto de cartas).
    2. **Cacería Mercy KO (*Kill-Shot*):** verifica si `cartas_rival + acumulado + castigo >= mercy_limit` para disparar `+10`, `+6`, `+4`, `+2` o `WildReverseDrawFour` sobre el objetivo exacto (siguiente o anterior).
    3. **Control de dirección y rebotes:** en 2 jugadores evita suicidarse con `WildReverseDrawFour` salvo que tenga otro `>= +4` para re-rebotarlo; en 3+ jugadores usa `Reverse` para frenar al rival inmediato con `<= 2` cartas.
    4. **Cirugía con `7` y `0`:** con `0` evalúa si la mano que heredará del jugador anterior tiene menos cartas que la suya antes de rotar; con `7` e `AwaitingSwapTarget` elige la mano más corta desempatando por el rival más próximo a jugar (`turns_away`).
    5. **Gestión de apilamiento y combos:** ante un stack activo elige la carta mínima legal para conservar `+6`/`+10`, encadena `SkipEveryone` cuando tiene continuación y maximiza color con `DiscardAll` o cartas de acción.
    6. **Cero perdones en `¡UNO!`:** 100% de probabilidad de cantar `¡UNO!` y 100% de atrapar rivales vulnerables (`delay` ágil `180–420ms`).
- **`apps/client/src/components/PlayerBadge.tsx`, `OfflineSetupView.tsx`, `OnlineLobbyView.tsx`:** Badges de `¡UNO!` / `Sin ¡UNO!`, selector de 4 dificultades en grilla 2×2 en Offline y selector + etiquetas en español en Online.

## 3. Resultados y verificación
- `cargo test --workspace`:
  - `full_bot_matches_complete_cleanly_across_all_difficulties`: partida autónoma de 4 bots completada limpiamente en los 4 niveles (`Easy`, `Normal`, `Hard`, `Ruthless`).
  - `ruthless_bot_prioritizes_mercy_ko_and_positional_zero_and_reverse`: valida remate Mercy KO al jugador siguiente, uso posicional del `0` para robar mano de 1 carta al anterior y uso de `Reverse` para frenar al siguiente a 1 carta.
  - Total workspace: `game-uno-nomercy` **16/16**, `server` **9/9**, `src-tauri` **1/1**, `clippy` **0 warnings**.
- `apps/client`: `typecheck` OK, `vitest` **12/12**, `vite build` OK.

## 4. Qué falta hacer
- En **Fase 4**, añadir feedback visual/sonoro distintivo cuando un bot `Despiadado` ejecuta un `CatchUno`, dispara un `+6`/`+10` o provoca una eliminación por Mercy Rule.
