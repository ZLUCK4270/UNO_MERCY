/**
 * Returns true when running inside an installed standalone PWA window
 * (Chromium desktop/mobile standalone or iOS Safari home-screen web app).
 */
export function isStandalonePwa(): boolean {
  if (typeof window === "undefined") return false;
  const displayStandalone =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(display-mode: standalone)").matches;
  const iosStandalone =
    typeof navigator !== "undefined" &&
    "standalone" in navigator &&
    Boolean((navigator as { standalone?: boolean }).standalone);
  return displayStandalone || iosStandalone;
}

/**
 * Only standard web browsers (Opera, Brave, Chrome, Edge, Safari) land on
 * the public download & presentation portal; installed native Tauri apps
 * and installed PWAs open directly into the Game Hub.
 */
export function shouldStartOnDownloadPortal(
  inTauri: boolean,
  standalonePwa: boolean
): boolean {
  return !inTauri && !standalonePwa;
}
