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
| **Fase 3** | App multiplataforma `apps/client` (Tauri v2 + React + TypeScript + Tailwind + Framer Motion) | Fases 2–3 visuales, responsive, reglas Mattel HWV18 y Bot Despiadado listos | **APROBADO** (`check.ps1`, `src-tauri`, `vite build` + `12/12` TS tests) |
| **Fase 4** | Animaciones y Game Feel ("Juice": vuelos, screen shake, destellos, hooks `playSfx`) | Completada y verificada | **APROBADO** (`typecheck`, `16/16` TS tests, `vite build`) |

> **Documentación modular por apartado:** ver carpeta [`docs/avances/`](./avances/README.md) (`01-cartas-y-sistema-visual.md`, `02-mesa-hud-y-responsive.md`, `03-reglas-oficiales-no-mercy.md`, `04-jugadores-y-bots-ia.md`, `05-animaciones-y-game-feel.md`).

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

### Avance #04 — Rediseño Visual Fases 2–3, Reglas Oficiales Mattel HWV18 y Bot Despiadado (`Ruthless`)

- **Fecha:** 2026-12-04
- **Rama sugerida:** `luciano`
- **Objetivo:** Renovar por completo la identidad visual de cartas y mesa bajo estética *Tactile Arcade Tabletop*, corregir el layout responsive de todos los apartados, completar las reglas oficiales faltantes de UNO Show 'Em No Mercy (`Robar hasta poder jugar` y `¡UNO!` / `Atrapar +2`) e incorporar un 4.º nivel de bot posicional ultra agresivo (`Ruthless` / Despiadado).

#### Documentación modular detallada por apartado
- [`docs/avances/README.md`](./avances/README.md) — Índice de módulos y estado general.
- [`docs/avances/01-cartas-y-sistema-visual.md`](./avances/01-cartas-y-sistema-visual.md) — Paleta física, `<UnoCard />`, SVGs propios y Rueda de Color radial.
- [`docs/avances/02-mesa-hud-y-responsive.md`](./avances/02-mesa-hud-y-responsive.md) — Arena 3 columnas, `Últimas jugadas` ampliado, aro centrado, scrollbars oscuros y abanico responsive sin recortes.
- [`docs/avances/03-reglas-oficiales-no-mercy.md`](./avances/03-reglas-oficiales-no-mercy.md) — Auditoría HWV18 e implementación de *Draw Until You Can Play* y `CallUno` / `CatchUno`.
- [`docs/avances/04-jugadores-y-bots-ia.md`](./avances/04-jugadores-y-bots-ia.md) — Bot `Ruthless` (Despiadado) con cacería Mercy KO, lectura posicional de `0`/`7`/`Reverse` y UI.

#### Evidencia de Tests Ejecutados
- `.\scripts\check.ps1`: `cargo fmt --all -- --check` OK · `cargo clippy --workspace --all-targets -- -D warnings` OK (`0 warnings`) · `cargo test --workspace` OK (`game_uno_nomercy`: **16 passed; 0 failed**; `server`: **9 passed; 0 failed**).
- `cargo test --manifest-path apps/client/src-tauri/Cargo.toml`: **1 passed; 0 failed**.
- `apps/client`: `npm run typecheck` OK · `npm test` (**3 archivos / 12 passed; 0 failed**) · `npm run build` OK (`exit 0`).

---

### Avance #05 — Fase 4: Animaciones y Game Feel ("Juice")

- **Fecha:** 2026-12-04
- **Rama sugerida:** `luciano`
- **Objetivo:** Completar las micro-interacciones a 60fps basadas en físicas *spring* (`transform`/`opacity`), vuelos de cartas mazo → mano con *stagger*, lanzamiento en arco al descarte, *screen shake* + destellos en impactos pesados (`+6`, `+10`, `MERCY KO`, atrapada `+2`), respeto estricto de `prefers-reduced-motion` y hooks `playSfx` con control de audio en mesa.

#### Documentación modular del apartado
- [`docs/avances/05-animaciones-y-game-feel.md`](./avances/05-animaciones-y-game-feel.md)

#### Archivos creados y modificados
- `apps/client/src/utils/sfx.ts`: Hooks `playSfx`, `registerSfxHandler`, mute persistente y cues Web Audio procedurales.
- `apps/client/src/utils/gameFeel.ts`: `classifyGameEvents` y `computeDrawStaggerDelay`.
- `apps/client/src/components/TableJuiceOverlay.tsx`: Destello radial perimetral, emblema de impacto y vuelos escalonados desde el mazo a la mano.
- `apps/client/src/App.tsx` y `apps/client/src/views/GameTableView.tsx`: Integración de `lastEventBatch`, *screen shake* controlado, lanzamiento curvo al descarte con pulso del color activo, *stagger* de nuevas cartas y botón `Audio` / `Sin audio`.
- `apps/client/src/__tests__/gameFeel.test.ts`: Suite unitaria de clasificación de impactos, *stagger* y hooks `playSfx`.

#### Evidencia de Tests Ejecutados
- `apps/client`: `npm run typecheck` OK (`0 errores`) · `npm test` (**4 archivos / 16 passed; 0 failed**) · `npm run build` OK (`vite build`, `exit 0`, 2014 módulos transformados en 4.88s).

---

### Avance #06 — Paso 3: Hardening del Servidor Online, Keepalive WebSocket y Deploy Gratuito (Render / Fly.io)

- **Fecha:** 2026-12-04
- **Rama sugerida:** `Luciano`
- **Objetivo:** Preparar `crates/server` para producción en nube y red local móvil con SQLite WAL, `/health` conectado a DB, CORS configurable por entorno, apagado limpio, límites y *keepalive* en WebSockets, `Dockerfile` no-root y manifiestos gratuitos de Render y Fly.io.

#### Documentación modular del apartado
- [`docs/avances/06-hardening-y-deploy-servidor.md`](./avances/06-hardening-y-deploy-servidor.md)

#### Archivos creados y modificados
- `crates/server/src/db.rs`: `PRAGMA journal_mode = WAL`, `PRAGMA busy_timeout = 5000` y `Database::ping()`.
- `crates/server/src/lib.rs` y `main.rs`: `build_router_with_cors`, lectura de `CORS_ORIGINS` y `shutdown_signal()` con `with_graceful_shutdown`.
- `crates/server/src/routes.rs`: `/health` con verificación DB (`ok`/`degraded`), sanitización de errores en endpoints SQLite, límite de frame WebSocket `16 KiB` y ping de servidor cada `25s`.
- `crates/server/Dockerfile`, `.dockerignore`, `render.yaml` y `fly.toml`: imagen `rust:1-bookworm` → `debian:bookworm-slim` con usuario `appuser`, `HEALTHCHECK` y guías de deploy en Render / Fly.io.
- `apps/client/src/transport/WebSocketTransport.ts` y `src/__tests__/wsTransport.test.ts`: *keepalive* JSON cliente cada `25s` y tests de normalización `ws://`/`wss://`.
- `crates/server/src/tests.rs`: aserción `db: "ok"` en `/health` y test `cors_restricted_origins_only_echoes_allowed_origin`.

#### Evidencia de Tests Ejecutados
- `.\scripts\check.ps1`: `cargo fmt --all -- --check` OK · `cargo clippy --workspace --all-targets -- -D warnings` OK (`0 warnings`) · `cargo test --workspace` OK (`game_uno_nomercy`: **16 passed; 0 failed**; `server`: **10 passed; 0 failed**).
- `apps/client`: `npm run typecheck` OK (`0 errores`) · `npm test` (**5 archivos / 19 passed; 0 failed**) · `npm run build` OK (`vite build`, `exit 0`, 5.76s).

---

### Avance #07 — Portal Web Full-Stack en Render, PWA e Instalador PC / Android / iOS

- **Fecha:** 2026-12-04
- **Rama sugerida:** `Luciano`
- **Objetivo:** Hacer que `https://uno-mercy-server-osub.onrender.com` sirva directamente la portada visual de **UNO Show 'Em No Mercy**, habilitar instalación PWA e incluir accesos de instalación para **PC (Windows), Android e iOS**, además de corregir la carrera de guardado `persist_match` antes de `GameFinished`.

#### Documentación modular del apartado
- [`docs/avances/06-hardening-y-deploy-servidor.md`](./avances/06-hardening-y-deploy-servidor.md)

#### Archivos creados y modificados
- `crates/server/src/routes.rs`, `lib.rs` y `main.rs`: servidor estático SPA seguro (`serve_static_app`) con `STATIC_DIR`, protección contra *path traversal* y `fallback` hacia `index.html`.
- `crates/server/src/room.rs`: `persist_match` ejecutado antes de transmitir `ServerMessage::GameFinished`.
- `crates/server/Dockerfile`: build en 3 etapas (`node:22-slim` + `rust:1-bookworm` → `debian:bookworm-slim`) sirviendo `/app/public`.
- `apps/client/public/uno-icon.svg`, `manifest.webmanifest`, `index.html`: manifiesto PWA, icono vectorial y meta tags iOS/Android.
- `apps/client/src/utils/storage.ts` y `src/views/GameHubView.tsx`: autodetección de `window.location.origin` / URL Render y panel de instalación **PC · Android · iOS**.
- `crates/server/src/tests.rs`: nuevo test `static_dir_serves_web_client_and_blocks_traversal`.

#### Evidencia de Tests Ejecutados
- `.\scripts\check.ps1`: `cargo fmt --all -- --check` OK · `cargo clippy --workspace --all-targets -- -D warnings` OK (`0 warnings`) · `cargo test --workspace` OK (`game_uno_nomercy`: **16 passed; 0 failed**; `server`: **11 passed; 0 failed**).
- `apps/client`: `npm run typecheck` OK (`0 errores`) · `npm test` (**5 archivos / 19 passed; 0 failed**) · `npm run build` OK (`vite build`, `exit 0`, 5.81s).

---

### Avance #08 — Juego Web Solo vs Bots y Workflow de Instaladores (PC / Android)

- **Fecha:** 2026-12-04
- **Rama sugerida:** `Luciano`
- **Objetivo:** Permitir jugar **Solo vs Bots (1–5 bots, 4 dificultades)** directamente desde el navegador web / PWA sin requerir Tauri, limpiar los avisos técnicos de la UI y automatizar la generación de instaladores **Windows (`.exe`/`.msi`)** y **Android (`.apk`)** en GitHub Releases.

#### Documentación modular del apartado
- [`docs/avances/07-web-solo-bots-e-instaladores.md`](./avances/07-web-solo-bots-e-instaladores.md)

#### Archivos creados y modificados
- `apps/client/src/transport/soloMatchFlow.ts` y `src/__tests__/soloMatchFlow.test.ts`: helpers puros para distinguir runtime nativo vs web, armar sala privada con bots acotados `[1..5]` y secuencia `fill_with_bots` + `start_game`.
- `apps/client/src/App.tsx`: flujo automático en web `create_room` → `fill_with_bots` → `start_game` → `table` con *timeout* de seguridad (`15s`) y retorno limpio al Hub al salir.
- `apps/client/src/views/OfflineSetupView.tsx` y `GameHubView.tsx`: eliminación del aviso `npm run tauri dev` y textos claros para jugar en web/PWA o mediante instaladores nativos.
- `.github/workflows/release-installers.yml`: pipeline en GitHub Actions para compilar instaladores Windows Tauri, compilar/alinear/firmar APK Android (`aarch64`) y publicarlos en GitHub Releases.

#### Evidencia de Tests Ejecutados
- `apps/client`: `npm.cmd run typecheck` OK (`0 errores`) · `npm.cmd test` (**6 archivos / 22 passed; 0 failed**) · `npm.cmd run build` OK (`vite build`, `exit 0`, 4.86s).
- `.github/workflows/release-installers.yml`: validación YAML con Python (`YAML OK`).

---

### Avance #09 — Unificación de Descargas Directas (PC, Android APK, iOS `.mobileconfig` + PWA)

- **Fecha:** 2026-12-04
- **Rama sugerida:** `Luciano`
- **Objetivo:** Unificar la experiencia de descarga directa e instalación sin fricciones para **PC (Windows `.exe`/`.msi`)**, **Android (`.apk`)**, **iOS (`.mobileconfig` + Safari PWA)** y **Web PWA**, con iconos reales, Service Worker y detección automática de plataforma y último Release en GitHub.

#### Documentación modular del apartado
- [`docs/avances/07-web-solo-bots-e-instaladores.md`](./avances/07-web-solo-bots-e-instaladores.md)

#### Archivos creados y modificados
- `apps/client/public/icons/icon-{180,192,512}.png`, `src-tauri/icons/icon.{png,ico}`, `public/manifest.webmanifest`, `index.html`, `public/sw.js`, `src/main.tsx` y `public/uno-mercy-ios.mobileconfig`: iconos propios, Service Worker PWA y perfil Apple Web Clip XML válido.
- `crates/server/src/routes.rs` y `crates/server/src/tests.rs`: soporte MIME `application/x-apple-aspen-config` para `.mobileconfig` y cobertura en test HTTP.
- `apps/client/src/utils/installers.ts`, `src/__tests__/installers.test.ts` y `src/views/GameHubView.tsx`: detección de dispositivo, consulta segura de GitHub Releases (`/releases/latest`) y panel unificado de 3 tarjetas (**PC**, **Android**, **iOS**) + botón PWA 1 clic.
- `.github/workflows/release-installers.yml` y `apps/client/src-tauri/gen/android/gradlew`: nombres canónicos (`uno-mercy-windows-setup.{exe,msi}`, `uno-mercy-android-arm64.apk`), resolución `platforms;android-37.0` + enlace `android-37`, `gradlew` con bit ejecutable `100755`, `setup-java@v5` y `publish-release` resiliente adjuntando `uno-mercy-ios.mobileconfig`.

#### Evidencia de Tests Ejecutados
- `.\scripts\check.ps1`: `cargo fmt --all -- --check` OK · `cargo clippy --workspace --all-targets -- -D warnings` OK (`0 warnings`) · `cargo test --workspace` OK (`game_uno_nomercy`: **16 passed; 0 failed**; `server`: **11 passed; 0 failed**).
- `apps/client`: `npm.cmd run typecheck` OK (`0 errores`) · `npm.cmd test` (**7 archivos / 25 passed; 0 failed**) · `npm.cmd run build` OK (`vite build`, `exit 0`, 6.12s).
- Validación YAML/Plist: `YAML_AND_PLIST_OK UNO Show 'Em No Mercy`.

---

### Avance #10 — Enlaces Directos Siempre Activos (Windows/Android) e iOS como Próximamente

- **Fecha:** 2026-12-04
- **Rama sugerida:** `Luciano`
- **Objetivo:** Garantizar que los botones de **PC (Windows `.exe`/`.msi`)** y **Android (`.apk`)** descarguen siempre el archivo instalador directamente (sin redirigir a GitHub Releases ni verse afectados por el *rate limit* `403` de la API de GitHub), y marcar **iOS** como **Próximamente**.

#### Documentación modular del apartado
- [`docs/avances/07-web-solo-bots-e-instaladores.md`](./avances/07-web-solo-bots-e-instaladores.md)

#### Archivos modificados
- `apps/client/src/utils/installers.ts` y `src/__tests__/installers.test.ts`: enlaces directos por defecto hacia `releases/latest/download/uno-mercy-{windows-setup.exe,windows-setup.msi,android-arm64.apk}` y respaldo seguro ante errores `403`/`404`/red.
- `apps/client/src/views/GameHubView.tsx`: eliminación de enlaces a la página HTML de GitHub Releases; botones de descarga directa siempre activos para Windows y Android, y tarjeta **iOS (iPhone / iPad)** en estado **Próximamente**.

#### Evidencia de Tests Ejecutados
- `apps/client`: `npm.cmd run typecheck` OK (`0 errores`) · `npm.cmd test` (**7 archivos / 26 passed; 0 failed**) · `npm.cmd run build` OK (`vite build`, `exit 0`, 6.14s).

---

### Avance #11 — Separación de Portal Web / App Instalada, Mesa Móvil Cero-Scroll e Insets Android

- **Fecha:** 2026-12-04
- **Rama sugerida:** `Luciano`
- **Objetivo:** Separar la portada de descargas (`LandingPortalView` para navegadores) de la app instalada (`GameHubView` sin instaladores redundantes), rediseñar el Hub en móvil con pestañas (`Jugar`/`Ranking`/`Historial`), eliminar el scroll vertical en la mesa de juego móvil, corregir el cruce del `+4 Mínimo` y aplicar `WindowInsetsCompat` en Android.

#### Documentación modular del apartado
- [`docs/avances/02-mesa-hud-y-responsive.md`](./avances/02-mesa-hud-y-responsive.md)
- [`docs/avances/07-web-solo-bots-e-instaladores.md`](./avances/07-web-solo-bots-e-instaladores.md)

#### Archivos creados y modificados
- `apps/client/src-tauri/gen/android/app/src/main/java/com/unomercy/gamehub/MainActivity.kt` y `src/index.css`: soporte nativo `systemBars() | displayCutout()` y clase `.safe-area-shell`.
- `apps/client/src/utils/appContext.ts`, `src/__tests__/appContext.test.ts`, `src/views/LandingPortalView.tsx` y `src/App.tsx`: arranque separado entre navegador web y app instalada.
- `apps/client/src/views/GameHubView.tsx`: eliminación del bloque de descargas en Hub, pestañas móviles (`Jugar`/`Ranking`/`Historial`) y layout completo en escritorio.
- `apps/client/src/views/GameTableView.tsx` y `src/components/PlayerBadge.tsx`: mesa `h-[100dvh] overflow-hidden` sin scroll en móvil, *ticker* + modal `Jugadas`, franja rápida de turno/acciones y separación limpia entre `+N Mínimo` y la pila de descarte.
- `apps/client/src/views/OfflineSetupView.tsx` y `OnlineLobbyView.tsx`: **Mesa Previa** visual en setup contra bots y panel **Servidor / LAN** colapsable en lobby online.

#### Evidencia de Tests Ejecutados
- `apps/client`: `npm.cmd run typecheck` OK (`0 errores`) · `npm.cmd test` (**8 archivos / 27 passed; 0 failed**) · `npm.cmd run build` OK (`vite build`, `exit 0`, 5.91s).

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
