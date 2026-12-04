import type {
  ClientMessage,
  GameMeta,
  MatchRecord,
  PlayerStat,
  RoomSummary,
  ServerMessage,
  UnoAction,
} from "../types/game";
import type { GameTransport } from "./GameTransport";

export function toWsUrl(httpBaseUrl: string): string {
  const trimmed = httpBaseUrl.trim().replace(/\/+$/, "");
  if (trimmed.startsWith("https://")) {
    return `${trimmed.replace(/^https:\/\//, "wss://")}/ws`;
  }
  if (trimmed.startsWith("http://")) {
    return `${trimmed.replace(/^http:\/\//, "ws://")}/ws`;
  }
  if (trimmed.startsWith("ws://") || trimmed.startsWith("wss://")) {
    return trimmed.endsWith("/ws") ? trimmed : `${trimmed}/ws`;
  }
  return `ws://${trimmed}/ws`;
}

export function normalizeHttpUrl(input: string): string {
  const trimmed = input.trim().replace(/\/+$/, "");
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }
  if (trimmed.startsWith("ws://")) {
    return trimmed.replace(/^ws:\/\//, "http://").replace(/\/ws$/, "");
  }
  if (trimmed.startsWith("wss://")) {
    return trimmed.replace(/^wss:\/\//, "https://").replace(/\/ws$/, "");
  }
  return `http://${trimmed}`;
}

export class WebSocketTransport implements GameTransport {
  readonly mode = "online" as const;
  private socket: WebSocket | null = null;
  private listeners = new Set<(msg: ServerMessage) => void>();
  private statusListeners = new Set<(connected: boolean) => void>();
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private isConnected = false;

  subscribe(listener: (msg: ServerMessage) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  subscribeConnection(listener: (connected: boolean) => void): () => void {
    this.statusListeners.add(listener);
    listener(this.isConnected);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  private setConnected(val: boolean): void {
    this.isConnected = val;
    for (const listener of this.statusListeners) {
      listener(val);
    }
  }

  private emit(msg: ServerMessage): void {
    for (const listener of this.listeners) {
      listener(msg);
    }
  }

  connect(serverUrl: string): Promise<void> {
    this.closeSocketOnly();
    const wsUrl = toWsUrl(serverUrl);

    return new Promise((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      this.socket = ws;

      let settled = false;
      ws.onopen = () => {
        this.setConnected(true);
        this.stopPingLoop();
        this.pingTimer = setInterval(() => {
          if (this.socket && this.socket.readyState === WebSocket.OPEN) {
            this.socket.send(JSON.stringify({ type: "ping" }));
          }
        }, 25_000);
        if (!settled) {
          settled = true;
          resolve();
        }
      };

      ws.onmessage = (event) => {
        try {
          const parsed = JSON.parse(String(event.data)) as ServerMessage;
          this.emit(parsed);
        } catch {
          this.emit({
            type: "error",
            code: "parse_error",
            message: "No se pudo interpretar la respuesta del servidor.",
          });
        }
      };

      ws.onerror = () => {
        if (!settled) {
          settled = true;
          reject(new Error(`No se pudo conectar a ${wsUrl}`));
        }
      };

      ws.onclose = () => {
        this.stopPingLoop();
        this.setConnected(false);
        if (this.socket === ws) {
          this.socket = null;
        }
      };
    });
  }

  sendMessage(msg: ClientMessage): void {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      this.emit({
        type: "error",
        code: "not_connected",
        message: "Sin conexión WebSocket activa con el servidor.",
      });
      return;
    }
    this.socket.send(JSON.stringify(msg));
  }

  async sendAction(action: UnoAction): Promise<void> {
    this.sendMessage({ type: "game_action", action });
  }

  reconnectRoom(code: string, reconnectToken: string): void {
    this.sendMessage({
      type: "reconnect_room",
      code,
      reconnect_token: reconnectToken,
    });
  }

  rematch(): void {
    this.sendMessage({ type: "rematch" });
  }

  private stopPingLoop(): void {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private closeSocketOnly(): void {
    this.stopPingLoop();
    if (this.socket) {
      this.socket.onopen = null;
      this.socket.onmessage = null;
      this.socket.onerror = null;
      this.socket.onclose = null;
      this.socket.close();
      this.socket = null;
    }
    this.setConnected(false);
  }

  disconnect(): void {
    this.closeSocketOnly();
    this.listeners.clear();
    this.statusListeners.clear();
  }
}

export async function fetchHealth(baseUrl: string): Promise<boolean> {
  try {
    const res = await fetch(`${normalizeHttpUrl(baseUrl)}/health`);
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchGames(baseUrl: string): Promise<GameMeta[]> {
  const res = await fetch(`${normalizeHttpUrl(baseUrl)}/api/games`);
  if (!res.ok) throw new Error("Error al consultar /api/games");
  return (await res.json()) as GameMeta[];
}

export async function fetchPublicRooms(baseUrl: string): Promise<RoomSummary[]> {
  const res = await fetch(`${normalizeHttpUrl(baseUrl)}/api/rooms`);
  if (!res.ok) throw new Error("Error al consultar /api/rooms");
  const data = (await res.json()) as { rooms: RoomSummary[] };
  return data.rooms;
}

export async function fetchStats(baseUrl: string): Promise<PlayerStat[]> {
  const res = await fetch(`${normalizeHttpUrl(baseUrl)}/api/stats`);
  if (!res.ok) throw new Error("Error al consultar /api/stats");
  const data = (await res.json()) as { players: PlayerStat[] };
  return data.players;
}

export async function fetchRecentMatches(baseUrl: string): Promise<MatchRecord[]> {
  const res = await fetch(`${normalizeHttpUrl(baseUrl)}/api/matches/recent`);
  if (!res.ok) throw new Error("Error al consultar /api/matches/recent");
  const data = (await res.json()) as { matches: MatchRecord[] };
  return data.matches;
}
