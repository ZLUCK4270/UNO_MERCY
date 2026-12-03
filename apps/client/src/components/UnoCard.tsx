import { motion } from "framer-motion";
import type { Card, Color } from "../types/game";

interface UnoCardProps {
  card: Card;
  playable?: boolean;
  dimmed?: boolean;
  size?: "sm" | "md" | "lg";
  onClick?: () => void;
}

const COLOR_STYLES: Record<
  Color,
  { bg: string; border: string; accent: string; text: string }
> = {
  red: {
    bg: "from-rose-500 via-red-600 to-rose-700",
    border: "border-rose-200/80",
    accent: "text-rose-100",
    text: "text-white",
  },
  yellow: {
    bg: "from-amber-300 via-amber-400 to-yellow-500",
    border: "border-amber-100/90",
    accent: "text-amber-950",
    text: "text-slate-950",
  },
  green: {
    bg: "from-emerald-400 via-emerald-600 to-teal-700",
    border: "border-emerald-200/80",
    accent: "text-emerald-100",
    text: "text-white",
  },
  blue: {
    bg: "from-sky-500 via-blue-600 to-indigo-700",
    border: "border-sky-200/80",
    accent: "text-sky-100",
    text: "text-white",
  },
};

const WILD_STYLE = {
  bg: "from-zinc-800 via-zinc-900 to-black",
  border: "border-fuchsia-400/80",
  accent: "text-amber-300",
  text: "text-white",
};

const SIZE_CLASSES: Record<"sm" | "md" | "lg", string> = {
  sm: "w-14 h-20 rounded-xl text-xs",
  md: "w-20 h-28 sm:w-24 sm:h-36 rounded-2xl text-sm",
  lg: "w-24 h-36 sm:w-28 sm:h-40 rounded-2xl text-base",
};

function getCardVisual(card: Card): {
  corner: string;
  center: string;
  sublabel?: string;
} {
  switch (card.kind.kind) {
    case "number": {
      const val = String(card.kind.value);
      if (card.kind.value === 7) {
        return { corner: "7", center: "7", sublabel: "SWAP" };
      }
      if (card.kind.value === 0) {
        return { corner: "0", center: "0", sublabel: "ROTA" };
      }
      return { corner: val, center: val };
    }
    case "skip":
      return { corner: "⊘", center: "⊘", sublabel: "SALTA" };
    case "reverse":
      return { corner: "⇄", center: "⇄", sublabel: "REV" };
    case "draw_two":
      return { corner: "+2", center: "+2", sublabel: "ROBA" };
    case "discard_all":
      return { corner: "⇶", center: "ALL", sublabel: "DESCARTA" };
    case "skip_everyone":
      return { corner: "⊘⊘", center: "⊘⊘", sublabel: "A TODOS" };
    case "draw_four":
      return { corner: "+4", center: "+4", sublabel: "COLOR" };
    case "wild_reverse_draw_four":
      return { corner: "⇄+4", center: "⇄+4", sublabel: "NO MERCY" };
    case "wild_color_roulette":
      return { corner: "◎", center: "RULETA", sublabel: "COLOR" };
    case "wild_draw_six":
      return { corner: "+6", center: "+6", sublabel: "BRUTAL" };
    case "wild_draw_ten":
      return { corner: "+10", center: "+10", sublabel: "NO MERCY" };
  }
}

export function UnoCard({
  card,
  playable = false,
  dimmed = false,
  size = "md",
  onClick,
}: UnoCardProps) {
  const palette = card.color ? COLOR_STYLES[card.color] : WILD_STYLE;
  const visual = getCardVisual(card);
  const isWild = card.color === null;

  return (
    <motion.button
      type="button"
      onClick={onClick}
      disabled={!onClick || (!playable && dimmed)}
      whileHover={playable ? { y: -12, scale: 1.05 } : undefined}
      whileTap={playable ? { scale: 0.96 } : undefined}
      transition={{ type: "spring", stiffness: 380, damping: 24 }}
      className={[
        "relative select-none overflow-hidden border-2 bg-gradient-to-br p-1.5 shadow-card transition-opacity",
        SIZE_CLASSES[size],
        palette.bg,
        palette.border,
        palette.text,
        playable
          ? "cursor-pointer ring-2 ring-emerald-300/90 ring-offset-2 ring-offset-slate-950"
          : onClick
            ? "cursor-not-allowed"
            : "cursor-default",
        dimmed ? "opacity-45 saturate-75" : "opacity-100",
      ].join(" ")}
    >
      {/* Subtle wild 4-color corner stripe */}
      {isWild && (
        <div className="pointer-events-none absolute inset-x-0 top-0 flex h-1.5">
          <span className="flex-1 bg-rose-500" />
          <span className="flex-1 bg-amber-400" />
          <span className="flex-1 bg-emerald-500" />
          <span className="flex-1 bg-blue-500" />
        </div>
      )}

      {/* Top-left corner */}
      <span className="absolute left-1.5 top-1.5 font-black leading-none tracking-tight">
        {visual.corner}
      </span>

      {/* Tilted center oval */}
      <div className="flex h-full w-full flex-col items-center justify-center">
        <div
          className={[
            "flex h-[68%] w-[82%] -rotate-12 flex-col items-center justify-center rounded-[999px] border",
            card.color === "yellow"
              ? "border-slate-900/20 bg-white/45"
              : "border-white/25 bg-black/25",
          ].join(" ")}
        >
          <span
            className={[
              "rotate-12 font-black tracking-tight",
              visual.center.length >= 4
                ? size === "sm"
                  ? "text-[10px]"
                  : "text-xs sm:text-sm"
                : size === "sm"
                  ? "text-base"
                  : "text-xl sm:text-2xl",
            ].join(" ")}
          >
            {visual.center}
          </span>
          {visual.sublabel && (
            <span
              className={[
                "rotate-12 font-bold uppercase tracking-wider opacity-90",
                size === "sm" ? "text-[7px]" : "text-[9px] sm:text-[10px]",
              ].join(" ")}
            >
              {visual.sublabel}
            </span>
          )}
        </div>
      </div>

      {/* Bottom-right corner */}
      <span className="absolute bottom-1.5 right-1.5 rotate-180 font-black leading-none tracking-tight">
        {visual.corner}
      </span>
    </motion.button>
  );
}
