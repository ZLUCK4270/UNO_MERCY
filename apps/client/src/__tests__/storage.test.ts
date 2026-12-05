import { describe, expect, it } from "vitest";
import {
  clearReconnectSession,
  loadPlayerName,
  loadReconnectSession,
  loadServerUrl,
  savePlayerName,
  saveReconnectSession,
  saveServerUrl,
} from "../utils/storage";

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

describe("storage helpers", () => {
  it("returns sensible defaults when storage is empty or throws", () => {
    const empty = createMemoryStorage();
    expect(loadPlayerName(empty)).toBe("Jugador");
    expect(loadServerUrl(empty)).toBe("http://localhost:3000");
    expect(loadReconnectSession(empty)).toBeNull();

    const broken = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
      removeItem: () => {
        throw new Error("denied");
      },
    };
    expect(loadPlayerName(broken)).toBe("Jugador");
    expect(loadServerUrl(broken)).toBe("http://localhost:3000");
    expect(loadReconnectSession(broken)).toBeNull();
    expect(() => savePlayerName("Ana", broken)).not.toThrow();
    expect(() => clearReconnectSession(broken)).not.toThrow();
  });

  it("persists playerName and serverUrl cleanly", () => {
    const store = createMemoryStorage();
    savePlayerName("Luciano", store);
    saveServerUrl("http://10.0.2.2:3000", store);

    expect(loadPlayerName(store)).toBe("Luciano");
    expect(loadServerUrl(store)).toBe("http://10.0.2.2:3000");
  });

  it("persists, validates, and clears reconnect session", () => {
    const store = createMemoryStorage();
    saveReconnectSession(
      {
        roomCode: "K7M9PQ",
        playerId: 1,
        reconnectToken: "tok-123",
        serverUrl: "http://localhost:3000",
      },
      store
    );

    expect(loadReconnectSession(store)).toEqual({
      roomCode: "K7M9PQ",
      playerId: 1,
      reconnectToken: "tok-123",
      serverUrl: "http://localhost:3000",
    });

    clearReconnectSession(store);
    expect(loadReconnectSession(store)).toBeNull();
  });

  it("ignores corrupted or incomplete reconnect session JSON", () => {
    const store = createMemoryStorage();
    store.setItem("uno_mercy_reconnect_session", "{bad-json");
    expect(loadReconnectSession(store)).toBeNull();

    store.setItem(
      "uno_mercy_reconnect_session",
      JSON.stringify({ roomCode: "ABC", playerId: "not-a-number" })
    );
    expect(loadReconnectSession(store)).toBeNull();
  });
});
