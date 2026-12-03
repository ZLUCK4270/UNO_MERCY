# Registro de Avances y Cambios — Game Hub (`UNO_MERCY`)

Documento vivo para todo el equipo de desarrollo. Aquí se registra **cada avance**, **cada cambio realizado**, los archivos creados o modificados y la **evidencia de pruebas ejecutadas**.

> **Política obligatoria del proyecto:**
> Ningún cambio puede ir a `git commit` ni avanzar de fase si no ha pasado el 100% de los tests (`cargo test --workspace` y validaciones de formato/linter). **Si los tests no se han ejecutado o fallan, NO PROCEDER.**

---

## 1. Hoja de Ruta y Estado General

| Fase | Alcance | Estado Actual | Gate de Tests / Commit |
| :--- | :--- | :--- | :--- |
| **Fase 1** | Cargo Workspace + `engine-core` (`BoardGame`) + `game-uno-nomercy` (168 cartas, bots, CLI, 12 tests) | Validada (`12/12` tests) | **APROBADO** (`cargo fmt`, `clippy -D warnings`, `cargo test`) |
| **Fase 2** | Servidor multijugador `crates/server` (Axum + WebSockets + salas por código + SQLite, 5 tests) | Validada (`5/5` tests) | **APROBADO** (`cargo fmt`, `clippy -D warnings`, `cargo test`) |
| **Fase 3** | App multiplataforma `apps/client` (Tauri v2 + React + TypeScript + Tailwind + Framer Motion) | Diseñada en `docs/DISENO_ARQUITECTURA_Y_UI.md` | Lista para implementar |

---

## 2. Historial Detallado de Avances

### Avance #01 — Fase 1: Motor Core y UNO Show 'Em No Mercy

- **Fecha:** 2026-12-03
- **Rama sugerida:** `feat/fase-1-core-uno-nomercy`
- **Objetivo:** Construir la arquitectura base del monorepo en Rust puro, definir el contrato genérico `BoardGame` para soportar múltiples juegos a futuro y completar el motor autoritativo de **UNO Show 'Em No Mercy** con bots en 3 niveles, suite de tests y demo en consola.

#### Archivos creados

| Ruta | Propósito / Cambios realizados |
| :--- | :--- |
| `Cargo.toml` | Configuración del Cargo Workspace (`resolver = "2"`, miembros `crates/engine-core` y `crates/game-uno-nomercy`) y dependencias compartidas (`serde`, `serde_json`, `thiserror`, `rand`, `rand_chacha`). |
| `.gitignore` | Reglas para ignorar `/target`, archivos SQLite (`*.db`, `*.db-shm`, `*.db-wal`) y `.DS_Store`. |
| `crates/engine-core/Cargo.toml` | Manifiesto del crate base `engine-core`. |
| `crates/engine-core/src/lib.rs` | Exportación pública de módulos y tipos del núcleo. |
| `crates/engine-core/src/types.rs` | Tipos compartidos: `PlayerId`, `GameMeta`, `GameStatus`, `BotDifficulty` (`Easy`, `Normal`, `Hard`), `PlayerKind`, `PlayerConfig` y `GameError`. |
| `crates/engine-core/src/game.rs` | Definición del `trait BoardGame` con tipos asociados (`Config`, `Action`, `PlayerView`, `Event`) y métodos autoritativos (`new_game`, `apply_action`, `view_for`, `valid_actions`, `status`, `current_turn`, `active_players`). |
| `crates/engine-core/src/dyn_game.rs` | Wrapper object-safe `DynBoardGame` con adaptador explícito `DynGameAdapter<G>` y `into_dyn_game` vía `serde_json::Value` para reutilizar el servidor y host Tauri entre juegos sin colisión de nombres. |
| `crates/engine-core/src/bot.rs` | Trait `BotStrategy<G: BoardGame>` restringido a `PlayerView` + `valid_actions` (impide que los bots lean cartas ocultas). |
| `crates/game-uno-nomercy/Cargo.toml` | Manifiesto del crate del juego y declaración del binario `uno-cli`. |
| `crates/game-uno-nomercy/src/lib.rs` | Exportación pública del motor, cartas, estado, bots y módulo de tests. |
| `crates/game-uno-nomercy/src/card.rs` | Colores (`Color`), tipos (`CardKind`), validaciones (`Card::can_play_on`, `requires_chosen_color`, `draw_value`) y baraja oficial exacta de **168 cartas** (`build_no_mercy_deck`). |
| `crates/game-uno-nomercy/src/state.rs` | Máquina de estados (`TurnPhase`), sentido (`Direction`), `WinReason`, configuración (`UnoConfig`), acciones (`UnoAction`), eventos (`UnoEvent`) y vista redactada (`UnoPlayerView`, `PublicPlayerInfo`). |
| `crates/game-uno-nomercy/src/engine.rs` | Implementación completa de `UnoNoMercyGame` con RNG determinista (`ChaCha8Rng`), validación estricta de turnos/fases, rebarajado automático y `view_for` seguro. |
| `crates/game-uno-nomercy/src/bot.rs` | IA `UnoBot` con 3 niveles (`Easy`, `Normal`, `Hard` / No Mercy) y `think_delay_ms()` simulado. |
| `crates/game-uno-nomercy/src/tests.rs` | 12 tests unitarios que cubren mazo, reglas especiales, redacción de manos, partidas completas bot vs bot y `DynBoardGame`. |
| `crates/game-uno-nomercy/src/bin/uno_cli.rs` | Demo interactiva en consola (español, colores ANSI, selección de bots y dificultad) para validar manualmente el motor. |

#### Decisiones técnicas y reglas verificadas en diseño

1. **Separación Core / Juego (`BoardGame` + `DynBoardGame`):** El servidor online (Fase 2) y el cliente Tauri (Fase 3) podrán instanciar Dominó, Ludo u otros juegos mediante `Box<dyn DynBoardGame>` sin duplicar lógica de salas.
2. **Privacidad estricta (`view_for`):** `UnoPlayerView` entrega `my_hand` únicamente para `viewer`; el resto de jugadores solo expone `PublicPlayerInfo { card_count, eliminated, .. }`.
3. **Reglas estrictas de UNO Show 'Em No Mercy cubiertas:**
   - **Mazo de 168 cartas:** 144 cartas de color (36 por color) + 24 comodines (`WildReverseDrawFour` × 8, `WildColorRoulette` × 8, `WildDrawSix` × 4, `WildDrawTen` × 4).
   - **Mercy Rule:** eliminación inmediata al llegar a `>= 25` cartas; sus cartas regresan debajo del descarte superior y el último en pie gana (`LastPlayerStanding`).
   - **Apilamiento (Stacking):** solo cartas de robo con `draw_value >= min_stack_value` (`+2` ≤ `+4` ≤ `+6` ≤ `+10`); `WildColorRoulette` no es apilable.
   - **Regla del 7 y 0:** el `7` obliga a `AwaitingSwapTarget`; el `0` rota las manos activas en el sentido de juego.
   - **Cartas especiales:** `SkipEveryone` repite turno; `DiscardAll` descarta todo ese color (victoria instantánea si vacía la mano); `WildReverseDrawFour` rebota al lanzador en 2 jugadores salvo apilamiento; `WildColorRoulette` pasa a `AwaitingRouletteColor` donde la víctima elige color y roba hasta encontrarlo (comodines no detienen el robo).

#### Cobertura de Tests Unitarios (`crates/game-uno-nomercy/src/tests.rs`)

1. `deck_has_exact_168_cards_and_official_distribution`
2. `mercy_rule_eliminates_at_25_and_last_player_standing_wins`
3. `stacking_allows_equal_or_higher_and_rejects_lower`
4. `rule_of_seven_swaps_hands_and_validates_target`
5. `rule_of_zero_rotates_active_hands_in_both_directions`
6. `skip_everyone_grants_immediate_extra_turn`
7. `discard_all_dumps_matching_color_and_wins_if_empty`
8. `wild_reverse_draw_four_bounces_in_two_players_and_passes_in_three`
9. `wild_color_roulette_draws_until_color_ignores_wilds_and_cannot_stack`
10. `view_for_redacts_opponent_hands_and_rejects_unknown_player`
11. `full_bot_matches_complete_cleanly_across_all_difficulties`
12. `dyn_board_game_json_roundtrip_works`

#### Estado de Verificación (Pre-Commit)

- **Resultado actual:** `APROBADO PARA COMMIT`
- **Comando ejecutado:** `.\scripts\check.ps1` (`cargo fmt --all -- --check`, `cargo clippy --workspace --all-targets -- -D warnings`, `cargo test --workspace`)
- **Evidencia real:** `12 passed; 0 failed` en `game-uno-nomercy`, `0 warnings` en `clippy`.

---

### Avance #02 — Documentación Grupal y Control de Calidad Obligatorio (Pre-Commit / CI)

- **Fecha:** 2026-12-03
- **Rama sugerida:** `docs/politica-tests-y-registro-avances`
- **Objetivo:** Establecer la trazabilidad de avances para trabajo grupal y bloquear automáticamente cualquier commit que no haya pasado el suite de formato, linter y tests.

#### Archivos creados

| Ruta | Propósito / Cambios realizados |
| :--- | :--- |
| `docs/REGISTRO_AVANCES.md` | Este registro histórico de avances, cambios y evidencia de pruebas. |
| `CONTRIBUTING.md` | Guía de trabajo en equipo, convención de ramas/commits y regla estricta de testing antes de commit. |
| `.githooks/pre-commit` | Hook de Git que bloquea el commit si `cargo` falta o si falla `cargo fmt --check`, `cargo clippy` o `cargo test --workspace`. |
| `scripts/check.ps1` | Script de validación integral en PowerShell (Windows). |
| `scripts/check.sh` | Script de validación integral en Bash (Linux/macOS). |
| `.github/workflows/ci.yml` | Pipeline CI automático en GitHub Actions para `main` y `dev`. |

#### Estado de Verificación (Pre-Commit)

- **Resultado actual:** `APROBADO PARA COMMIT`
- **Nota:** `scripts/check.ps1` fue mejorado para detectar automáticamente `cargo` en `%USERPROFILE%\.cargo\bin` y cargar `vcvars64.bat` (Visual Studio 2022) cuando `link.exe` no está en el `PATH`.

---

### Avance #03 — Fase 2: Servidor Multijugador (`crates/server`) y Diseño Visual de Fase 3

- **Fecha:** 2026-12-03
- **Rama sugerida:** `feat/fase-2-server-y-diseno-ui`
- **Objetivo:** Implementar el servidor multijugador en tiempo real (Axum + Tokio + WebSockets + salas privadas/públicas + bots + SQLite con SQLx) y documentar el diseño técnico y gráfico de cada apartado para la app Tauri v2 + React.

#### Archivos creados y modificados

| Ruta | Propósito / Cambios realizados |
| :--- | :--- |
| `Cargo.toml` | Agregado `"crates/server"` al workspace y dependencias compartidas (`axum`, `tokio`, `tower-http`, `futures-util`, `sqlx`, `tracing`, `tracing-subscriber`, `uuid`). |
| `crates/engine-core/src/dyn_game.rs` / `lib.rs` | Introducidos `DynGameAdapter<G>` e `into_dyn_game` para evitar ambigüedad con `BoardGame`. |
| `crates/game-uno-nomercy/src/engine.rs` / `tests.rs` | Ajustes menores de `clippy` y corrección del test de rebote en 2 jugadores (`WildReverseDrawFour`). |
| `scripts/check.ps1` | Carga automática de `vcvars64.bat` y `%USERPROFILE%\.cargo\bin` en Windows. |
| `crates/server/Cargo.toml` | Manifiesto del crate `server` (`axum 0.8`, `sqlx 0.8` SQLite, `tokio`, `tower-http`). |
| `crates/server/src/protocol.rs` | Contrato JSON tipado `ClientMessage` y `ServerMessage` para lobby, salas y partidas. |
| `crates/server/src/db.rs` | Persistencia gratuita local en SQLite (`matches` y `player_stats` con consultas `sqlx` sin macros en compilación). |
| `crates/server/src/room.rs` | Gestor `AppState` + `Room`: códigos de 6 caracteres, salas privadas/públicas, relleno/eliminación de bots, ejecución automática de turnos de `UnoBot`, vistas redactadas por jugador y guardado de partidas en SQLite. |
| `crates/server/src/routes.rs` | Endpoints REST (`/health`, `/api/games`, `/api/rooms`, `/api/stats`, `/api/matches/recent`) y WebSocket (`/ws`). |
| `crates/server/src/lib.rs` / `main.rs` | Router Axum con CORS/TraceLayer y binario configurable por `HOST`, `PORT` y `DATABASE_URL`. |
| `crates/server/src/tests.rs` | 5 tests de integración (HTTP endpoints, SQLite leaderboard, sala privada con 2 humanos y vistas redactadas, sala pública + bots jugando partida completa). |
| `crates/server/Dockerfile` | Imagen multi-stage lista para Render, Fly.io o Docker local. |
| `docs/DISENO_ARQUITECTURA_Y_UI.md` | Diseño completo de los 5 apartados visuales y capa `GameTransport` para la Fase 3 (PC + Android). |

#### Estado de Verificación (Pre-Commit)

- **Resultado actual:** `APROBADO PARA COMMIT`
- **Comando ejecutado:** `.\scripts\check.ps1`
- **Evidencia real:** `cargo fmt --all -- --check` OK · `cargo clippy --workspace --all-targets -- -D warnings` OK (`0 warnings`) · `cargo test --workspace` OK (`game-uno-nomercy`: `12 passed; 0 failed`; `server`: `5 passed; 0 failed` — total **17 passed; 0 failed**).

---

## 3. Plantilla para Nuevos Avances (Copiar en cada PR / Commit)

```markdown
### Avance #XX — <Título corto del cambio>

- **Fecha:** YYYY-MM-DD
- **Responsable(s):** <Nombre(s)>
- **Fase / Rama:** <Fase X / feat/...>
- **Objetivo:** <Qué problema resuelve o qué funcionalidad agrega>

#### Cambios realizados
- `ruta/archivo`: <Descripción concreta del cambio>

#### Evidencia de Tests Ejecutados (Obligatorio antes de commit)
- Comando ejecutado: `./scripts/check.ps1` (o `cargo test --workspace`)
- Resultado: `X passed; 0 failed`
- Aprobado para commit: **SÍ**
```
