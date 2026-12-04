import { describe, expect, it } from "vitest";
import {
  buildWebSoloCreateRoomMessage,
  buildWebSoloStartSequence,
  getSoloRuntimeMode,
} from "../transport/soloMatchFlow";

describe("soloMatchFlow", () => {
  it("selects tauri-offline in native runtime and web-private-bots in browser", () => {
    expect(getSoloRuntimeMode(true)).toBe("tauri-offline");
    expect(getSoloRuntimeMode(false)).toBe("web-private-bots");
  });

  it("builds a private create_room payload with clamped bot count and trimmed name", () => {
    expect(buildWebSoloCreateRoomMessage("  Luciano  ", 3)).toEqual({
      type: "create_room",
      player_name: "Luciano",
      game_id: "uno-no-mercy",
      is_public: false,
      max_players: 4,
    });

    expect(buildWebSoloCreateRoomMessage("   ", 0)).toEqual({
      type: "create_room",
      player_name: "Jugador",
      game_id: "uno-no-mercy",
      is_public: false,
      max_players: 2,
    });

    expect(buildWebSoloCreateRoomMessage("Ana", 9)).toEqual({
      type: "create_room",
      player_name: "Ana",
      game_id: "uno-no-mercy",
      is_public: false,
      max_players: 6,
    });
  });

  it("builds the fill_with_bots and start_game sequence in order", () => {
    expect(buildWebSoloStartSequence("ruthless")).toEqual([
      { type: "fill_with_bots", difficulty: "ruthless" },
      { type: "start_game" },
    ]);
  });
});
