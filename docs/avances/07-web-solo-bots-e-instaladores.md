# Apartado: Juego Web Solo vs Bots e Instaladores Multiplataforma (PC, Android e iOS)

- **Estado:** Implementado y verificado en cliente + pipeline CI de releases listo
- **Última actualización:** 2026-12-04

## 1. Qué se hizo
Se habilitó la experiencia completa tanto desde **navegador web / PWA** como desde **instaladores nativos para PC y Android** (e instalación **PWA en iOS Safari**):
1. **Partidas Solo vs Bots directamente desde la Web:** al pulsar **Jugar vs Bots (Solo)** desde un navegador o PWA (en Render o localhost), el cliente crea automáticamente una sala privada en el servidor WebSocket, la llena con 1 a 5 bots en la dificultad elegida (`Fácil`, `Normal`, `No Mercy` o `Despiadado`) e inicia la mesa al instante sin requerir Tauri ni modificaciones al protocolo Rust. Dentro de la app nativa Tauri (PC/Android), el mismo flujo continúa ejecutándose 100% offline con `TauriOfflineTransport`.
2. **Interfaz limpia para usuario final:** se eliminó el aviso de desarrollo `npm run tauri dev` de `OfflineSetupView.tsx` y se unificaron los mensajes de `GameHubView.tsx` para distinguir entre juego inmediato en web y juego offline mediante la app instalada.
3. **Pipeline automatizado y descargas directas unificadas:**
   - Se agregó `.github/workflows/release-installers.yml` para compilar los instaladores de **Windows** (`uno-mercy-windows-setup.exe` / `.msi`), el **APK firmado para Android** (`uno-mercy-android-arm64.apk`) y adjuntar el perfil iOS (`uno-mercy-ios.mobileconfig`) en GitHub Releases.
   - Se generaron iconos PNG/ICO propios (`180x180`, `192x192`, `512x512` y `.ico` multiresolución), perfil Apple Web Clip (`public/uno-mercy-ios.mobileconfig` servido con MIME `application/x-apple-aspen-config` desde `crates/server`), Service Worker (`public/sw.js`) para instalación PWA en Chrome/Edge y resolución automática del último Release mediante la API de GitHub en `GameHubView.tsx`.

## 2. Cómo se hizo
- **`apps/client/src/transport/soloMatchFlow.ts` y `apps/client/src/__tests__/soloMatchFlow.test.ts`:**
  - `getSoloRuntimeMode(inTauri)` distingue `"tauri-offline"` frente a `"web-private-bots"`.
  - `buildWebSoloCreateRoomMessage(playerName, botCount)` normaliza el nombre (respaldo `"Jugador"`), acota los bots a `[1, 5]` y construye `{ type: "create_room", is_public: false, max_players: botCount + 1, ... }`.
  - `buildWebSoloStartSequence(difficulty)` genera la secuencia ordenada `[{ type: "fill_with_bots", difficulty }, { type: "start_game" }]`.
- **`apps/client/src/App.tsx`:**
  - Incorpora `pendingWebBotMatchRef`, `isWebSoloMatchRef` y el helper `clearPendingWebBotMatch()` para orquestar la transición automática `room_created` → `fill_with_bots` → `start_game` → `table` con *timeout* de seguridad de `15s`.
  - Al salir de una partida Solo en Web (`exitTable` o retorno al lobby antes de iniciar), limpia la sala y vuelve directamente al Hub principal (`"hub"`).
- **`apps/client/src/views/OfflineSetupView.tsx` y `GameHubView.tsx`:**
  - `OfflineSetupView.tsx` reemplaza la alerta amarilla de desarrollo por un aviso informativo limpio indicando cuándo la mesa corre en sala privada web vs motor Rust local.
- **`apps/client/src/views/LandingPortalView.tsx`, `src/utils/appContext.ts` y `src/App.tsx`:**
  - `shouldStartOnDownloadPortal(inTauri, standalonePwa)` separa el flujo: los navegadores web abren la portada `LandingPortalView` (presentación + descargas directas PC `.exe`/`.msi`, Android `.apk`, iOS Próximamente + botón **"Jugar Ahora en la Web"**), mientras que las apps instaladas (PC Tauri, Android APK y PWA standalone) entran directo a `GameHubView` sin tarjetas de descarga redundantes.
- **`apps/client/src/views/GameHubView.tsx`, `OfflineSetupView.tsx` y `OnlineLobbyView.tsx`:**
  - `GameHubView.tsx` se limpia de tarjetas de descarga, incorpora navegación por pestañas en móvil (`Jugar` · `Ranking` · `Historial`) para eliminar el scroll largo y mantiene la vista completa de escritorio en `lg:`.
  - `OfflineSetupView.tsx` añade la vista previa visual **Mesa Previa** (`Jugador + 1..5 Bots` según dificultad); `OnlineLobbyView.tsx` oculta la URL avanzada en un botón **Servidor / LAN** desplegable para priorizar **Crear Sala**, **Unirse por Código** y **Salas Públicas**.
- **`apps/client/src/utils/installers.ts` y `apps/client/src/__tests__/installers.test.ts`:**
  - Helpers puros para detección de plataforma, formateo de tamaños en MB, enlaces canónicos directos (`getDefaultDirectInstallers()`) inmunes al *rate limit* (`403`) de la API REST de GitHub y enriquecimiento opcional de versión/tamaño vía `/releases/latest`.
- **Iconos, PWA y soporte iOS (`apps/client/public/` y `crates/server`):**
  - Iconos `icons/icon-180.png`, `icons/icon-192.png`, `icons/icon-512.png`, `src-tauri/icons/icon.{png,ico}`, `manifest.webmanifest`, `sw.js`, registro de Service Worker en `src/main.tsx` y `uno-mercy-ios.mobileconfig`.
  - `crates/server/src/routes.rs` sirve `.mobileconfig` con `Content-Type: application/x-apple-aspen-config`, verificado en `crates/server/src/tests.rs`.
- **`.github/workflows/release-installers.yml`:**
  - Disparable manualmente (`workflow_dispatch` con input `tag`, por defecto `v0.1.0`) o mediante tags `v*`.
  - **`build-windows` (`windows-latest`):** instala Node 22 + Rust estable, ejecuta `npm run tauri build` y normaliza los nombres a `uno-mercy-windows-setup.exe` y `uno-mercy-windows-setup.msi`.
  - **`build-android` (`ubuntu-latest`):** configura Node 22, Java 21 (`setup-java@v5`), Rust `aarch64-linux-android`, resuelve `platforms;android-37.0` (con enlace simbólico a `android-37`), Build Tools `36.0.0`, NDK `27.2.12479018`, normaliza permisos/CRLF de `gradlew`, ejecuta `npx tauri android build --apk --target aarch64`, alinea con `zipalign` y firma con `apksigner` generando `uno-mercy-android-arm64.apk`.
  - **`publish-release`:** usa `if: always() && (needs.build-windows.result == 'success' || needs.build-android.result == 'success')` para publicar los instaladores que hayan compilado correctamente junto con `uno-mercy-ios.mobileconfig` mediante `softprops/action-gh-release@v2`.

## 3. Resultados y verificación
- **`.\scripts\check.ps1`:**
  - `cargo fmt --all -- --check`: **OK**
  - `cargo clippy --workspace --all-targets -- -D warnings`: **0 warnings**
  - `cargo test --workspace`: `game_uno_nomercy` (**16 passed; 0 failed**), `server` (**11 passed; 0 failed**, incluyendo `static_dir_serves_web_client_and_blocks_traversal` verificando MIME `application/x-apple-aspen-config`).
- **`apps/client`:**
  - `npm.cmd run typecheck`: **0 errores**.
  - `npm.cmd test`: **8 archivos / 27 tests en verde** (`appContext.test.ts` (1), `soloMatchFlow.test.ts` (3), `installers.test.ts` (4), `storage.test.ts` (4), `wsTransport.test.ts` (3), `gameUtils.test.ts` (4), `cardPresentation.test.ts` (4), `gameFeel.test.ts` (4)).
  - `npm.cmd run build`: **`vite build` exitoso (`exit 0`, 5.91s)** generando `dist/` con `icons/icon-{180,192,512}.png` y `sw.js`.
- **CI YAML y Plist:**
  - Validación con `yaml.safe_load` sobre `.github/workflows/release-installers.yml` y `plistlib.load` sobre `uno-mercy-ios.mobileconfig`: **`YAML_AND_PLIST_OK UNO Show 'Em No Mercy`**.

## 4. Qué falta hacer
1. Ejecutar `git push origin Luciano` para actualizar Render con las descargas directas inmunes a *rate limit* e iOS en modo **Próximamente**.
2. Confirmar que el último release publicado (`v0.1.1`) completó el job `Build Android APK` en GitHub Actions (si `v0.1.1` se disparó antes del fix `d86113e`, publicar un tag `v0.1.2` o re-ejecutar el workflow con el commit ya subido).
3. Probar en vivo la descarga directa e instalación real del `.exe` en Windows y del `.apk` en Android (incluyendo **Offline vs Bots** y **Multijugador Online**).
4. Merge/PR de `Luciano` hacia `main` para dejar `Release Installers` visible en el menú lateral de GitHub Actions.
5. Implementar soporte nativo/instalador de **iOS** cuando se cuente con macOS + cuenta Apple Developer, y continuar con el **Paso 4** del roadmap (segundo juego: Dominó Clásico o Ludo sobre `DynBoardGame`).
