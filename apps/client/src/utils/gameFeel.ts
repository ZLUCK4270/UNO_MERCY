import type { Card, UnoEvent } from "../types/game";
import type { SfxEvent } from "./sfx";

export type ImpactKind =
  | "heavy_draw_6"
  | "heavy_draw_10"
  | "mercy_ko"
  | "stack_hit"
  | "uno_catch";

export interface GameFeelResult {
  impact: ImpactKind | null;
  label: string | null;
  accent: "red" | "yellow" | "obsidian";
  shakeIntensity: 0 | 1 | 2;
  sfx: SfxEvent[];
  drawnCountForViewer: number;
  playedByViewer: boolean;
  playedCard: Card | null;
}

function pushUniqueSfx(list: SfxEvent[], cue: SfxEvent): void {
  if (!list.includes(cue)) {
    list.push(cue);
  }
}

/**
 * Classifies a server/offline event batch into deterministic visual impact,
 * screen-shake intensity, viewer card-flight count, and audio trigger cues.
 */
export function classifyGameEvents(
  events: readonly UnoEvent[],
  viewerId: number
): GameFeelResult {
  let impact: ImpactKind | null = null;
  let label: string | null = null;
  let accent: "red" | "yellow" | "obsidian" = "red";
  let shakeIntensity: 0 | 1 | 2 = 0;
  const sfx: SfxEvent[] = [];
  let drawnCountForViewer = 0;
  let playedByViewer = false;
  let playedCard: Card | null = null;

  for (const ev of events) {
    switch (ev.event) {
      case "card_played": {
        playedCard = ev.card;
        if (ev.player === viewerId) {
          playedByViewer = true;
        }
        pushUniqueSfx(sfx, "card_play");

        switch (ev.card.kind.kind) {
          case "wild_draw_ten":
            if (impact !== "mercy_ko") {
              impact = "heavy_draw_10";
              label = "+10";
              accent = "obsidian";
              shakeIntensity = 2;
            }
            pushUniqueSfx(sfx, "stack_hit");
            break;
          case "wild_draw_six":
            if (impact !== "mercy_ko" && impact !== "heavy_draw_10") {
              impact = "heavy_draw_6";
              label = "+6";
              accent = "obsidian";
              shakeIntensity = Math.max(shakeIntensity, 1) as 0 | 1 | 2;
            }
            pushUniqueSfx(sfx, "stack_hit");
            break;
          case "draw_four":
            pushUniqueSfx(sfx, "stack_hit");
            break;
          case "wild_reverse_draw_four":
            pushUniqueSfx(sfx, "stack_hit");
            pushUniqueSfx(sfx, "reverse");
            break;
          default:
            break;
        }
        break;
      }
      case "player_eliminated":
        impact = "mercy_ko";
        label = "MERCY KO";
        accent = "red";
        shakeIntensity = 2;
        pushUniqueSfx(sfx, "mercy_ko");
        break;
      case "penalty_accepted":
        if (ev.player === viewerId) {
          drawnCountForViewer += ev.drawn;
        }
        if (ev.drawn >= 6 && impact !== "mercy_ko") {
          impact = "stack_hit";
          label = `+${ev.drawn}`;
          accent = "red";
          shakeIntensity = Math.max(shakeIntensity, ev.drawn >= 10 ? 2 : 1) as
            | 0
            | 1
            | 2;
        }
        pushUniqueSfx(sfx, "stack_hit");
        break;
      case "cards_drawn":
        if (ev.player === viewerId) {
          drawnCountForViewer += ev.count;
        }
        pushUniqueSfx(sfx, "card_draw");
        break;
      case "roulette_resolved":
        if (ev.victim === viewerId) {
          drawnCountForViewer += ev.drawn_count;
        }
        pushUniqueSfx(sfx, "card_draw");
        break;
      case "uno_called":
        pushUniqueSfx(sfx, "uno_call");
        break;
      case "uno_caught":
        pushUniqueSfx(sfx, "uno_catch");
        if (ev.target === viewerId) {
          drawnCountForViewer += ev.drawn;
        }
        if (impact === null) {
          impact = "uno_catch";
          label = "¡ATRAPADO +2!";
          accent = "yellow";
          shakeIntensity = 1;
        }
        break;
      case "direction_reversed":
        pushUniqueSfx(sfx, "reverse");
        break;
      case "game_won":
        pushUniqueSfx(sfx, "victory");
        break;
      default:
        break;
    }
  }

  return {
    impact,
    label,
    accent,
    shakeIntensity,
    sfx,
    drawnCountForViewer,
    playedByViewer,
    playedCard,
  };
}

/**
 * Computes bounded stagger delay in seconds when dealing or drawing multiple
 * cards sequentially so total animation span stays crisp (<= 0.36s).
 */
export function computeDrawStaggerDelay(
  ordinal: number,
  totalNewCards: number
): number {
  if (ordinal <= 0 || totalNewCards <= 1) {
    return 0;
  }
  const perCard = Math.min(0.065, 0.36 / totalNewCards);
  return Number((perCard * ordinal).toFixed(3));
}
