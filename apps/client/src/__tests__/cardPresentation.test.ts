import { describe, expect, it } from "vitest";
import {
  cardSignature,
  computeFanLayout,
  computeResponsiveFanLayout,
  deterministicDiscardPose,
  handNeedsHorizontalScroll,
  reconcileHandKeys,
} from "../utils/cardPresentation";
import type { Card } from "../types/game";

describe("cardPresentation utilities", () => {
  it("reconciles stable keys across hand updates including duplicates", () => {
    let counter = 0;
    const nextId = () => `uid-${++counter}`;

    const handA: Card[] = [
      { color: "red", kind: { kind: "number", value: 7 } },
      { color: "red", kind: { kind: "number", value: 7 } },
      { color: null, kind: { kind: "wild_draw_ten" } },
    ];
    const first = reconcileHandKeys([], handA, nextId);
    expect(first.map((x) => x.uid)).toEqual(["uid-1", "uid-2", "uid-3"]);
    expect(cardSignature(handA[0])).toBe("red:number-7");

    // Remove one red 7 and add a blue skip; existing second red 7 and wild +10 keep their uids.
    const handB: Card[] = [
      { color: "red", kind: { kind: "number", value: 7 } },
      { color: null, kind: { kind: "wild_draw_ten" } },
      { color: "blue", kind: { kind: "skip" } },
    ];
    const second = reconcileHandKeys(first, handB, nextId);
    expect(second[0].uid).toBe("uid-1");
    expect(second[1].uid).toBe("uid-3");
    expect(second[2].uid).toBe("uid-4");
  });

  it("computes symmetric curved fan arc and adaptive overlap from 1 to 24 cards", () => {
    const single = computeFanLayout(0, 1, false);
    expect(single.rotateDeg).toBe(0);
    expect(single.translateY).toBe(0);

    const sevenMid = computeFanLayout(3, 7, false);
    expect(sevenMid.rotateDeg).toBe(0);
    expect(sevenMid.translateY).toBe(0);

    const twentyFourLeft = computeFanLayout(0, 24, false);
    const twentyFourRight = computeFanLayout(23, 24, false);
    expect(twentyFourLeft.rotateDeg).toBe(-twentyFourRight.rotateDeg);
    expect(twentyFourLeft.translateY).toBe(twentyFourRight.translateY);
    expect(twentyFourRight.marginLeftPx).toBeLessThan(-35);
  });

  it("computes bounded deterministic discard pile scatter poses", () => {
    const a = deterministicDiscardPose(4, "red:skip");
    const b = deterministicDiscardPose(4, "red:skip");
    const c = deterministicDiscardPose(5, "red:skip");

    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
    expect(Math.abs(a.rotateDeg)).toBeLessThanOrEqual(11);
    expect(Math.abs(a.offsetX)).toBeLessThanOrEqual(7);
    expect(Math.abs(a.offsetY)).toBeLessThanOrEqual(5);
  });

  it("shows complete non-overlapping cards when space allows, and compresses progressively up to 24 cards", () => {
    const containerWidth = 960;
    const cardWidth = 92;

    const sixCardPose = computeResponsiveFanLayout(1, 6, containerWidth, cardWidth, false);
    expect(sixCardPose.marginLeftPx).toBeGreaterThan(0);
    expect(handNeedsHorizontalScroll(6, containerWidth, cardWidth, false)).toBe(false);

    for (const total of [1, 7, 15, 24]) {
      let totalWidth = cardWidth;
      for (let i = 1; i < total; i += 1) {
        const pose = computeResponsiveFanLayout(
          i,
          total,
          containerWidth,
          cardWidth,
          false
        );
        const visibleStep = cardWidth + pose.marginLeftPx;
        expect(visibleStep).toBeGreaterThanOrEqual(30);
        totalWidth += visibleStep;
      }
      expect(totalWidth).toBeLessThanOrEqual(containerWidth - 40);
    }

    expect(handNeedsHorizontalScroll(24, containerWidth, cardWidth, false)).toBe(false);
    expect(handNeedsHorizontalScroll(24, 340, 56, true)).toBe(true);
  });
});
