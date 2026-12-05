import type { ServerMessage, UnoAction } from "../types/game";

export interface GameTransport {
  readonly mode: "offline" | "online";
  subscribe(listener: (msg: ServerMessage) => void): () => void;
  sendAction(action: UnoAction): Promise<void>;
  disconnect(): void;
}

export function isTauriRuntime(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  return "__TAURI_INTERNALS__" in window;
}
