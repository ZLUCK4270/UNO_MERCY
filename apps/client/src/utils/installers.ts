export const GITHUB_REPO = "ZLUCK4270/UNO_MERCY";
export const RELEASES_PAGE_URL = `https://github.com/${GITHUB_REPO}/releases`;
export const LATEST_RELEASE_API_URL = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
export const DIRECT_DOWNLOAD_BASE_URL = `https://github.com/${GITHUB_REPO}/releases/latest/download`;

export const WINDOWS_EXE_FILE_NAME = "uno-mercy-windows-setup.exe";
export const WINDOWS_MSI_FILE_NAME = "uno-mercy-windows-setup.msi";
export const ANDROID_APK_FILE_NAME = "uno-mercy-android-arm64.apk";

export type ClientPlatform = "windows" | "android" | "ios" | "other";

export interface ReleaseAssetLink {
  url: string;
  fileName: string;
  sizeLabel: string | null;
}

export interface LatestReleaseInfo {
  status: "ready" | "fallback";
  tagName: string | null;
  windowsExe: ReleaseAssetLink;
  windowsMsi: ReleaseAssetLink;
  androidApk: ReleaseAssetLink;
}

export function getDefaultDirectInstallers(): LatestReleaseInfo {
  return {
    status: "fallback",
    tagName: null,
    windowsExe: {
      url: `${DIRECT_DOWNLOAD_BASE_URL}/${WINDOWS_EXE_FILE_NAME}`,
      fileName: WINDOWS_EXE_FILE_NAME,
      sizeLabel: null,
    },
    windowsMsi: {
      url: `${DIRECT_DOWNLOAD_BASE_URL}/${WINDOWS_MSI_FILE_NAME}`,
      fileName: WINDOWS_MSI_FILE_NAME,
      sizeLabel: null,
    },
    androidApk: {
      url: `${DIRECT_DOWNLOAD_BASE_URL}/${ANDROID_APK_FILE_NAME}`,
      fileName: ANDROID_APK_FILE_NAME,
      sizeLabel: null,
    },
  };
}

/**
 * Detects the visitor's target platform using User-Agent and touch capabilities
 * (including iPadOS desktop-mode Safari reporting Macintosh + multi-touch).
 */
export function detectClientPlatform(
  userAgent?: string,
  maxTouchPoints?: number
): ClientPlatform {
  const ua =
    userAgent ??
    (typeof navigator !== "undefined" ? navigator.userAgent : "");
  const touches =
    maxTouchPoints ??
    (typeof navigator !== "undefined" ? navigator.maxTouchPoints ?? 0 : 0);

  if (/android/i.test(ua)) return "android";
  if (/iphone|ipad|ipod/i.test(ua)) return "ios";
  if (/macintosh/i.test(ua) && touches > 1) return "ios";
  if (/windows/i.test(ua)) return "windows";
  return "other";
}

/**
 * Formats an asset byte size into a compact megabyte label (e.g. "12.4 MB").
 */
export function formatFileSizeMb(bytes: number): string | null {
  if (!Number.isFinite(bytes) || bytes <= 0) return null;
  const mb = bytes / (1024 * 1024);
  if (mb < 0.1) return "0.1 MB";
  return `${mb.toFixed(1)} MB`;
}

/**
 * Enriches canonical direct-download installer links with exact asset sizes
 * and tag name from a GitHub `/releases/latest` JSON payload when available.
 */
export function parseGitHubReleasePayload(payload: unknown): LatestReleaseInfo {
  const defaults = getDefaultDirectInstallers();
  if (!payload || typeof payload !== "object") {
    return defaults;
  }

  const record = payload as Record<string, unknown>;
  const tagName =
    typeof record.tag_name === "string" && record.tag_name.trim()
      ? record.tag_name.trim()
      : null;

  const rawAssets = Array.isArray(record.assets) ? record.assets : [];

  let windowsExe: ReleaseAssetLink | null = null;
  let windowsMsi: ReleaseAssetLink | null = null;
  let androidApk: ReleaseAssetLink | null = null;

  for (const item of rawAssets) {
    if (!item || typeof item !== "object") continue;
    const asset = item as Record<string, unknown>;
    const name = typeof asset.name === "string" ? asset.name.trim() : "";
    const url =
      typeof asset.browser_download_url === "string"
        ? asset.browser_download_url.trim()
        : "";
    if (!name || !url) continue;

    const sizeLabel =
      typeof asset.size === "number" ? formatFileSizeMb(asset.size) : null;
    const lower = name.toLowerCase();

    if (lower.endsWith(".exe") && !windowsExe) {
      windowsExe = { url, fileName: name, sizeLabel };
    } else if (lower.endsWith(".msi") && !windowsMsi) {
      windowsMsi = { url, fileName: name, sizeLabel };
    } else if (lower.endsWith(".apk") && !androidApk) {
      androidApk = { url, fileName: name, sizeLabel };
    }
  }

  const hasEnrichedAsset = Boolean(windowsExe || windowsMsi || androidApk);
  return {
    status: hasEnrichedAsset ? "ready" : "fallback",
    tagName,
    windowsExe: windowsExe ?? defaults.windowsExe,
    windowsMsi: windowsMsi ?? defaults.windowsMsi,
    androidApk: androidApk ?? defaults.androidApk,
  };
}

/**
 * Fetches latest GitHub Release metadata with a 6s timeout to enrich sizes
 * and tag version, always returning valid direct-download URLs on any error
 * (including HTTP 403 rate limits or HTTP 404).
 */
export async function fetchLatestReleaseInfo(
  fetchFn: typeof fetch = fetch
): Promise<LatestReleaseInfo> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);

  try {
    const resp = await fetchFn(LATEST_RELEASE_API_URL, {
      headers: { Accept: "application/vnd.github+json" },
      signal: controller.signal,
    });
    if (!resp.ok) {
      return getDefaultDirectInstallers();
    }
    const json: unknown = await resp.json();
    return parseGitHubReleasePayload(json);
  } catch {
    return getDefaultDirectInstallers();
  } finally {
    clearTimeout(timer);
  }
}
