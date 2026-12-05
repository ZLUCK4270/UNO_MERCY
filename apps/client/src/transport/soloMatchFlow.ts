import type { BotDifficulty, ClientMessage } from "../types/game";

export type SoloRuntimeMode = "tauri-offline" | "web-private-bots";

export const MIN_SOLO_BOTS = 1;
export const MAX_SOLO_BOTS = 5;

/**
 * Selects the solo-vs-bots execution transport based on whether the app runs
 * inside the Tauri native runtime or a standard Web / PWA browser.
 */
export function getSoloRuntimeMode(inTauri: boolean): SoloRuntimeMode {
  return inTauri ? "tauri-offline" : "web-private-bots";
}

/**
 * Builds the initial private room creation request for a Web Solo-vs-Bots match.
 */
export function buildWebSoloCreateRoomMessage(
  playerName: string,
  botCount: number
): ClientMessage {
  const safeName = playerName.trim() || "Jugador";
  const normalizedBots = Number.isFinite(botCount)
    ? Math.trunc(botCount)
    : MIN_SOLO_BOTS;
  const clampedBots = Math.min(
    MAX_SOLO_BOTS,
    Math.max(MIN_SOLO_BOTS, normalizedBots)
  );

  return {
    type: "create_room",
    player_name: safeName,
    game_id: "uno-no-mercy",
    is_public: false,
    max_players: clampedBots + 1,
  };
}

/**
 * Builds the follow-up commands sent immediately after `room_created` so the
 * private room fills with bots at the selected difficulty and starts at once.
 */
export function buildWebSoloStartSequence(
  difficulty: BotDifficulty
): ClientMessage[] {
  return [
    { type: "fill_with_bots", difficulty },
    { type: "start_game" },
  ];
}
