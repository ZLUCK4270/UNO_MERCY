import { invoke } from "@tauri-apps/api/core";
import type {
  BotDifficulty,
  OfflineMatchUpdate,
  ServerMessage,
  UnoAction,
} from "../types/game";
import { isTauriRuntime, type GameTransport } from "./GameTransport";

export class TauriOfflineTransport implements GameTransport {
  readonly mode = "offline" as const;
  private listeners = new Set<(msg: ServerMessage) => void>();
  private botTimer: ReturnType<typeof setTimeout> | null = null;
  private disposed = false;

  subscribe(listener: (msg: ServerMessage) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(msg: ServerMessage): void {
    for (const listener of this.listeners) {
      listener(msg);
    }
  }

  async startMatch(
    playerName: string,
    botCount: number,
    difficulty: BotDifficulty
  ): Promise<void> {
    if (!isTauriRuntime()) {
      throw new Error(
        "El modo Offline local se ejecuta dentro de la aplicación de escritorio/móvil Tauri (npm.cmd run tauri dev). En navegador web usa el Modo Online."
      );
    }
    this.clearBotTimer();
    this.disposed = false;
    const update = await invoke<OfflineMatchUpdate>("start_offline_match", {
      playerName,
      botCount,
      difficulty,
    });
    this.handleUpdate(update, true);
  }

  async sendAction(action: UnoAction): Promise<void> {
    if (!isTauriRuntime()) {
      this.emit({
        type: "error",
        code: "not_tauri",
        message: "Modo Offline no disponible fuera del runtime Tauri.",
      });
      return;
    }
    try {
      const update = await invoke<OfflineMatchUpdate>("submit_offline_action", {
        action,
      });
      this.handleUpdate(update, false);
    } catch (err) {
      this.emit({
        type: "error",
        code: "offline_action_failed",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  private handleUpdate(update: OfflineMatchUpdate, isStart: boolean): void {
    if (this.disposed) return;

    if (isStart) {
      this.emit({
        type: "game_started",
        game_id: "uno-no-mercy",
        your_player_id: update.view.viewer,
      });
    }
    if (update.events.length > 0) {
      this.emit({ type: "game_events", events: update.events });
    }
    this.emit({
      type: "game_state",
      view: update.view,
      valid_actions: update.valid_actions,
    });

    if (update.winner_name !== null && update.view.phase.phase === "game_over") {
      this.emit({
        type: "game_finished",
        winner: update.view.phase.winner,
        winner_name: update.winner_name,
        reason: update.finish_reason ?? "Partida finalizada",
      });
      return;
    }

    if (update.next_bot_delay_ms !== null) {
      this.scheduleBotStep(update.next_bot_delay_ms);
    }
  }

  private scheduleBotStep(delayMs: number): void {
    this.clearBotTimer();
    this.botTimer = setTimeout(async () => {
      if (this.disposed) return;
      try {
        const update = await invoke<OfflineMatchUpdate>("step_offline_bot");
        this.handleUpdate(update, false);
      } catch (err) {
        this.emit({
          type: "error",
          code: "offline_bot_failed",
          message: err instanceof Error ? err.message : String(err),
        });
      }
    }, Math.max(80, delayMs));
  }

  private clearBotTimer(): void {
    if (this.botTimer !== null) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
  }

  disconnect(): void {
    this.disposed = true;
    this.clearBotTimer();
    this.listeners.clear();
  }
}
