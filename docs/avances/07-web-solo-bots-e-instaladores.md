# Apartado: Juego Web Solo vs Bots e Instaladores Multiplataforma (PC, Android e iOS)

- **Estado:** Implementado y verificado en cliente + pipeline CI de releases listo
- **Última actualización:** 2026-12-04

## 1. Qué se hizo
Se habilitó la experiencia completa tanto desde **navegador web / PWA** como desde **instaladores nativos para PC y Android** (e instalación **PWA en iOS Safari**):
1. **Partidas Solo vs Bots directamente desde la Web:** al pulsar **Jugar vs Bots (Solo)** desde un navegador o PWA (en Render o localhost), el cliente crea automáticamente una sala privada en el servidor WebSocket, la llena con 1 a 5 bots en la dificultad elegida (`Fácil`, `Normal`, `No Mercy` o `Despiadado`) e inicia la mesa al instante sin requerir Tauri ni modificaciones al protocolo Rust. Dentro de la app nativa Tauri (PC/Android), el mismo flujo continúa ejecutándose 100% offline con `TauriOfflineTransport`.
2. **Interfaz limpia para usuario final:** se eliminó el aviso de desarrollo `npm run tauri dev` de `OfflineSetupView.tsx` y se unificaron los mensajes de `GameHubView.tsx` para distinguir entre juego inmediato en web y juego offline mediante la app instalada.
3. **Pipeline automatizado de instaladores:** se agregó el flujo de GitHub Actions `.github/workflows/release-installers.yml` para compilar los instaladores de **Windows (`.exe` NSIS / `.msi`)** y el **APK firmado para Android (`aarch64`)**, publicándolos directamente en GitHub Releases.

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
  - `GameHubView.tsx` actualiza el CTA principal (`Jugar vs Bots (Solo)` en web / `Jugar Offline vs Bots` en Tauri) y aclara las opciones de descarga/instalación para PC, Android e iOS Safari PWA.
- **`.github/workflows/release-installers.yml`:**
  - Disparable manualmente (`workflow_dispatch` con input `tag`, por defecto `v0.1.0`) o mediante tags `v*`.
  - **`build-windows` (`windows-latest`):** instala Node 22 + Rust estable y ejecuta `npm run tauri build` en `apps/client`, subiendo `.exe` (NSIS) y `.msi`.
  - **`build-android` (`ubuntu-latest`):** configura Node 22, Java 21, Rust `aarch64-linux-android`, Android SDK 37 / Build Tools `36.0.0` / NDK `27.2.12479018`, ejecuta `npx tauri android build --apk --target aarch64`, alinea con `zipalign` y firma con `apksigner` (usando secretos `ANDROID_KEYSTORE_*` si están configurados o generando un *keystore* temporal de release para instalación directa).
  - **`publish-release`:** descarga ambos artefactos y publica la Release en GitHub con `softprops/action-gh-release@v2`.

## 3. Resultados y verificación
- **`apps/client`:**
  - `npm.cmd run typecheck`: **0 errores**.
  - `npm.cmd test`: **6 archivos / 22 tests en verde** (`soloMatchFlow.test.ts` (3), `storage.test.ts` (4), `wsTransport.test.ts` (3), `gameUtils.test.ts` (4), `cardPresentation.test.ts` (4), `gameFeel.test.ts` (4)).
  - `npm.cmd run build`: **`vite build` exitoso (`exit 0`, 4.86s)** generando `dist/`.
- **CI YAML:**
  - Validación con `yaml.safe_load` sobre `.github/workflows/release-installers.yml`: **`YAML OK`**.
- **Nota:** No se modificó ningún archivo Rust en `crates/`.

## 4. Qué falta hacer
1. Ejecutar `git push origin Luciano` para que Render redespliegue el portal web con el modo Solo vs Bots habilitado en navegador.
2. En GitHub → **Actions** → **Release Installers** → **Run workflow** (tag `v0.1.0`) para generar y publicar los instaladores descargables `.exe`, `.msi` y `uno-mercy-android-arm64.apk` en `Releases`.
3. Opcional futuro: configurar secretos de firma Android permanentes (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASS`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASS`) en GitHub Secrets antes de actualizar versiones futuras en dispositivos Android.
4. Siguiente gran bloque de producto: añadir el segundo juego (**Dominó Clásico** o **Ludo**) al Game Hub sobre `DynBoardGame`.
