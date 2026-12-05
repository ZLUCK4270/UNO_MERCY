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
  - `GameHubView.tsx` actualiza el CTA principal (`Jugar vs Bots (Solo)` en web / `Jugar Offline vs Bots` en Tauri), detecta la plataforma del visitante (`windows` / `android` / `ios`) y unifica el panel de 3 tarjetas con enlaces directos de descarga `.exe`/`.msi`, `.apk`, perfil iOS `.mobileconfig`, botón PWA (`beforeinstallprompt`) y guía Safari.
- **`apps/client/src/utils/installers.ts` y `apps/client/src/__tests__/installers.test.ts`:**
  - Helpers puros para detección de plataforma, formateo de tamaños en MB, parseo de assets `.exe`/`.msi`/`.apk` de `/releases/latest` y manejo seguro de `404` / red sin lanzar excepciones.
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
  - `npm.cmd test`: **7 archivos / 25 tests en verde** (`soloMatchFlow.test.ts` (3), `installers.test.ts` (3), `storage.test.ts` (4), `wsTransport.test.ts` (3), `gameUtils.test.ts` (4), `cardPresentation.test.ts` (4), `gameFeel.test.ts` (4)).
  - `npm.cmd run build`: **`vite build` exitoso (`exit 0`, 6.12s)** generando `dist/` con `icons/icon-{180,192,512}.png`, `sw.js` y `uno-mercy-ios.mobileconfig`.
- **CI YAML y Plist:**
  - Validación con `yaml.safe_load` sobre `.github/workflows/release-installers.yml` y `plistlib.load` sobre `uno-mercy-ios.mobileconfig`: **`YAML_AND_PLIST_OK UNO Show 'Em No Mercy`**.

## 4. Qué falta hacer
1. Ejecutar `git push origin Luciano` para que Render redespliegue el portal web con Solo vs Bots, PWA y descargas unificadas.
2. Ejecutar `git tag v0.1.0` y `git push origin v0.1.0` (o lanzar **Actions → Release Installers → Run workflow**) para publicar `uno-mercy-windows-setup.exe`, `uno-mercy-windows-setup.msi`, `uno-mercy-android-arm64.apk` y `uno-mercy-ios.mobileconfig` en GitHub Releases.
3. Opcional futuro: configurar secretos de firma Android permanentes (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASS`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASS`) en GitHub Secrets antes de actualizar versiones futuras en dispositivos Android.
4. Siguiente gran bloque de producto: añadir el segundo juego (**Dominó Clásico** o **Ludo**) al Game Hub sobre `DynBoardGame`.
