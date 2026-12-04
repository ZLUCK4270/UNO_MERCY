export const GITHUB_REPO = "ZLUCK4270/UNO_MERCY";
export const RELEASES_PAGE_URL = `https://github.com/${GITHUB_REPO}/releases`;
export const LATEST_RELEASE_API_URL = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
export const IOS_PROFILE_URL = "/uno-mercy-ios.mobileconfig";

export type ClientPlatform = "windows" | "android" | "ios" | "other";

export interface ReleaseAssetLink {
  url: string;
  fileName: string;
  sizeLabel: string | null;
}

export interface LatestReleaseInfo {
  status: "ready" | "empty" | "error";
  tagName: string | null;
  releasePageUrl: string;
  windowsExe: ReleaseAssetLink | null;
  windowsMsi: ReleaseAssetLink | null;
  androidApk: ReleaseAssetLink | null;
  iosProfileUrl: string;
}

function emptyReleaseInfo(
  status: "empty" | "error",
  tagName: string | null = null,
  releasePageUrl: string = RELEASES_PAGE_URL
): LatestReleaseInfo {
  return {
    status,
    tagName,
    releasePageUrl,
    windowsExe: null,
    windowsMsi: null,
    androidApk: null,
    iosProfileUrl: IOS_PROFILE_URL,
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
 * Parses a GitHub `/releases/latest` JSON payload into normalized direct-download links.
 */
export function parseGitHubReleasePayload(payload: unknown): LatestReleaseInfo {
  if (!payload || typeof payload !== "object") {
    return emptyReleaseInfo("error");
  }

  const record = payload as Record<string, unknown>;
  const tagName =
    typeof record.tag_name === "string" && record.tag_name.trim()
      ? record.tag_name.trim()
      : null;
  const releasePageUrl =
    typeof record.html_url === "string" && record.html_url.trim()
      ? record.html_url.trim()
      : RELEASES_PAGE_URL;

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

  const hasInstallers = Boolean(windowsExe || windowsMsi || androidApk);
  return {
    status: hasInstallers ? "ready" : "empty",
    tagName,
    releasePageUrl,
    windowsExe,
    windowsMsi,
    androidApk,
    iosProfileUrl: IOS_PROFILE_URL,
  };
}

/**
 * Fetches latest GitHub Release metadata with a 6s timeout and safe fallback
 * when no release has been published yet (HTTP 404) or offline.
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
    if (resp.status === 404) {
      return emptyReleaseInfo("empty");
    }
    if (!resp.ok) {
      return emptyReleaseInfo("error");
    }
    const json: unknown = await resp.json();
    return parseGitHubReleasePayload(json);
  } catch {
    return emptyReleaseInfo("error");
  } finally {
    clearTimeout(timer);
  }
}
