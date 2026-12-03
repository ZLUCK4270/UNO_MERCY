# Diseño de Arquitectura y Motor Gráfico por Apartados — Game Hub (`UNO_MERCY`)

Este documento define el diseño exacto de cada apartado de la aplicación multiplataforma (**PC Windows/Linux + Android**) que se construirá en la **Fase 3** (`apps/client` con **Tauri v2 + React + TypeScript + Tailwind CSS + Framer Motion**), conectada directamente al motor Rust de Fase 1 (`engine-core` + `game-uno-nomercy`) y al servidor multijugador de Fase 2 (`crates/server`).

---

## Arquitectura General de Capas

```text
+-------------------------------------------------------------------+
|                   apps/client (React + Tailwind + Framer Motion)  |
|  [Game Hub]   [Config Offline]   [Lobby Online]   [Mesa Gráfica]  |
+----------------------------------+--------------------------------+
                                   |
                         Interfaz Unificada
                        `GameTransport` (TS)
                     /                        \
        Modo Offline                           Modo Online
  (Tauri v2 `invoke`)                     (WebSocket `/ws`)
           |                                      |
           v                                      v
  src-tauri (Rust local)                 crates/server (Axum)
  `UnoNoMercyGame` + `UnoBot`            `Room` + `AppState` + SQLite
           \                                      /
            +--------> crates/game-uno-nomercy <-+
                        crates/engine-core
```

---

## Apartado 1: Game Hub (Pantalla de Inicio y Catálogo de Juegos)

### Objetivo
Servir como portal central 100% gratuito y modular para elegir juego, modo (Offline vs Online), perfil del jugador y estadísticas locales/online.

### Diseño Visual y Layout
- **Barra superior (Header):**
  - Logo del Hub + Avatar editable + Nombre del jugador (`localStorage` / preferencias Tauri).
  - Indicador de estado del servidor online (Ping en tiempo real vía `GET /health`).
  - Acceso directo a **Reglas de UNO No Mercy** (modal interactivo) y **Ranking / Historial** (`GET /api/stats`, `GET /api/matches/recent`).
- **Grid de Juegos (Catálogo dinámico):**
  - Lee juegos disponibles desde `GET /api/games` (online) o registro local en Tauri (`list_games`), basado en `GameMeta { id, name, min_players, max_players }`.
  - Tarjeta destacada: **UNO Show 'Em No Mercy** (2–6 jugadores, badge *"168 Cartas · Mercy 25"*).
  - Tarjetas preparadas (`Próximamente`): **Dominó** y **Ludo**, respaldadas por el mismo `trait BoardGame` y `DynBoardGame`.
- **Responsive:**
  - PC (`>= 1024px`): Grid de 3 columnas + panel lateral de estadísticas recientes.
  - Móvil Android (`< 640px`): Carrusel / lista vertical con botones táctiles grandes (`min-h-[52px]`).

---

## Apartado 2: Modo Offline (1 Jugador vs Bots Locales en Rust)

### Flujo Técnico (100% sin Internet)
El frontend no implementa ninguna regla ni lógica de IA en TypeScript; invoca comandos Tauri (`src-tauri/src/commands.rs`) que mantienen la instancia de `UnoNoMercyGame` y `UnoBot` en memoria dentro de un `Mutex`:
- `start_offline_match(player_name, bot_count, difficulty)` -> devuelve `UnoPlayerView` y `valid_actions`.
- `submit_offline_action(action: UnoAction)` -> valida en Rust, ejecuta turno humano, dispara automáticamente turnos de `UnoBot` respetando `think_delay_ms()`, y devuelve `{ events: UnoEvent[], view: UnoPlayerView, valid_actions: UnoAction[] }`.

### Diseño Visual de Configuración Offline
- Selector de **Cantidad de Bots:** 1 a 5 oponentes (`2` a `6` jugadores totales).
- Selector de **Nivel de IA** (3 tarjetas con color distintivo):
  - **Fácil** (`BotDifficulty::Easy`): Juego relajado, retardo `700–1200 ms`.
  - **Normal** (`BotDifficulty::Normal`): Táctico equilibrado, retardo `450–900 ms`.
  - **No Mercy** (`BotDifficulty::Hard`): Agresivo (evita rebote `+4` en 2P, optimiza `DiscardAll`, protege manos cortas ante `7`/`0`, elige color óptimo en Ruleta), retardo `250–600 ms`.
- Botón primario **"¡Repartir Cartas!"** con transición animada hacia la Mesa Gráfica.

---

## Apartado 3: Lobby Online (Salas Privadas, Públicas y Bots)

### Conexión y Protocolo (`crates/server`)
Conectado al endpoint WebSocket `ws://<host>/ws` usando los mensajes tipados definidos en `crates/server/src/protocol.rs`:
- **Crear Sala Privada o Pública:** `CreateRoom { player_name, game_id, is_public, max_players }` -> recibe `RoomCreated { room, your_player_id }`.
- **Unirse por Código (6 caracteres):** `JoinRoom { code, player_name }` -> recibe `RoomJoined { room, your_player_id }`.
- **Explorar Salas Públicas:** `ListPublicRooms` (o polling/botón refrescar vía `GET /api/rooms`) -> recibe `PublicRooms { rooms }`.
- **Controles del Anfitrión (`is_host === true`):**
  - **Rellenar con Bots:** `FillWithBots { difficulty }` (completa los asientos libres hasta `max_players`).
  - **Quitar Bots:** `RemoveBots`.
  - **Iniciar Partida:** `StartGame` (habilitado desde 2 jugadores).

### Diseño Visual del Lobby
- **Código de sala gigante** (ej. `K7M9PQ`) con botón **"Copiar código"** en 1 clic/tap.
- **Mesa de asientos (Slots 1..6):** muestra nombre, badge `ANFITRIÓN`, `BOT (Fácil/Normal/No Mercy)` o `CONECTADO` / `ESPERANDO...`.
- Toggle claro entre **Sala Privada (solo código)** y **Sala Pública (visible en lista)**.

---

## Apartado 4: Motor Gráfico de Mesa y Cartas (2D Interactivo + Framer Motion)

### 4.1 Sistema Visual de Cartas (168 cartas)
Cada `Card` (`{ color: Color | null, kind: CardKind }`) se renderiza como un componente SVG/Tailwind de alta nitidez con esquinas redondeadas, óvalo central inclinado y micro-íconos en ambas esquinas:
- **Paleta de colores:**
  - `Red`: `#E11D48` (Rojo carmesí)
  - `Yellow`: `#F59E0B` (Ámbar dorado con texto oscuro de alto contraste)
  - `Green`: `#10B981` (Esmeralda)
  - `Blue`: `#2563EB` (Azul cobalto)
  - `Wild` (`color: null`): Fondo oscuro `#18181B` con borde arcoíris cuatricolor.
- **Insignias específicas de UNO No Mercy:**
  - `Number(7)` -> Ícono de doble flecha (`SWAP 7`).
  - `Number(0)` -> Ícono circular de rotación (`ROTATE 0`).
  - `DiscardAll` -> Pila de cartas con flecha descendente (`ALL`).
  - `SkipEveryone` -> Doble anillo tachado (`SKIP ALL`).
  - `DrawFour` -> Carta de color + emblema `+4` (distinguible del comodín).
  - `WildReverseDrawFour` -> Comodín con flechas invertidas + `+4`.
  - `WildColorRoulette` -> Comodín con rueda de 4 colores (`RULETA`).
  - `WildDrawSix` / `WildDrawTen` -> Comodín con tipografía gigante `+6` / `+10` y brillo neón de peligro.

### 4.2 Layout Adaptativo PC vs Android
- **PC (Horizontal / Landscape):**
  - Rivales distribuidos en arco superior (hasta 5 avatares alrededor de la mesa).
  - Centro: Mazo de robo (con contador), Pila de descarte (con últimas 3 cartas ligeramente rotadas), indicador animado de sentido (`Clockwise` / `CounterClockwise`), anillo de **Color Activo** y contador pulsante de **Penalización Activa (`+N`)**.
  - Parte inferior: Mano del jugador en abanico interactivo (elevación al hover, opacidad reducida en cartas no jugables, brillo verde en `[JUGABLE]`).
- **Celular Android (Vertical / Portrait):**
  - Barra compacta superior con los rivales en fila horizontal (`Nombre · N cartas · Barra Mercy`).
  - Centro amplio pensado para el pulgar: Descarte + Mazo + Botón grande contextual (`Robar 1` o `Aceptar +N`).
  - Parte inferior: Mano en carrusel horizontal deslizable (`overflow-x-auto` + snap) o doble fila compacta cuando supera 10 cartas.

### 4.3 Animaciones y Feedback de Reglas (Framer Motion)
1. **Mercy Rule (Límite 25 cartas):**
   - Cada avatar tiene una barra de progreso `card_count / 25`.
   - Desde `20` cartas: borde rojo parpadeante y etiqueta `⚠ MERCY`.
   - Al llegar a `25`: animación de estallido/desvanecimiento y sello `ELIMINADO`, reproduciendo el evento `PlayerEliminated`.
2. **Apilamiento (Stacking):**
   - Cada `+2`, `+4`, `+6` o `+10` apilado hace vibrar (`shake`) el contador central `+N` con escala creciente y muestra el mínimo requerido (`Mínimo para apilar: +X`).
3. **Modales Interactivos por Fase (`TurnPhase`):**
   - `AwaitingPlay` + carta `requires_chosen_color`: selector radial de 4 colores (Rojo, Amarillo, Verde, Azul).
   - `AwaitingSwapTarget`: resalta las tarjetas de los rivales activos para tocar/elegir a quién intercambiarle la mano (mostrando su cantidad de cartas).
   - `AwaitingRouletteColor`: muestra una **ruleta visual de 4 colores** para la víctima y anima las cartas robadas una por una hasta detenerse en la carta coincidente.
4. **Regla del 0 (`HandsRotated`):**
   - Banner animado y rotación visual de las siluetas de manos en el sentido horario o antihorario.

---

## Apartado 5: Capa `GameTransport` Unificada (TypeScript)

Para que la Mesa Gráfica sea exactamente la misma en Offline y Online:

```ts
export interface GameTransport {
  mode: "offline" | "online";
  subscribe(listener: (msg: ServerMessage) => void): () => void;
  sendAction(action: UnoAction): Promise<void>;
  disconnect(): void;
}
```

- `TauriOfflineTransport`: envuelve `@tauri-apps/api/core` (`invoke("submit_offline_action", { action })`) y traduce la respuesta al mismo stream de `GameEvents` + `GameState` + `GameFinished`.
- `WebSocketOnlineTransport`: envuelve `WebSocket` contra `crates/server` (`/ws`) enviando `ClientMessage::GameAction` y reemitiendo cada `ServerMessage`.
