# Apartado: Servidor Online — Hardening, Deploy Gratuito y Prueba LAN (PC ↔ Android)

- **Estado:** Desplegado en Render (`https://uno-mercy-server-osub.onrender.com`) + Portal Web SPA y PWA instalados
- **Última actualización:** 2026-12-04

## 1. Qué se hizo
Se endureció el servidor autoritativo (`crates/server`) para entorno productivo, se habilitó el servido integrado de la **portada web visual de UNO Mercy** (`apps/client/dist`) con soporte **PWA** y bloque de descarga/instalación para **PC (Windows), Android e iOS**, se corrigió el orden de persistencia SQLite antes de `GameFinished`, se agregó mantenimiento activo (*keepalive*) en WebSockets y se desplegó en **Render Free** en `https://uno-mercy-server-osub.onrender.com`.

## 2. Cómo se hizo
- **`crates/server/src/db.rs`:**
  - Activación de `PRAGMA journal_mode = WAL;` y `PRAGMA busy_timeout = 5000;` al conectar SQLite para evitar bloqueos de escritura concurrente al cerrar partidas.
  - Nuevo método `Database::ping()` (`SELECT 1`) para comprobación real de salud.
- **`crates/server/src/lib.rs`, `main.rs`, `routes.rs` y `room.rs`:**
  - `build_router_with_options` acepta `CORS_ORIGINS` (lista separada por comas) y `STATIC_DIR` (por defecto `/app/public` si contiene `index.html`) para servir la portada React/Vite en `/` con *fallback* SPA seguro (validando `canonicalize` contra *path traversal*).
  - `shutdown_signal()` maneja `Ctrl+C` (y `SIGTERM` en Linux/Docker) con `with_graceful_shutdown` para drenar conexiones limpiamente.
  - `/health` consulta `state.db.ping().await` y devuelve `200 OK` (`db: "ok"`) o `503 SERVICE_UNAVAILABLE` (`db: "degraded"`).
  - `/api/stats` y `/api/matches/recent` registran errores internos con `tracing::error!` sin filtrar detalles crudos de SQLite al cliente.
  - `/ws` limita `max_message_size` y `max_frame_size` a `16 KiB` y envía `Message::Ping` cada `25s` para evitar cortes por *timeouts* de proxies o Wi-Fi móvil.
  - `handle_game_action` y `drive_bot_turns` en `room.rs` ejecutan `persist_match` **antes** de emitir `ServerMessage::GameFinished`, eliminando la condición de carrera al consultar historial tras cerrar partida.
- **`crates/server/Dockerfile` y `.dockerignore`:**
  - Imagen multi-stage en 3 etapas (`node:22-slim` para compilar `apps/client/dist` → `rust:1-bookworm` para `server` → `debian:bookworm-slim`) con usuario no-root (`appuser` UID `1000`), `STATIC_DIR=/app/public` y `HEALTHCHECK` HTTP contra `/health`.
  - `.dockerignore` excluye `target/`, `node_modules/`, `dist/`, `.git/` y bases locales para acelerar el *build* remoto.
- **`apps/client` (Portal Web, PWA y Multi-plataforma):**
  - `public/uno-icon.svg`, `public/manifest.webmanifest` y meta tags en `index.html` para instalar como PWA en escritorio/móvil y pantalla completa en Safari iOS.
  - `src/utils/storage.ts` (`resolveDefaultServerUrl`) conecta automáticamente contra `window.location.origin` desde web o contra `https://uno-mercy-server-osub.onrender.com` en clientes Tauri empaquetados.
  - `src/views/GameHubView.tsx` añade la sección **Instalar App (Offline + Online)** con enlaces para **PC (Windows)**, **Android (APK)**, botón automático PWA (`beforeinstallprompt`) y guía **iOS (Safari)**.
- **`render.yaml` y `fly.toml`:**
  - `render.yaml` listo para Blueprint gratuito con `healthCheckPath: /health`.
  - `fly.toml` listo con `force_https = true`, máquina compartida (`256mb`) y volumen persistente `uno_mercy_data` montado en `/app/data`.
- **`apps/client/src/transport/WebSocketTransport.ts` y `src/__tests__/wsTransport.test.ts`:**
  - *Keepalive* cliente cada `25s` enviando `{"type":"ping"}` con limpieza estricta de temporizador al cerrar o desconectar.
  - Tests unitarios para normalización `https:// → wss://`, `http:// → ws://` y direcciones LAN.

## 3. Resultados y verificación
- `.\scripts\check.ps1`:
  - `cargo fmt --all -- --check`: **OK**
  - `cargo clippy --workspace --all-targets -- -D warnings`: **0 warnings**
  - `cargo test --workspace`: `game_uno_nomercy` (**16 passed; 0 failed**), `server` (**11 passed; 0 failed**, incluyendo `health_and_games_endpoints_return_ok`, `cors_restricted_origins_only_echoes_allowed_origin`, `static_dir_serves_web_client_and_blocks_traversal` y `rematch_with_nonzero_bot_delay_does_not_stall`).
- `apps/client`:
  - `npm run typecheck`: **0 errores**.
  - `npm test`: **5 archivos / 19 tests en verde** (incluye `src/__tests__/wsTransport.test.ts`).
  - `npm run build`: **`vite build` exitoso (`exit 0`, 5.81s)**.

## 4. Guía rápida: Prueba en vivo PC ↔ Android (LAN)
1. **En la PC (PowerShell):** abrir el firewall local para TCP `3000` si Windows lo solicita y levantar el servidor:
   ```powershell
   cd C:\UNO_MERCY
   cargo run -p server
   ```
   Obtener la IP local de tu PC en la misma red Wi-Fi (`ipconfig` → dirección IPv4, por ejemplo `192.168.1.50`).
2. **En Android (APK o navegador móvil en el mismo Wi-Fi):**
   - Ir a **Modo Online** y en el campo **Servidor** ingresar `http://<IP-DE-TU-PC>:3000`.
   - Tocar **Conectar** y unirse por código a la sala creada desde tu PC Tauri Desktop (o viceversa).
   - El cliente convierte automáticamente `http://...` a `ws://.../ws` y mantiene la sesión viva cada `25s`.

## 5. Guía rápida: Deploy gratuito en la nube (`wss://`)
- **Opción Principal 100% Gratuita (sin tarjeta) — Railway Free (`railway.json`):**
  1. Entrar a https://railway.com e iniciar sesión con GitHub.
  2. Tocar **New Project → Deploy from GitHub repo**, elegir `ZLUCK4270/UNO_MERCY` y seleccionar la rama **`Luciano`** (detecta automáticamente `railway.json` y `crates/server/Dockerfile`).
  3. Una vez compilado, ir a **Settings → Networking → Generate Domain** (puerto detectado `3000`).
  4. Copiar el dominio público (`https://<tu-servicio>.up.railway.app`) en el campo **Servidor** de UNO Mercy (`WebSocketTransport` conecta por `wss://.../ws`, y nuestro ping cada `25s` mantiene la sala activa mientras haya jugadores).
  *(Nota: Hugging Face Spaces movió el SDK Docker a plan de pago (`Paid`), por lo que quedó descartado para el tier gratuito).*
- **Opción Alternativa — Fly.io (con SQLite persistente en volumen `/app/data`, requiere tarjeta):**
  1. Instalar `flyctl` e iniciar sesión (`fly auth login`).
  2. Crear el volumen gratuito en tu región (`gru` / la más cercana): `fly volumes create uno_mercy_data --size 1 --region gru`.
  3. Desplegar desde la raíz del repo: `fly deploy`.
  4. Usar la URL `https://<tu-app>.fly.dev` en el campo **Servidor** de UNO Mercy (`WebSocketTransport` usa `wss://.../ws` automático).
- **Opción Alternativa — Render (Blueprint desde GitHub, sin tarjeta):**
  1. Conectar el repositorio en Render → **New + → Blueprint** (detecta `render.yaml` en la raíz).
  2. Configurar opcionalmente `CORS_ORIGINS` si querés limitar orígenes web.
  3. Copiar la URL `https://<servicio>.onrender.com` en el cliente. *(Nota: el plan free de Render duerme tras 15 min de inactividad.)*

## 6. Qué falta hacer
- Probar físicamente una partida PC ↔ Android usando tu IP LAN o desplegar el servidor en Fly.io / Render y hacer el commit correspondiente a este bloque.
- **Paso 4 (siguiente bloque mayor):** sumar un segundo juego al Hub reutilizando `DynBoardGame` (ej. **Dominó** o **Ludo**).
