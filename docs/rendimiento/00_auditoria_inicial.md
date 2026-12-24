# Auditoría Inicial y Línea Base de Rendimiento (Fase 0)

> [!NOTE]
> **Resumen ejecutivo:** Este documento recoge la auditoría estática en modo solo lectura de `UNO_MERCY` para planificar el escalado de **10 a 10,000 usuarios concurrentes**. El repositorio cuenta con una base sólida en el aislamiento por sala (`Arc<Mutex<Room>>`) y un estado compacto del motor de juego, pero presenta **cinco cuellos de botella críticos y altos** que hoy limitarían la capacidad estable a unos pocos cientos de usuarios concurrentes en la configuración actual (`256 MB` de RAM, 1 vCPU). No se modificó ningún archivo de código productivo en esta fase.

---

## 1. Qué se encontró

### 1.1 Inventario y stack exacto

El repositorio es un monorepo compuesto por tres crates Rust principales, un cliente web/Tauri y configuración multi-plataforma de despliegue:

| Capa | Componente / Ruta | Tecnologías y versiones verificadas | Observaciones clave |
|---|---|---|---|
| **Backend** | `Cargo.toml:12-30`, `crates/server` | Rust `2021`, `axum 0.8` (`ws`), `tokio 1` (`full`), `tower-http 0.6` (`cors`, `trace`), `futures-util 0.3`, `sqlx 0.8` (`runtime-tokio`, `sqlite`), `serde` / `serde_json 1.0`, `rand 0.8`, `rand_chacha 0.3`, `uuid 1`, `thiserror 2.0`, `tracing 0.1` | Sin bloque `[profile.release]` en `Cargo.toml` (sin `lto`, `codegen-units = 1`, `strip` ni `panic = "abort"`). |
| **Motor de juego** | `crates/engine-core`, `crates/game-uno-nomercy` | Abstracciones `Game`, `DynGame`, `Bot`; implementación `UnoNoMercyGame` (mazo fijo de 168 cartas, `UnoBot`, CLI `uno_cli.rs`) | Estado compacto sin historial ilimitado; presenta duplicación en `valid_actions` (`engine.rs:935-974`). |
| **Frontend** | `apps/client/package.json:13-30` | React `^19.0.0`, Vite `^6.1.0`, TypeScript `^5.7.3`, Tailwind CSS `^3.4.17`, Framer Motion `^12.0.0`, Lucide React `^0.475.0`, `@tauri-apps/api ^2.3.0`, Vitest `^3.0.5` | Sin `React.memo` en los componentes de mesa y cartas; el modo "Solo vs IA" en web abre conexión WebSocket al servidor. |
| **Desktop / Móvil** | `apps/client/src-tauri/Cargo.toml:16-22` | Tauri `2` con `engine-core` y `game-uno-nomercy` embebidos localmente | Ejecución local en escritorio/Android vía `TauriOfflineTransport.ts`. |
| **Base de datos** | `crates/server/src/db.rs:25-38` | SQLite mediante `sqlx::sqlite::SqlitePool` (`max_connections(5)`) | Modo WAL configurado, pero `PRAGMA busy_timeout` solo aplica a una conexión del pool. |
| **Infraestructura** | `crates/server/Dockerfile:18,34-45`, `fly.toml:17-34`, `render.yaml:1-16`, `railway.json:1-13` | Multi-stage Docker (`node:22-slim`, `rust:1-bookworm`, `debian:bookworm-slim`), `cargo build --release -p server`, SQLite en `/app/data/uno_mercy.db?mode=rwc`, `HEALTHCHECK` `/health` cada 30s | `fly.toml`: VM única `shared-cpu-1x` con `memory = "256mb"`, `min_machines_running = 0`, `auto_stop_machines = "stop"`, sin límites de concurrencia. `render.yaml`: `plan: free` efímero. |

---

### 1.2 Mapa de rutas críticas (hot paths)

```mermaid
flowchart LR
    C["Cliente React / WS"] -->|"Upgrade + Frames"| WS["routes.rs:79-143"]
    WS -->|"ListPublicRooms / GET /api/rooms"| LIST["room.rs:289-304 (Lock O(N))"]
    WS -->|"GameAction"| TURN["room.rs:1069-1180"]
    TURN -->|"apply_action + view_for"| ENG["engine.rs:788-978"]
    ENG -->|"Si partida termina"| DB["db.rs:84-125 (SQLite)"]
    TURN -->|"Turno siguiente es Bot"| BOT["room.rs:1182-1278 -> bot.rs:490-613"]
    BOT --> ENG
    TURN -->|"2 frames JSON por humano"| OUT["routes.rs:98-121"]
    OUT --> C
```

| Flujo crítico | Secuencia exacta (`archivo:líneas`) | Frecuencia de ejecución |
|---|---|---|
| **Ciclo de vida WebSocket** | `crates/server/src/routes.rs:79-143` -> `crates/server/src/room.rs:265-287, 1296-1448` | Por cada conexión y desconexión |
| **Turno humano (hot path principal)** | `routes.rs:123-139` -> `room.rs:1450-1505` -> `room.rs:1069-1180` -> `engine.rs:788-978` -> (`room.rs:1280-1294` -> `db.rs:84-125` al finalizar) -> `routes.rs:98-121` | En cada jugada de jugador humano |
| **Bucle de turnos de bots IA** | `room.rs:1182-1278` -> `room.rs:126-148` -> `crates/game-uno-nomercy/src/bot.rs:490-613` -> `engine.rs:788-978` | Encadenado automáticamente tras cada turno humano |
| **Consulta de salas públicas** | `routes.rs:48-51` y `room.rs:1470-1474` -> `room.rs:289-304` | En cada apertura/refresco del lobby online |
| **Servicio de assets estáticos SPA** | `crates/server/src/lib.rs:58-59` -> `routes.rs:180-225` | En cada carga de página o recurso estático |
| **Renderizado del cliente** | `WebSocketTransport.ts:99-110` -> `App.tsx:147-310` -> `GameTableView.tsx:84-1104` -> `UnoCard.tsx`, `PlayerBadge.tsx`, `EventFeed.tsx`, `TableJuiceOverlay.tsx` | En cada mensaje recibido desde el servidor |

---

### 1.3 Los 5 mayores riesgos de escalabilidad (10 a 10,000 usuarios)

1. **[CRÍTICO] Techo de infraestructura (`256 MB` RAM / 1 vCPU) + canales WebSocket sin cota + ausencia de límites y rate limiting**
   - **Evidencia:** `fly.toml:32-34`, `crates/server/src/routes.rs:79-90, 123-139`, `crates/server/src/room.rs:23, 33, 236-242, 1413-1432`, `apps/client/src/App.tsx:361-394`.
   - **Impacto:** Cada conexión usa `mpsc::unbounded_channel::<ServerMessage>()` (`routes.rs:90`, `room.rs:23, 33`); clientes lentos o atascados acumulan mensajes en RAM sin *backpressure* ni desconexión. No existen límites de conexiones máximas, salas máximas ni *rate limiting* por conexión/IP. Además, el modo "Solo vs IA" en navegador (`App.tsx:361-394`) abre un WebSocket real y crea una sala con bucle de bots en el servidor, consumiendo capacidad multijugador. Finalmente, el estado en memoria de `AppState` y el volumen local de SQLite impiden escalar horizontalmente a múltiples instancias.

2. **[CRÍTICO] Escaneo global `O(N)` con bloqueo secuencial en `list_public_rooms()` y entropía bajo `write lock` global**
   - **Evidencia:** `crates/server/src/room.rs:289-304, 323-336, 399-400`.
   - **Impacto:** `list_public_rooms()` clona todos los `Arc<Mutex<Room>>` del servidor y ejecuta `.lock().await` secuencialmente sobre **todas** las salas (incluidas las privadas y las partidas activas) para construir y ordenar un `Vec<RoomSummary>` sin paginación. Con 2,500+ salas (10,000 usuarios), cada apertura del lobby genera un convoy de bloqueos que impacta la latencia de turnos activos. Adicionalmente, `create_room` ejecuta `StdRng::from_entropy()` mientras retiene `self.rooms.write().await` (`room.rs:323-336, 399-400`).

3. **[ALTO] Contención de escritura en SQLite bloqueando fin de partida + bug de `PRAGMA busy_timeout` + leaderboard sin índice**
   - **Evidencia:** `crates/server/src/db.rs:31-46, 48-75, 84-125, 155-166`, `crates/server/src/room.rs:222-224, 1097-1103, 1266-1272`.
   - **Impacto:** `PRAGMA busy_timeout = 5000;` (`db.rs:44-46`) se ejecuta una sola vez sobre un pool de 5 conexiones, dejando las otras 4 conexiones con `busy_timeout = 0` (propensas a `SQLITE_BUSY` inmediato); tampoco se configura `PRAGMA synchronous = NORMAL`. `record_match` (`db.rs:84-125`) lanza `1 + N` (hasta 7) operaciones `INSERT`/`UPSERT` independientes sin transacción explícita y se ejecuta con `.await` **antes** de despachar `GameFinished`/`GameState` (`room.rs:1097-1103, 1266-1272`). Además, `participant_names()` (`room.rs:222-224`) incluye `"Bot-1".."Bot-5"`, generando contención constante sobre las mismas filas en `player_stats`, y `top_players` (`db.rs:155-166`) ordena sin índice secundario.

4. **[ALTO] Doble serialización JSON + snapshots completos por turno + bug de acciones duplicadas + doble heartbeat sin timeout**
   - **Evidencia:** `crates/server/src/room.rs:94-124, 1122-1145, 1501-1503`, `crates/server/src/routes.rs:99, 107, 115, 123-139`, `crates/server/src/protocol.rs:62-105`, `crates/game-uno-nomercy/src/engine.rs:935-974`, `apps/client/src/transport/WebSocketTransport.ts:88-92`, `apps/client/src/App.tsx:307-308`.
   - **Impacto:** Bajo el `Mutex<Room>`, `view_and_actions_json` y `apply_action_json` (`room.rs:94-124`) construyen árboles `serde_json::Value`; luego `collect_turn_updates` (`room.rs:1122-1145`) clona `Vec<Value>` por jugador humano y cada writer vuelve a ejecutar `serde_json::to_string(&msg)` (`routes.rs:107`). Cada acción envía 2 frames separados (`GameEvents` y snapshot completo `GameState`, sin deltas ni versión incremental). Por otro lado, `engine.rs:935-974` duplica por copy-paste el bloque de `CallUno` y `CatchUno` en `valid_actions`. En red, el servidor envía `Ping` RFC-6455 cada 25s (`routes.rs:99, 115`) sin comprobar `Pong` ni timeout de lectura (`routes.rs:123-139`), mientras el cliente envía un segundo `{"type":"ping"}` JSON cada 25s (`WebSocketTransport.ts:88-92`) cuyo `Pong` se ignora (`App.tsx:307-308`), generando ~400 mensajes/s innecesarios a 10,000 usuarios.

5. **[MEDIO-ALTO] Doble re-render en React, animaciones con layout thrashing y ausencia de guards contra doble clic**
   - **Evidencia:** `apps/client/src/App.tsx:49-88, 232-286, 458-465, 646`, `apps/client/src/views/GameTableView.tsx:130-134, 167-168, 234-253, 273-299, 501-506, 794-805, 945, 961-995`, `apps/client/src/components/PlayerBadge.tsx:42, 172-175`, `apps/client/src/components/UnoCard.tsx:78, 85, 116, 139, 150`, `apps/client/src/styles/tokens.css:65-66, 83, 88`, `apps/client/src/index.css:15-16`, `apps/client/src/views/OnlineLobbyView.tsx:258, 266, 276, 385, 410, 456`.
   - **Impacto:** Los dos frames WebSocket por turno provocan dos ciclos completos de re-render desde `App.tsx` hasta las hojas; ningún componente clave (`UnoCard`, `UnoCardBack`, `PlayerBadge`, `EventFeed`, `TableJuiceOverlay`, `GameTableView`) usa `React.memo`. En `App.tsx:646` se pasa una función inline a `onDismissMercyAlert`, lo que reinicia el temporizador de `4.2s` en `GameTableView.tsx:130-134` en cada render. En animación, `PlayerBadge.tsx:172-175` anima `width` (provocando *layout reflow*) junto con `layout` (`PlayerBadge.tsx:42`); `GameTableView.tsx:963, 981-984` combina `layout="position"` con `marginLeft` dinámico; las manos grandes aplican hasta 3 capas `filter: drop-shadow` por carta (`tokens.css:83, 88`, `UnoCard.tsx:78, 85, 116, 139, 150`); se repite `feTurbulence` SVG (`index.css:15-16`, `tokens.css:65-66`); y al robar cartas se ejecuta `getBoundingClientRect()` síncrono (`GameTableView.tsx:167-168`). Finalmente, no existen bloqueos de envío en vuelo (`pendingAction`) en mesa ni en lobby, permitiendo envíos duplicados por doble clic.

---

### 1.4 Hallazgos detallados por capa

| Capa | Qué se encontró (evidencia exacta) | Aspecto positivo verificado |
|---|---|---|
| **Backend y concurrencia** | - `list_public_rooms()` (`room.rs:289-304`) bloquea todas las salas secuencialmente.<br>- `mpsc::unbounded_channel` (`routes.rs:90`, `room.rs:23, 33`) sin límite de cola.<br>- `StdRng::from_entropy()` bajo `rooms.write()` (`room.rs:323-336, 399-400`), en inicios (`room.rs:856, 1002`) y en cada turno bot (`room.rs:134, 1220`).<br>- `ScheduleGraceCleanup` (`room.rs:1413-1432`) lanza tareas `sleep(120s)` no cancelables; salas en lobby o finalizadas con un cliente conectado no caducan.<br>- `routes.rs:142` llama `writer.abort()` descartando frames pendientes.<br>- Sin `max_connections`, `max_rooms`, ni *rate limiting* por socket/IP.<br>- Servicio de estáticos (`routes.rs:180-225`) hace 2x `canonicalize` + `read` desde disco por petición sin caché ni compresión. | `AppState` (`room.rs:236-242`) usa `Arc<Mutex<Room>>` por sala, aislando turnos entre partidas distintas; `persist_match` se ejecuta tras soltar el `Mutex<Room>`. |
| **Motor de juego** | - Bloque duplicado en `valid_actions` (`engine.rs:935-974`) que emite dos veces `CallUno` y `CatchUno` (reflejado en UI en `GameTableView.tsx:794-805`).<br>- `view_for` (`engine.rs:840-874`) clona `my_hand` y todos los nombres `String` para cada espectador humano y también para bots (`room.rs:132`).<br>- `UnoBot` (`bot.rs:160-164, 297, 308-314`) asigna `Vec`s temporales por cada acción candidata evaluada. | `UnoNoMercyGame` (`engine.rs:27-39`) mantiene un estado compacto sin historial creciente en memoria y un mazo fijo `Copy` de 168 cartas. |
| **Red y protocolo** | - 2 frames separados por turno (`GameEvents` + `GameState` completo en `protocol.rs:62-105`, `room.rs:1122-1145`), sin deltas ni número de secuencia.<br>- Doble serialización (`Value` bajo lock -> clone -> `to_string` en `routes.rs:107`).<br>- Doble heartbeat (`routes.rs:99, 115` + `WebSocketTransport.ts:88-92`) sin verificación de `Pong` ni timeout de lectura.<br>- `WebSocketTransport.ts:119-125` sin reconexión automática con *backoff* exponencial. | `ws_handler` (`routes.rs:83-84`) limita el tamaño máximo de frame/mensaje entrante a `16 KiB`. |
| **Frontend y fluidez** | - 2 renders raíz por turno desde `App.tsx:49-88, 232-286` y cero `React.memo`.<br>- `GameTableView.tsx:234-253, 945` recalcula `Set`/`Map` y escanea `O(hand * validActions)` en cada render.<br>- Closures/estilos inline en listas de hasta 24 cartas (`GameTableView.tsx:961-995`) y reinicio involuntario del timer Mercy (`App.tsx:646`, `GameTableView.tsx:130-134`).<br>- Animación de `width` (`PlayerBadge.tsx:172-175`), `layout` en badges/cartas, múltiples `drop-shadow`, `feTurbulence` duplicado y `getBoundingClientRect()` síncrono (`GameTableView.tsx:167-168`).<br>- Sin guard de envío en vuelo en mesa ni en `OnlineLobbyView.tsx:258, 266, 276, 385, 410, 456`. | El cliente de escritorio Tauri ya separa el modo offline (`TauriOfflineTransport.ts`), modelo replicable en web para modo "Solo vs IA". |
| **Base de datos e infra** | - `PRAGMA busy_timeout = 5000` (`db.rs:44-46`) aplica solo a 1 de las 5 conexiones del pool; falta `PRAGMA synchronous = NORMAL`.<br>- `record_match` (`db.rs:84-125`) realiza hasta 7 escrituras sin transacción antes de notificar `GameFinished`.<br>- Contención en `player_stats` por `"Bot-1".."Bot-5"` (`room.rs:222-224`) y `top_players` (`db.rs:155-166`) sin índice.<br>- VM `256mb` (`fly.toml:32-34`), `render.yaml` efímero, sin `[profile.release]` en `Cargo.toml`. | `sqlx::sqlite::SqlitePool` descarga las consultas de SQLite fuera de los hilos principales de Tokio y `Dockerfile` ya usa build multi-stage `--release`. |

---

## 2. Qué se hizo y cómo se hizo

En estricto cumplimiento de la regla de **cero cambios a ciegas en Fase 0**, únicamente se ejecutó una inspección estática en modo solo lectura:

1. Se inventarió la estructura completa del repositorio mediante listado de archivos versionados y manifiestos (`Cargo.toml`, `package.json`, `Dockerfile`, `fly.toml`, `render.yaml`, `railway.json`).
2. Se trazaron los flujos de extremo a extremo (*hot paths*) desde la entrada HTTP/WebSocket en `crates/server`, pasando por el motor en `crates/game-uno-nomercy`, la persistencia en `db.rs`, hasta el transporte y árbol de componentes React en `apps/client`.
3. Se verificaron directamente las líneas críticas en `room.rs`, `db.rs` y `engine.rs` para confirmar cada hallazgo con evidencia exacta `archivo:línea`.
4. Se documentó este diagnóstico y la hoja de ruta de las Fases 1 a 5 en `docs/rendimiento/00_auditoria_inicial.md`, sin modificar ningún archivo de código productivo.

---

## 3. Resultados (Antes vs. Después)

En Fase 0 no se aplicaron cambios de código ni se ejecutó la suite de carga (planificada para Fase 5). La siguiente tabla establece la **línea base verificada estáticamente** y los objetivos medibles para las siguientes fases:

| Dimensión | Línea base actual (Antes — verificado en código) | Objetivo tras Fases 1–4 (por medir en Fase 5) |
|---|---|---|
| **Canales WS y memoria por usuario** | `mpsc::unbounded_channel` sin cota; sin timeout de lectura WS; salas inactivas sin TTL | Canales acotados con desconexión por lentitud; heartbeat + idle timeout real; TTL de salas y tareas cancelables |
| **Listado de salas públicas** | Escaneo `O(N)` bloqueando todas las salas secuencialmente, sin paginación | Índice/caché ligero de salas públicas en `O(1)`/`O(k)` paginado sin tocar salas privadas o en partida |
| **Serialización por turno** | Rust -> `Value` bajo lock -> clone x `N` -> `to_string` x `N` + 2 frames separados + acciones duplicadas | Serialización compartida una vez por mensaje (`Arc<str>`/bytes) + eliminación de duplicados en `valid_actions` + protocolo optimizado |
| **Persistencia en fin de partida** | Hasta 7 queries SQLite sin transacción bloqueando `GameFinished`; `busy_timeout` en 1/5 conexiones; bots en `player_stats` | Transacción única desacoplada del envío de `GameFinished`; pragmas aplicados por conexión (`after_connect`); índice de ranking |
| **Fluidez frontend (FPS / renders)** | 2 re-renders raíz por turno, `width` animado, 72+ `drop-shadow`, sin guards de doble clic | 1 render consolidado con `React.memo` y selectores estables; animaciones GPU (`transform`/`opacity`); lock de acción en vuelo |
| **Capacidad estable medida** | No medida aún (techo teórico bajo por VM `256mb` + riesgos críticos) | Medición empírica exacta (10 → 10,000 bots, p50/p95/p99, RAM/CPU y punto de quiebre) en Fase 5 |

---

## 4. Qué falta por hacer (Plan de ataque — Fases 1 a 5)

| Fase | Alcance y archivos objetivo | Entregable obligatorio |
|---|---|---|
| **Fase 1: Backend y motor de juego** | - Desacoplar `list_public_rooms()` del bloqueo de todas las salas (`room.rs:289-304`) y sacar `StdRng::from_entropy()` fuera del `write lock` (`room.rs:323-336`).<br>- Reemplazar `unbounded_channel` por canales acotados (`routes.rs:90`, `room.rs:23, 33`).<br>- Implementar timeout real de `Pong`/lectura, limpieza/TTL de salas inactivas, *rate limiting* por conexión y límite global de conexiones/salas (`routes.rs`, `room.rs`).<br>- Corregir duplicación de `CallUno`/`CatchUno` en `engine.rs:935-974` y reducir asignaciones en `view_for` / `UnoBot`.<br>- Serializar mensajes compartidos una sola vez antes del broadcast (`room.rs:94-124`, `routes.rs:107`). | `docs/rendimiento/01_backend_concurrencia.md` |
| **Fase 2: Red y protocolo WebSockets** | - Unificar/compactar mensajes por turno y evaluar envío de deltas o payloads reducidos (`protocol.rs`, `room.rs:1122-1145`).<br>- Eliminar el ping redundante a nivel de aplicación o integrarlo al heartbeat real (`WebSocketTransport.ts:88-92`, `room.rs:1501-1503`, `App.tsx:307-308`).<br>- Añadir reconexión automática con *backoff* exponencial en `WebSocketTransport.ts`. | `docs/rendimiento/02_red_websockets.md` |
| **Fase 3: Frontend y fluidez** | - Consolidar actualizaciones de estado para evitar doble render raíz (`App.tsx`), estabilizar callbacks (`onDismissMercyAlert`) y memoizar `UnoCard`, `PlayerBadge`, `EventFeed`, `TableJuiceOverlay`.<br>- Reemplazar animación de `width` por `scaleX` (`PlayerBadge.tsx:172-175`), reducir filtros `drop-shadow` y capas `feTurbulence`, evitar `getBoundingClientRect()` síncrono innecesario.<br>- Añadir guard de envío en vuelo / anti-doble clic en mesa y lobby (`GameTableView.tsx`, `OnlineLobbyView.tsx`). | `docs/rendimiento/03_frontend_render.md` |
| **Fase 4: Datos e infraestructura** | - Aplicar `PRAGMA busy_timeout` y `PRAGMA synchronous = NORMAL` en cada conexión del pool (`db.rs`), envolver `record_match` en transacción única, sacar su ejecución fuera de la ruta crítica de entrega de `GameFinished`, excluir o separar stats de bots e indexar `player_stats`.<br>- Evaluar ejecución local en navegador (WASM o cliente) para el modo "Solo vs IA" (`App.tsx:361-394`), cachear estáticos con ETag/compresión (`routes.rs:180-225`), añadir `[profile.release]` en `Cargo.toml` y revisar recursos en `fly.toml`, `Dockerfile`, `render.yaml` y `railway.json`. | `docs/rendimiento/04_infraestructura_datos.md` |
| **Fase 5: Pruebas de carga y estrés** | - Construir suite reproducible en `load-tests/` con 4 escenarios (Base `10→500`, Estrés `1,000→10,000`, Spike `50→2,000` y Soak `15–30 min`).<br>- Ejecutar contra el servidor compilado en `--release` y registrar punto de quiebre, latencias p50/p95/p99, errores, CPU y RAM. | `docs/rendimiento/05_reporte_estres.md` |

### Deuda técnica para escalar más allá de un nodo (>10,000 usuarios)
- **Estado distribuido:** Migrar el registro de salas y enrutamiento de WebSockets fuera de la memoria de un único proceso (por ejemplo, Redis Pub/Sub + *sticky sessions* o particionamiento por sala) y reemplazar SQLite en volumen local por PostgreSQL administrado si se requiere multi-instancia real.

---

### Checklist de cierre — Fase 0
- [x] Inventario completo del stack y versiones exactas verificado en manifiestos.
- [x] Rutas críticas mapeadas con evidencia `archivo:línea`.
- [x] Top 5 riesgos de escalabilidad identificados y priorizados.
- [x] Cero archivos de código productivo modificados.
- [ ] Confirmación del usuario para iniciar la **Fase 1 (Backend y Motor de Juego)**.
