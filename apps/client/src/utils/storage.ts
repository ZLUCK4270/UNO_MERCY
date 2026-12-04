export interface SavedReconnectSession {
  roomCode: string;
  playerId: number;
  reconnectToken: string;
  serverUrl: string;
}

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const PLAYER_NAME_KEY = "uno_mercy_player_name";
const SERVER_URL_KEY = "uno_mercy_server_url";
const RECONNECT_SESSION_KEY = "uno_mercy_reconnect_session";

const DEFAULT_PLAYER_NAME = "Jugador";
const LOCAL_DEV_SERVER_URL = "http://localhost:3000";
const RENDER_PROD_URL = "https://uno-mercy-server-osub.onrender.com";

export function resolveDefaultServerUrl(): string {
  if (typeof window === "undefined" || !window.location) {
    return LOCAL_DEV_SERVER_URL;
  }
  const { protocol, hostname, origin } = window.location;
  if (
    "__TAURI_INTERNALS__" in window &&
    (hostname === "tauri.localhost" || protocol === "tauri:")
  ) {
    return RENDER_PROD_URL;
  }
  if (
    (protocol === "https:" || protocol === "http:") &&
    hostname !== "localhost" &&
    hostname !== "127.0.0.1"
  ) {
    return origin;
  }
  return LOCAL_DEV_SERVER_URL;
}

function resolveStorage(storage?: StorageLike): StorageLike | undefined {
  if (storage) return storage;
  if (typeof window !== "undefined" && window.localStorage) {
    return window.localStorage;
  }
  return undefined;
}

export function loadPlayerName(storage?: StorageLike): string {
  try {
    const store = resolveStorage(storage);
    const value = store?.getItem(PLAYER_NAME_KEY);
    return value && value.trim().length > 0 ? value : DEFAULT_PLAYER_NAME;
  } catch {
    return DEFAULT_PLAYER_NAME;
  }
}

export function savePlayerName(name: string, storage?: StorageLike): void {
  try {
    const store = resolveStorage(storage);
    store?.setItem(PLAYER_NAME_KEY, name);
  } catch {
    // Ignore storage quota / restricted context errors
  }
}

export function loadServerUrl(storage?: StorageLike): string {
  try {
    const store = resolveStorage(storage);
    const value = store?.getItem(SERVER_URL_KEY);
    return value && value.trim().length > 0 ? value : resolveDefaultServerUrl();
  } catch {
    return resolveDefaultServerUrl();
  }
}

export function saveServerUrl(url: string, storage?: StorageLike): void {
  try {
    const store = resolveStorage(storage);
    store?.setItem(SERVER_URL_KEY, url);
  } catch {
    // Ignore storage quota / restricted context errors
  }
}

export function loadReconnectSession(
  storage?: StorageLike
): SavedReconnectSession | null {
  try {
    const store = resolveStorage(storage);
    const raw = store?.getItem(RECONNECT_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedReconnectSession>;
    if (
      typeof parsed.roomCode === "string" &&
      parsed.roomCode.trim().length > 0 &&
      typeof parsed.playerId === "number" &&
      typeof parsed.reconnectToken === "string" &&
      parsed.reconnectToken.trim().length > 0 &&
      typeof parsed.serverUrl === "string" &&
      parsed.serverUrl.trim().length > 0
    ) {
      return {
        roomCode: parsed.roomCode,
        playerId: parsed.playerId,
        reconnectToken: parsed.reconnectToken,
        serverUrl: parsed.serverUrl,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveReconnectSession(
  session: SavedReconnectSession,
  storage?: StorageLike
): void {
  try {
    const store = resolveStorage(storage);
    store?.setItem(RECONNECT_SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota / restricted context errors
  }
}

export function clearReconnectSession(storage?: StorageLike): void {
  try {
    const store = resolveStorage(storage);
    store?.removeItem(RECONNECT_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}
