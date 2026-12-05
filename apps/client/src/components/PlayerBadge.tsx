import { Bot, User } from "lucide-react";
import { motion } from "framer-motion";
import type { PublicPlayerInfo } from "../types/game";
import { MercySkullIcon } from "./card/CardSymbols";
import { UnoCardBack } from "./UnoCard";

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
          : player.kind.difficulty === "hard"
            ? "Bot No Mercy"
            : "Bot Despiadado";

  const visibleBackCards = Math.min(5, Math.max(0, player.card_count));

  return (
    <motion.div
      layout
      animate={
        isCurrentTurn && !player.eliminated
          ? { scale: 1.02, y: -2 }
          : { scale: 1, y: 0 }
      }
      transition={{ type: "spring", stiffness: 380, damping: 28 }}
      className={[
        "relative flex min-w-0 flex-col rounded-2xl border shadow-arcade-panel",
        compact
          ? "w-[116px] shrink-0 gap-0.5 px-2.5 py-1.5 sm:w-[176px] sm:gap-1 sm:px-3.5 sm:py-2.5 lg:w-[196px]"
          : "w-full gap-1 px-3.5 py-2.5",
        player.eliminated
          ? "border-[#222B35] bg-[#0B0F14] opacity-60"
          : danger
            ? "border-uno-red bg-[#231015]"
            : isCurrentTurn
              ? "border-uno-yellow bg-arcade-panelRaised"
              : "border-arcade-bevel bg-arcade-panel",
      ].join(" ")}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 truncate">
          {player.eliminated ? (
            <MercySkullIcon className="h-4 w-4 shrink-0 text-uno-red" />
          ) : player.kind.type === "bot" ? (
            <Bot
              className={[
                "h-4 w-4 shrink-0",
                player.kind.difficulty === "ruthless"
                  ? "text-uno-red"
                  : player.kind.difficulty === "hard"
                    ? "text-uno-yellow"
                    : "text-uno-blue",
              ].join(" ")}
            />
          ) : (
            <User className="h-4 w-4 shrink-0 text-uno-green" />
          )}
          <span className="truncate text-xs font-extrabold text-arcade-ink sm:text-sm">
            {player.name}
          </span>
        </div>

        {!player.eliminated ? (
          <span
            className={[
              "num-tabular rounded-lg px-2 py-0.5 text-xs font-black",
              danger
                ? "bg-uno-red text-[#F6F4EC]"
                : isCurrentTurn
                  ? "bg-uno-yellow text-[#1C1606]"
                  : "border border-arcade-bevel bg-arcade-panelInset text-arcade-ink",
            ].join(" ")}
          >
            {player.card_count}
          </span>
        ) : (
          <span className="rounded-lg border border-uno-red/60 bg-[#2A1016] px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#F6F4EC]">
            KO
          </span>
        )}
      </div>

      {/* Mini hidden card fan for opponents (hidden on < sm when compact to save vertical space) */}
      {!isViewer && !player.eliminated && visibleBackCards > 0 && (
        <div
          className={[
            "items-center justify-between gap-2 py-0.5",
            compact ? "hidden sm:flex" : "flex",
          ].join(" ")}
        >
          <div className="flex items-center pl-1" aria-hidden="true">
            {Array.from({ length: visibleBackCards }).map((_, idx) => {
              const mid = (visibleBackCards - 1) / 2;
              const angle = (idx - mid) * 7;
              return (
                <div
                  key={idx}
                  className={idx > 0 ? "-ml-4" : ""}
                  style={{ transform: `rotate(${angle}deg)` }}
                >
                  <UnoCardBack size="xs" />
                </div>
              );
            })}
          </div>
          {!isViewer && !player.eliminated && player.card_count === 1 && player.called_uno && (
            <span className="rounded-md border border-uno-yellow bg-[#251E09] px-1.5 py-0.5 font-display text-[10px] font-black uppercase tracking-wider text-uno-yellow">
              ¡UNO!
            </span>
          )}
          {!isViewer && !player.eliminated && player.card_count === 1 && player.uno_vulnerable && (
            <span className="rounded-md border border-uno-red bg-[#281016] px-1.5 py-0.5 font-display text-[10px] font-black uppercase tracking-wider text-[#F6F4EC]">
              Sin ¡UNO!
            </span>
          )}
          {isCurrentTurn && !(player.card_count === 1 && (player.called_uno || player.uno_vulnerable)) && (
            <span className="rounded-md bg-uno-yellow/15 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-uno-yellow">
              Turno
            </span>
          )}
        </div>
      )}

      {(isViewer || player.eliminated || visibleBackCards === 0) && (
        <div className="flex items-center justify-between text-[10px] text-arcade-inkMuted">
          <span>{kindLabel}</span>
          {isCurrentTurn && !player.eliminated && (
            <span className="font-black uppercase tracking-wider text-uno-yellow">
              Turno
            </span>
          )}
        </div>
      )}

      {!isViewer && !player.eliminated && visibleBackCards > 0 && (
        <div className="flex items-center justify-between text-[10px] text-arcade-inkMuted">
          <span>{kindLabel}</span>
          {danger && (
            <span className="font-black uppercase tracking-wider text-uno-red">
              Peligro {mercyLimit}
            </span>
          )}
        </div>
      )}

      {/* Mercy rule progress bar */}
      {!player.eliminated && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-arcade-panelInset">
          <motion.div
            initial={false}
            animate={{ width: `${pct}%` }}
            transition={{ type: "spring", stiffness: 260, damping: 24 }}
            className={[
              "h-full rounded-full",
              danger
                ? "bg-uno-red"
                : pct >= 55
                  ? "bg-uno-yellow"
                  : "bg-uno-green",
            ].join(" ")}
          />
        </div>
      )}
    </motion.div>
  );
}
