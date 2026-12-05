import { describe, expect, it } from "vitest";
import {
  cardCanPlayOn,
  cardDisplayName,
  cardRequiresChosenColor,
  formatEventEs,
  isPlayableCardIndex,
  type Card,
  type UnoAction,
} from "../types/game";

describe("UNO No Mercy frontend type helpers", () => {
  it("validates normal color and symbol matching", () => {
    const top: Card = { color: "red", kind: { kind: "number", value: 5 } };
    expect(
      cardCanPlayOn({ color: "red", kind: { kind: "skip" } }, top, "red", 0, 0)
    ).toBe(true);
    expect(
      cardCanPlayOn(
        { color: "blue", kind: { kind: "number", value: 5 } },
        top,
        "red",
        0,
        0
      )
    ).toBe(true);
    expect(
      cardCanPlayOn(
        { color: "green", kind: { kind: "number", value: 2 } },
        top,
        "red",
        0,
        0
      )
    ).toBe(false);
  });

  it("enforces strict stacking and rejects WildColorRoulette on stack", () => {
    const top: Card = { color: "blue", kind: { kind: "draw_four" } };
    expect(
      cardCanPlayOn({ color: "red", kind: { kind: "draw_two" } }, top, "blue", 4, 4)
    ).toBe(false);
    expect(
      cardCanPlayOn({ color: "yellow", kind: { kind: "draw_four" } }, top, "blue", 4, 4)
    ).toBe(true);
    expect(
      cardCanPlayOn({ color: null, kind: { kind: "wild_draw_six" } }, top, "blue", 4, 4)
    ).toBe(true);
    expect(
      cardCanPlayOn(
        { color: null, kind: { kind: "wild_color_roulette" } },
        top,
        "blue",
        4,
        4
      )
    ).toBe(false);
  });

  it("detects cards that require chosen_color", () => {
    expect(
      cardRequiresChosenColor({ color: null, kind: { kind: "wild_draw_ten" } })
    ).toBe(true);
    expect(
      cardRequiresChosenColor({
        color: null,
        kind: { kind: "wild_reverse_draw_four" },
      })
    ).toBe(true);
    expect(
      cardRequiresChosenColor({
        color: null,
        kind: { kind: "wild_color_roulette" },
      })
    ).toBe(false);
    expect(
      cardRequiresChosenColor({ color: "red", kind: { kind: "draw_four" } })
    ).toBe(false);
  });

  it("checks playable indices and Spanish formatting", () => {
    const actions: UnoAction[] = [
      { type: "play_card", card_index: 2, chosen_color: null },
      { type: "draw_card" },
    ];
    expect(isPlayableCardIndex(actions, 2)).toBe(true);
    expect(isPlayableCardIndex(actions, 0)).toBe(false);

    expect(
      cardDisplayName({ color: null, kind: { kind: "wild_draw_ten" } })
    ).toBe("Comodín +10");

    const text = formatEventEs(
      { event: "player_eliminated", player: 1, hand_size: 25 },
      [
        {
          id: 0,
          name: "Ana",
          kind: { type: "human" },
          card_count: 3,
          eliminated: false,
        },
        {
          id: 1,
          name: "Bot-1",
          kind: { type: "bot", difficulty: "hard" },
          card_count: 25,
          eliminated: true,
        },
      ]
    );
    expect(text).toContain("Bot-1");
    expect(text).toContain("25");

    const unoCalledText = formatEventEs(
      { event: "uno_called", player: 0 },
      [
        {
          id: 0,
          name: "Ana",
          kind: { type: "human" },
          card_count: 1,
          eliminated: false,
          called_uno: true,
        },
        {
          id: 1,
          name: "Bot-X",
          kind: { type: "bot", difficulty: "ruthless" },
          card_count: 5,
          eliminated: false,
        },
      ]
    );
    expect(unoCalledText).toContain("Ana");
    expect(unoCalledText).toContain("UNO");

    const unoCaughtText = formatEventEs(
      { event: "uno_caught", catcher: 1, target: 0, drawn: 2 },
      [
        {
          id: 0,
          name: "Ana",
          kind: { type: "human" },
          card_count: 3,
          eliminated: false,
        },
        {
          id: 1,
          name: "Bot-X",
          kind: { type: "bot", difficulty: "ruthless" },
          card_count: 5,
          eliminated: false,
        },
      ]
    );
    expect(unoCaughtText).toContain("Bot-X");
    expect(unoCaughtText).toContain("+2");
  });
});
