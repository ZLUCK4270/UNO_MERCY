import { Bot, Skull, User } from "lucide-react";
import { motion } from "framer-motion";
import type { PublicPlayerInfo } from "../types/game";

interface PlayerBadgeProps {
  player: PublicPlayerInfo;
  isCurrentTurn: boolean;
  isViewer: boolean;
  mercyLimit: number;
  compact?: boolean;
}

export function PlayerBadge({
  player,
  isCurrentTurn,
  isViewer,
  mercyLimit,
  compact = false,
}: PlayerBadgeProps) {
  const pct = Math.min(100, Math.round((player.card_count / mercyLimit) * 100));
  const danger = !player.eliminated && player.card_count >= mercyLimit - 5;

  const kindLabel =
    player.kind.type === "human"
      ? isViewer
        ? "Tú"
        : "Jugador"
      : player.kind.difficulty === "easy"
        ? "Bot Fácil"
        : player.kind.difficulty === "normal"
          ? "Bot Normal"
          : "Bot No Mercy";

  return (
    <motion.div
      layout
      animate={
        isCurrentTurn && !player.eliminated
          ? { scale: 1.03 }
          : { scale: 1 }
      }
      className={[
        "relative flex flex-col gap-1.5 rounded-2xl border px-3 py-2 transition-colors",
        compact ? "min-w-[125px] shrink-0" : "min-w-[155px]",
        player.eliminated
          ? "border-slate-800 bg-slate-950/70 opacity-55"
          : danger
            ? "border-rose-500/80 bg-rose-950/40"
            : isCurrentTurn
              ? "border-amber-400/90 bg-slate-800/95 shadow-lg shadow-amber-500/15"
              : "border-slate-700/70 bg-slate-900/80",
      ].join(" ")}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 truncate">
          {player.eliminated ? (
            <Skull className="h-4 w-4 shrink-0 text-rose-400" />
          ) : player.kind.type === "bot" ? (
            <Bot className="h-4 w-4 shrink-0 text-sky-400" />
          ) : (
            <User className="h-4 w-4 shrink-0 text-emerald-400" />
          )}
          <span className="truncate text-xs font-bold text-slate-100 sm:text-sm">
            {player.name}
          </span>
        </div>

        {!player.eliminated ? (
          <span
            className={[
              "rounded-full px-2 py-0.5 text-xs font-extrabold",
              danger
                ? "animate-pulse bg-rose-500 text-white"
                : "bg-slate-800 text-slate-200",
            ].join(" ")}
          >
            {player.card_count}
          </span>
        ) : (
          <span className="rounded-full bg-rose-950 px-2 py-0.5 text-[10px] font-bold uppercase text-rose-300">
            Out
          </span>
        )}
      </div>

      <div className="flex items-center justify-between text-[10px] text-slate-400">
        <span>{kindLabel}</span>
        {isCurrentTurn && !player.eliminated && (
          <span className="font-bold text-amber-300">● Turno</span>
        )}
      </div>

      {/* Mercy rule bar */}
      {!player.eliminated && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className={[
              "h-full rounded-full transition-all duration-300",
              danger
                ? "bg-rose-500"
                : pct >= 60
                  ? "bg-amber-400"
                  : "bg-emerald-400",
            ].join(" ")}
            style={{ width: `${pct}%` }}
          />
        </div>
      )}
    </motion.div>
  );
}
