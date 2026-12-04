import type { Card } from "../types/game";

export interface HandKeyEntry {
  uid: string;
  card: Card;
  signature: string;
}

export interface FanPose {
  rotateDeg: number;
  translateY: number;
  marginLeftPx: number;
  zIndex: number;
}

export interface DiscardPose {
  rotateDeg: number;
  offsetX: number;
  offsetY: number;
}

export function cardSignature(card: Card): string {
  const color = card.color ?? "wild";
  const suffix = card.kind.kind === "number" ? `-${card.kind.value}` : "";
  return `${color}:${card.kind.kind}${suffix}`;
}

/**
 * Assigns stable synthetic keys to a multiset of cards that have no backend ID,
 * preserving card identity across insertions, removals, and hand swaps.
 */
export function reconcileHandKeys(
  prev: HandKeyEntry[],
  hand: Card[],
  nextId: () => string
): HandKeyEntry[] {
  const buckets = new Map<string, string[]>();
  for (const item of prev) {
    const queue = buckets.get(item.signature) ?? [];
    queue.push(item.uid);
    buckets.set(item.signature, queue);
  }

  return hand.map((card) => {
    const sig = cardSignature(card);
    const queue = buckets.get(sig);
    const reused = queue?.shift();
    return {
      uid: reused ?? nextId(),
      card,
      signature: sig,
    };
  });
}

/**
 * Computes curved fan arc & adaptive overlap for 1..24+ cards in hand.
 */
export function computeFanLayout(
  index: number,
  total: number,
  compact: boolean
): FanPose {
  if (total <= 1) {
    return { rotateDeg: 0, translateY: 0, marginLeftPx: 0, zIndex: 1 };
  }

  const center = (total - 1) / 2;
  const offset = index - center;
  const maxSpreadDeg = compact ? 18 : 26;
  const stepDeg = Math.min(compact ? 3.2 : 4.2, maxSpreadDeg / Math.max(1, center));
  const rotateDeg = Number((offset * stepDeg).toFixed(2));

  const normalized = center > 0 ? Math.abs(offset) / center : 0;
  const arcDepth = compact ? 14 : 22;
  const translateY = Math.round(normalized * normalized * arcDepth);

  let overlap = 0;
  if (index > 0) {
    if (compact) {
      if (total <= 5) overlap = -10;
      else if (total <= 9) overlap = -22;
      else if (total <= 14) overlap = -32;
      else overlap = -40;
    } else {
      if (total <= 6) overlap = -12;
      else if (total <= 10) overlap = -26;
      else if (total <= 16) overlap = -38;
      else overlap = -48;
    }
  }

  return {
    rotateDeg,
    translateY,
    marginLeftPx: overlap,
    zIndex: index + 1,
  };
}

/**
 * Computes container-aware fan arc & overlap so 1..24+ cards fit cleanly
 * inside the available hand viewport without bloating layout dimensions.
 */
export function computeResponsiveFanLayout(
  index: number,
  total: number,
  containerWidth: number,
  cardWidth: number,
  compact: boolean
): FanPose {
  if (total <= 1) {
    return { rotateDeg: 0, translateY: 0, marginLeftPx: 0, zIndex: 1 };
  }

  const padding = compact ? 24 : 48;
  const available = Math.max(cardWidth, containerWidth - padding);
  const idealStep = cardWidth + (compact ? 6 : 10);
  const minReadableStep = compact ? 24 : 30;
  const fitStep = (available - cardWidth) / (total - 1);
  const step = Math.max(minReadableStep, Math.min(idealStep, fitStep));
  const marginLeftPx = index === 0 ? 0 : Math.round(step - cardWidth);

  const center = (total - 1) / 2;
  const offset = index - center;
  const baseSpread = compact ? 8 : 12;
  const maxSpreadDeg = total > 14 ? baseSpread * 0.75 : baseSpread;
  const stepDeg = Math.min(compact ? 2.4 : 3.2, maxSpreadDeg / Math.max(1, center));
  const rotateDeg = Number((offset * stepDeg).toFixed(2));

  const normalized = center > 0 ? Math.abs(offset) / center : 0;
  const arcDepth = compact ? 6 : 10;
  const translateY = Math.round(normalized * normalized * arcDepth);

  return {
    rotateDeg,
    translateY,
    marginLeftPx,
    zIndex: index + 1,
  };
}

/**
 * Returns true only when even maximum readable overlap cannot fit all cards
 * inside the available hand container width, enabling horizontal scrolling.
 */
export function handNeedsHorizontalScroll(
  total: number,
  containerWidth: number,
  cardWidth: number,
  compact: boolean
): boolean {
  if (total <= 1) return false;
  const padding = compact ? 24 : 48;
  const available = Math.max(cardWidth, containerWidth - padding);
  const minReadableStep = compact ? 24 : 30;
  const fitStep = (available - cardWidth) / (total - 1);
  return fitStep < minReadableStep;
}

/**
 * Produces deterministic, organic rotation & scatter for cards on the discard pile.
 */
export function deterministicDiscardPose(seq: number, signature: string): DiscardPose {
  let hash = (seq + 1) * 2654435761;
  for (let i = 0; i < signature.length; i += 1) {
    hash = Math.imul(hash ^ signature.charCodeAt(i), 1597334677);
  }
  hash ^= hash >>> 16;

  const normA = ((hash & 0xff) / 255) * 2 - 1;
  const normB = (((hash >>> 8) & 0xff) / 255) * 2 - 1;
  const normC = (((hash >>> 16) & 0xff) / 255) * 2 - 1;

  return {
    rotateDeg: Number((normA * 11).toFixed(2)),
    offsetX: Math.round(normB * 7),
    offsetY: Math.round(normC * 5),
  };
}
