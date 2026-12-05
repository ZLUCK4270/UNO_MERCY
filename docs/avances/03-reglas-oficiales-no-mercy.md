# Apartado: Reglas Oficiales — UNO Show 'Em No Mercy (HWV18)

- **Estado:** Listo (reglas oficiales implementadas y testeadas en motor Rust + CLI + cliente)
- **Última actualización:** 2026-12-04

## 1. Qué se hizo
Se auditó el reglamento oficial de Mattel (**UNO Show 'Em No Mercy**, código `HWV18`) y se completaron las dos reglas oficiales que faltaban sobre el motor existente:
1. **Robar hasta poder jugar (*Draw Until You Can Play*):** si un jugador no tiene ninguna carta legal en turno sin castigo activo, roba cartas en bucle hasta sacar una jugable (quedándose con el turno para jugarla de inmediato) o hasta alcanzar el límite de la Mercy Rule (`25` cartas = KO instantáneo). Si ya tiene carta jugable en la mano, el motor rechaza `DrawCard`.
2. **Grito de ¡UNO! y penalización por descuido (`CallUno` / `CatchUno`):** permite cantar `¡UNO!` al tener 2 cartas con jugada legal o al quedar con 1 carta antes de ser atrapado. Si un jugador baja a 1 carta sin haberlo cantado, queda vulnerable y cualquier rival antes de la siguiente jugada o robo puede atraparlo haciéndole robar `+2` cartas (y activando Mercy Rule si llega a 25).

Además se verificaron todas las reglas que ya estaban operativas:
- Baraja oficial exacta de **168 cartas**.
- **Mercy Rule** (`>= 25` cartas → eliminación inmediata y posible victoria `LastPlayerStanding`).
- **Apilamiento estricto** (`+2 ≤ +4 ≤ +6 ≤ +10`, excluyendo Ruleta).
- **Regla del 7** (intercambio obligatorio) y **Regla del 0** (rotación de manos en el sentido de juego).
- Cartas especiales: `DiscardAll`, `Skip`, `SkipEveryone`, `Reverse` (Skip en 2P), `WildReverseDrawFour` (rebota al lanzador en 2P salvo apilamiento), `WildColorRoulette` (víctima elige color y roba hasta encontrarlo ignorando comodines).

## 2. Cómo se hizo
- **`crates/game-uno-nomercy/src/state.rs`:** Nuevas acciones `UnoAction::CallUno` y `UnoAction::CatchUno { target }`; nuevos eventos `UnoEvent::UnoCalled` y `UnoEvent::UnoCaught`; campos públicos `called_uno` y `uno_vulnerable` en `PublicPlayerInfo`.
- **`crates/game-uno-nomercy/src/engine.rs`:**
  - `PlayerSeat` incorpora `uno_called` y `uno_vulnerable`.
  - `handle_draw_card` valida ausencia de jugadas legales (`has_playable_card`) e implementa el bucle oficial hasta carta jugable, agotamiento de mazo o Mercy KO, manteniendo el turno si encontró carta jugable sin caer eliminado.
  - `handle_call_uno` y `handle_catch_uno` gestionan la ventana de vulnerabilidad (`clear_catch_windows` al avanzar el juego con otra jugada/robo/castigo, y reseteo de flags en `0` rotación y `7` intercambio).
  - `valid_actions` expone `PlayCard`, `AcceptPenalty`/`DrawCard`, `CallUno` y `CatchUno` en orden determinista.
- **`crates/game-uno-nomercy/src/bin/uno_cli.rs` y `apps/client/src/types/game.ts`:** Soporte completo en CLI y tipos/formateo en TypeScript para las nuevas acciones y eventos.

## 3. Resultados y verificación
- `cargo fmt --all -- --check`: **OK**.
- `cargo clippy --workspace --all-targets -- -D warnings`: **0 warnings**.
- `cargo test --workspace`:
  - `game-uno-nomercy`: **16 passed; 0 failed** (incluyendo `draw_until_playable_draws_until_match_and_keeps_turn`, `draw_until_playable_triggers_mercy_ko_at_25_even_if_25th_matches`, `uno_callout_prevents_catch_and_missing_callout_allows_plus_two_catch`).
  - `server`: **9 passed; 0 failed** (partidas completas con bots, salas públicas/privadas, SQLite y reconexión).
- `cargo test --manifest-path apps/client/src-tauri/Cargo.toml`: **1 passed; 0 failed**.
- `npm test` (`apps/client`): **12 passed; 0 failed** (incluye formateo `uno_called` / `uno_caught`).

## 4. Qué falta hacer
- *Opcional a futuro (si se desea torneo por puntos):* agregar modo multi-ronda a 1.000 puntos con tabla oficial de valores o cartas del Expansion Pack (`Wild Discard All`). Por ahora la partida única sigue el reglamento estándar digital.
