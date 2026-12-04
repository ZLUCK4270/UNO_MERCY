import { motion } from "framer-motion";
import { cardDisplayName, type Card, type Color } from "../types/game";
import { CardSymbol, CornerIndex, NoMercyBackEmblem } from "./card/CardSymbols";

export type CardSize = "xs" | "sm" | "md" | "lg";

interface UnoCardProps {
  card: Card;
  playable?: boolean;
  dimmed?: boolean;
  size?: CardSize;
  className?: string;
  onClick?: () => void;
}

const SIZE_CLASSES: Record<CardSize, string> = {
  xs: "w-7 rounded-[6px] p-[2px]",
  sm: "w-14 rounded-xl p-[3px]",
  md: "w-20 sm:w-24 rounded-[14px] p-[3.5px]",
  lg: "w-24 sm:w-28 rounded-2xl p-1",
};

const CORNER_TEXT_SIZE: Record<CardSize, string> = {
  xs: "text-[8px]",
  sm: "text-[11px]",
  md: "text-xs sm:text-sm",
  lg: "text-sm sm:text-base",
};

const COLOR_BODY: Record<Color, string> = {
  red: "bg-gradient-to-br from-[#EC4B5B] via-[#D92638] to-[#8F1120] text-[#F6F4EC]",
  blue: "bg-gradient-to-br from-[#3787D6] via-[#1868B7] to-[#0D3E73] text-[#F6F4EC]",
  green: "bg-gradient-to-br from-[#37B86C] via-[#229A54] to-[#125E32] text-[#F6F4EC]",
  yellow: "bg-gradient-to-br from-[#FFD042] via-[#F2B705] to-[#B37D00] text-[#1C1606]",
};

export function UnoCard({
  card,
  playable = false,
  dimmed = false,
  size = "md",
  className = "",
  onClick,
}: UnoCardProps) {
  const isWild = card.color === null;
  const isYellow = card.color === "yellow";
  const isExtreme =
    card.kind.kind === "wild_draw_six" || card.kind.kind === "wild_draw_ten";
  const bodyClass = card.color
    ? COLOR_BODY[card.color]
    : "bg-gradient-to-br from-[#232533] via-[#15161D] to-[#090A0F] text-[#F6F4EC]";

  return (
    <motion.button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      aria-label={cardDisplayName(card)}
      whileHover={
        playable
          ? {
              y: -14,
              scale: 1.06,
              transition: { type: "spring", stiffness: 420, damping: 24 },
            }
          : undefined
      }
      whileTap={
        playable
          ? {
              y: -6,
              scale: 0.97,
              transition: { type: "spring", stiffness: 520, damping: 28 },
            }
          : undefined
      }
      className={[
        "group relative aspect-[5/7] shrink-0 select-none border border-[#D5D0C3] bg-[#F6F4EC] text-left transition-[filter,opacity] duration-150",
        SIZE_CLASSES[size],
        playable
          ? "cursor-pointer shadow-card-lift ring-2 ring-[#F6F4EC] ring-offset-2 ring-offset-[#0E1318]"
          : onClick
            ? "cursor-default shadow-card-rest"
            : "cursor-default shadow-card-rest",
        dimmed ? "opacity-45 brightness-75 saturate-75" : "opacity-100",
        className,
      ].join(" ")}
    >
      {/* Layer 2: Calibrated body + subtle diagonal print sheen */}
      <div
        className={[
          "relative flex h-full w-full items-center justify-center overflow-hidden rounded-[10px]",
          bodyClass,
        ].join(" ")}
      >
        <div
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(135deg,rgba(255,255,255,0.22)_0%,transparent_44%,rgba(0,0,0,0.28)_100%)]"
          aria-hidden="true"
        />

        {/* Extreme No Mercy inner trim for Wild +6 / +10 */}
        {isWild && (
          <div
            className={[
              "pointer-events-none absolute inset-[3px] rounded-[7px] border",
              isExtreme ? "border-[#E62E45]/75" : "border-[#C7CDD8]/35",
            ].join(" ")}
            aria-hidden="true"
          />
        )}

        {/* Layer 3a: Top-left index */}
        <span
          className={[
            "pointer-events-none absolute left-1.5 top-1 z-10 font-display font-black tracking-tight",
            isYellow ? "drop-shadow-[1px_1px_0_rgba(255,255,255,0.45)]" : "card-print-shadow-sm",
            CORNER_TEXT_SIZE[size],
          ].join(" ")}
        >
          <CornerIndex kind={card.kind} />
        </span>

        {/* Layer 4 & 5: Tilted central oval + dedicated SVG symbol */}
        <div
          className={[
            "relative flex h-[64%] w-[82%] -rotate-[16deg] items-center justify-center rounded-[999px] border-2",
            isWild
              ? isExtreme
                ? "border-[#E62E45] bg-[#0B0C11]/85"
                : "border-[#C7CDD8]/85 bg-[#0B0C11]/80"
              : isYellow
                ? "border-[#1C1606]/75 bg-[#B37D00]/25"
                : "border-[#F6F4EC]/90 bg-black/20",
          ].join(" ")}
        >
          <div
            className={[
              "flex h-[84%] w-[84%] rotate-[16deg] items-center justify-center",
              isYellow ? "drop-shadow-[1.5px_2px_0_rgba(255,255,255,0.4)]" : "card-print-shadow-lg",
            ].join(" ")}
          >
            <CardSymbol kind={card.kind} isYellow={isYellow} className="h-full w-full" />
          </div>
        </div>

        {/* Layer 3b: Bottom-right inverted index */}
        <span
          className={[
            "pointer-events-none absolute bottom-1 right-1.5 z-10 rotate-180 font-display font-black tracking-tight",
            isYellow ? "drop-shadow-[1px_1px_0_rgba(255,255,255,0.45)]" : "card-print-shadow-sm",
            CORNER_TEXT_SIZE[size],
          ].join(" ")}
        >
          <CornerIndex kind={card.kind} />
        </span>

        {/* Layer 6: Subtle top specular edge */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[18%] bg-gradient-to-b from-white/20 to-transparent"
          aria-hidden="true"
        />
      </div>
    </motion.button>
  );
}

interface UnoCardBackProps {
  size?: CardSize;
  className?: string;
}

export function UnoCardBack({ size = "md", className = "" }: UnoCardBackProps) {
  return (
    <div
      className={[
        "relative aspect-[5/7] shrink-0 select-none border border-[#D5D0C3] bg-[#F6F4EC] shadow-card-rest",
        SIZE_CLASSES[size],
        className,
      ].join(" ")}
      aria-hidden="true"
    >
      <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-[8px] bg-gradient-to-br from-[#222532] via-[#15161D] to-[#090A0F]">
        <div className="pointer-events-none absolute inset-[2px] rounded-[6px] border border-[#E62E45]/40" />
        <div className="flex h-[58%] w-[82%] -rotate-[16deg] items-center justify-center rounded-[999px] border-2 border-[#F6F4EC]/85 bg-gradient-to-br from-[#EC4B5B] via-[#D92638] to-[#8F1120] p-1">
          <div className="flex h-full w-full rotate-[16deg] items-center justify-center">
            <NoMercyBackEmblem className="h-full w-full" />
          </div>
        </div>
      </div>
    </div>
  );
}
