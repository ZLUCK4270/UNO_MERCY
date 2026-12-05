import { describe, expect, it } from "vitest";
import { shouldStartOnDownloadPortal } from "../utils/appContext";

describe("appContext helpers", () => {
  it("routes normal web browsers to the landing download portal and installed apps directly to the hub", () => {
    expect(shouldStartOnDownloadPortal(false, false)).toBe(true);
    expect(shouldStartOnDownloadPortal(true, false)).toBe(false);
    expect(shouldStartOnDownloadPortal(false, true)).toBe(false);
    expect(shouldStartOnDownloadPortal(true, true)).toBe(false);
  });
});
