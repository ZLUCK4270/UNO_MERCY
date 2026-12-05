import { afterEach, describe, expect, it, vi } from "vitest";
import {
  classifyGameEvents,
  computeDrawStaggerDelay,
} from "../utils/gameFeel";
import {
  isSfxMuted,
  playSfx,
  registerSfxHandler,
  setSfxMuted,
  type SfxEvent,
} from "../utils/sfx";

afterEach(() => {
  registerSfxHandler(null);
  setSfxMuted(false);
});

describe("Game Feel event classifier and stagger timing", () => {
  it("flags WildDrawTen and WildDrawSix as heavy impacts with screen shake", () => {
    const ten = classifyGameEvents(
      [
        {
          event: "card_played",
          player: 0,
          card: { color: null, kind: { kind: "wild_draw_ten" } },
          new_active_color: "red",
        },
      ],
      0
    );
    expect(ten.impact).toBe("heavy_draw_10");
    expect(ten.label).toBe("+10");
    expect(ten.accent).toBe("obsidian");
    expect(ten.shakeIntensity).toBe(2);
    expect(ten.playedByViewer).toBe(true);
    expect(ten.sfx).toEqual(["card_play", "stack_hit"]);

    const six = classifyGameEvents(
      [
        {
          event: "card_played",
          player: 2,
          card: { color: null, kind: { kind: "wild_draw_six" } },
          new_active_color: "blue",
        },
      ],
      0
    );
    expect(six.impact).toBe("heavy_draw_6");
    expect(six.label).toBe("+6");
    expect(six.shakeIntensity).toBe(1);
    expect(six.playedByViewer).toBe(false);
  });

  it("prioritizes Mercy KO over draw impacts and tracks viewer drawn counts", () => {
    const res = classifyGameEvents(
      [
        { event: "penalty_accepted", player: 0, drawn: 10 },
        { event: "player_eliminated", player: 0, hand_size: 26 },
        { event: "cards_drawn", player: 1, count: 4 },
        { event: "uno_called", player: 1 },
        { event: "game_won", winner: 1, reason: "last_player_standing" },
      ],
      0
    );

    expect(res.impact).toBe("mercy_ko");
    expect(res.label).toBe("MERCY KO");
    expect(res.accent).toBe("red");
    expect(res.shakeIntensity).toBe(2);
    expect(res.drawnCountForViewer).toBe(10);
    expect(res.sfx).toEqual([
      "stack_hit",
      "mercy_ko",
      "card_draw",
      "uno_call",
      "victory",
    ]);
  });

  it("detects uno_caught impact and respects bounded draw stagger delays", () => {
    const caught = classifyGameEvents(
      [{ event: "uno_caught", catcher: 1, target: 0, drawn: 2 }],
      0
    );
    expect(caught.impact).toBe("uno_catch");
    expect(caught.label).toBe("¡ATRAPADO +2!");
    expect(caught.accent).toBe("yellow");
    expect(caught.shakeIntensity).toBe(1);
    expect(caught.drawnCountForViewer).toBe(2);
    expect(caught.sfx).toEqual(["uno_catch"]);

    expect(computeDrawStaggerDelay(0, 1)).toBe(0);
    expect(computeDrawStaggerDelay(0, 5)).toBe(0);
    expect(computeDrawStaggerDelay(1, 5)).toBeGreaterThan(0);
    expect(computeDrawStaggerDelay(4, 5)).toBeLessThan(0.36);
    expect(computeDrawStaggerDelay(11, 12)).toBeLessThanOrEqual(0.36);
  });

  it("dispatches registered SFX hooks and honors mute state", () => {
    const spy = vi.fn<(ev: SfxEvent) => void>();
    registerSfxHandler(spy);

    playSfx("card_play");
    playSfx("mercy_ko");
    expect(spy).toHaveBeenCalledTimes(2);
    expect(spy).toHaveBeenNthCalledWith(1, "card_play");
    expect(spy).toHaveBeenNthCalledWith(2, "mercy_ko");

    setSfxMuted(true);
    expect(isSfxMuted()).toBe(true);
    playSfx("stack_hit");
    expect(spy).toHaveBeenCalledTimes(2);
  });
});
