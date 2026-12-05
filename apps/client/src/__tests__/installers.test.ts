import { describe, expect, it } from "vitest";
import {
  ANDROID_APK_FILE_NAME,
  DIRECT_DOWNLOAD_BASE_URL,
  WINDOWS_EXE_FILE_NAME,
  WINDOWS_MSI_FILE_NAME,
  detectClientPlatform,
  fetchLatestReleaseInfo,
  formatFileSizeMb,
  getDefaultDirectInstallers,
  parseGitHubReleasePayload,
} from "../utils/installers";

describe("installers helpers", () => {
  it("detects client platform across Windows, Android, iOS, iPadOS and other", () => {
    expect(
      detectClientPlatform(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        0
      )
    ).toBe("windows");

    expect(
      detectClientPlatform(
        "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36",
        5
      )
    ).toBe("android");

    expect(
      detectClientPlatform(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X)",
        5
      )
    ).toBe("ios");

    expect(
      detectClientPlatform(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15",
        5
      )
    ).toBe("ios");

    expect(
      detectClientPlatform("Mozilla/5.0 (X11; Linux x86_64) Gecko/20100101", 0)
    ).toBe("other");
  });

  it("provides canonical direct-download URLs by default", () => {
    const defaults = getDefaultDirectInstallers();
    expect(defaults.status).toBe("fallback");
    expect(defaults.windowsExe.url).toBe(
      `${DIRECT_DOWNLOAD_BASE_URL}/${WINDOWS_EXE_FILE_NAME}`
    );
    expect(defaults.windowsMsi.url).toBe(
      `${DIRECT_DOWNLOAD_BASE_URL}/${WINDOWS_MSI_FILE_NAME}`
    );
    expect(defaults.androidApk.url).toBe(
      `${DIRECT_DOWNLOAD_BASE_URL}/${ANDROID_APK_FILE_NAME}`
    );
  });

  it("formats file size and enriches direct links when release assets exist", () => {
    expect(formatFileSizeMb(13_002_342)).toBe("12.4 MB");
    expect(formatFileSizeMb(0)).toBeNull();

    const ready = parseGitHubReleasePayload({
      tag_name: "v0.1.1",
      assets: [
        {
          name: "uno-mercy-windows-setup.exe",
          browser_download_url:
            "https://github.com/ZLUCK4270/UNO_MERCY/releases/download/v0.1.1/uno-mercy-windows-setup.exe",
          size: 10_485_760,
        },
        {
          name: "uno-mercy-windows-setup.msi",
          browser_download_url:
            "https://github.com/ZLUCK4270/UNO_MERCY/releases/download/v0.1.1/uno-mercy-windows-setup.msi",
          size: 11_534_336,
        },
        {
          name: "uno-mercy-android-arm64.apk",
          browser_download_url:
            "https://github.com/ZLUCK4270/UNO_MERCY/releases/download/v0.1.1/uno-mercy-android-arm64.apk",
          size: 16_777_216,
        },
      ],
    });

    expect(ready.status).toBe("ready");
    expect(ready.tagName).toBe("v0.1.1");
    expect(ready.windowsExe).toEqual({
      url: "https://github.com/ZLUCK4270/UNO_MERCY/releases/download/v0.1.1/uno-mercy-windows-setup.exe",
      fileName: "uno-mercy-windows-setup.exe",
      sizeLabel: "10.0 MB",
    });
    expect(ready.windowsMsi.fileName).toBe("uno-mercy-windows-setup.msi");
    expect(ready.androidApk.sizeLabel).toBe("16.0 MB");

    const missingAssets = parseGitHubReleasePayload({
      tag_name: "v0.1.1",
      assets: [{ name: "README.txt", browser_download_url: "https://x/y" }],
    });
    expect(missingAssets.status).toBe("fallback");
    expect(missingAssets.windowsExe.url).toBe(
      `${DIRECT_DOWNLOAD_BASE_URL}/${WINDOWS_EXE_FILE_NAME}`
    );
    expect(missingAssets.androidApk.url).toBe(
      `${DIRECT_DOWNLOAD_BASE_URL}/${ANDROID_APK_FILE_NAME}`
    );
  });

  it("keeps direct download URLs across 200, 403 rate limit, 404 and network errors", async () => {
    const okFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          tag_name: "v0.2.0",
          assets: [
            {
              name: "uno-mercy-android-arm64.apk",
              browser_download_url: "https://example.com/uno.apk",
              size: 5_242_880,
            },
          ],
        }),
        { status: 200 }
      );

    const okRes = await fetchLatestReleaseInfo(okFetch);
    expect(okRes.status).toBe("ready");
    expect(okRes.tagName).toBe("v0.2.0");
    expect(okRes.androidApk.url).toBe("https://example.com/uno.apk");

    const rateLimitedFetch: typeof fetch = async () =>
      new Response("API rate limit exceeded", { status: 403 });
    const rlRes = await fetchLatestReleaseInfo(rateLimitedFetch);
    expect(rlRes.status).toBe("fallback");
    expect(rlRes.windowsExe.url).toBe(
      `${DIRECT_DOWNLOAD_BASE_URL}/${WINDOWS_EXE_FILE_NAME}`
    );

    const notFoundFetch: typeof fetch = async () =>
      new Response("Not Found", { status: 404 });
    const emptyRes = await fetchLatestReleaseInfo(notFoundFetch);
    expect(emptyRes.status).toBe("fallback");
    expect(emptyRes.androidApk.url).toBe(
      `${DIRECT_DOWNLOAD_BASE_URL}/${ANDROID_APK_FILE_NAME}`
    );

    const failingFetch: typeof fetch = async () => {
      throw new Error("network down");
    };
    const errRes = await fetchLatestReleaseInfo(failingFetch);
    expect(errRes.status).toBe("fallback");
    expect(errRes.windowsMsi.url).toBe(
      `${DIRECT_DOWNLOAD_BASE_URL}/${WINDOWS_MSI_FILE_NAME}`
    );
  });
});
