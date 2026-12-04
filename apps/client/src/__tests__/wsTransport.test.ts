import { describe, expect, it } from "vitest";
import { normalizeHttpUrl, toWsUrl } from "../transport/WebSocketTransport";

describe("WebSocketTransport URL normalization", () => {
  it("maps HTTPS cloud deployments to secure wss:// WebSocket endpoints", () => {
    expect(toWsUrl("https://uno-mercy.onrender.com")).toBe(
      "wss://uno-mercy.onrender.com/ws"
    );
    expect(toWsUrl("https://uno-mercy-server.fly.dev/")).toBe(
      "wss://uno-mercy-server.fly.dev/ws"
    );
  });

  it("maps LAN HTTP and bare host inputs cleanly to ws:// endpoints", () => {
    expect(toWsUrl("http://192.168.1.45:3000/")).toBe(
      "ws://192.168.1.45:3000/ws"
    );
    expect(toWsUrl("192.168.1.45:3000")).toBe("ws://192.168.1.45:3000/ws");
    expect(toWsUrl("wss://uno-mercy.fly.dev")).toBe(
      "wss://uno-mercy.fly.dev/ws"
    );
    expect(toWsUrl("wss://uno-mercy.fly.dev/ws")).toBe(
      "wss://uno-mercy.fly.dev/ws"
    );
  });

  it("normalizes ws/wss/bare addresses to HTTP base URLs for REST calls", () => {
    expect(normalizeHttpUrl("wss://uno-mercy.onrender.com/ws")).toBe(
      "https://uno-mercy.onrender.com"
    );
    expect(normalizeHttpUrl("ws://192.168.1.45:3000/ws")).toBe(
      "http://192.168.1.45:3000"
    );
    expect(normalizeHttpUrl("192.168.1.45:3000/")).toBe(
      "http://192.168.1.45:3000"
    );
  });
});
