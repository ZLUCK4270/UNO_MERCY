import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Flame,
  LogOut,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Trophy,
  WifiOff,
} from "lucide-react";
import { ColorPickerModal } from "../components/ColorPickerModal";
import { EventFeed } from "../components/EventFeed";
import { PlayerBadge } from "../components/PlayerBadge";
import { SwapTargetModal } from "../components/SwapTargetModal";
import { UnoCard } from "../components/UnoCard";
import {
  COLOR_LABELS_ES,
  cardRequiresChosenColor,
  isPlayableCardIndex,
  type Color,
  type UnoAction,
  type UnoPlayerView,
} from "../types/game";

interface GameTableViewProps {
  mode: "offline" | "online";
  isHost: boolean;
  wsConnected: boolean;
  view: UnoPlayerView;
  validActions: UnoAction[];
  feed: { id: number; text: string }[];
  winnerBanner: { winnerName: string; reason: string } | null;
  error: string | null;
  onAction: (action: UnoAction) => Promise<void>;
  onRematch?: () => void;
  onReconnect?: () => Promise<void>;
  onExit: () => void;
}

const ACTIVE_COLOR_BADGE: Record<Color, string> = {
  red: "border-rose-400 bg-rose-600/30 text-rose-200",
  yellow: "border-amber-300 bg-amber-400/25 text-amber-200",
  green: "border-emerald-400 bg-emerald-600/30 text-emerald-200",
  blue: "border-sky-400 bg-sky-600/30 text-sky-200",
};

export function GameTableView({
  mode,
  isHost,
  wsConnected,
  view,
  validActions,
  feed,
  winnerBanner,
  error,
  onAction,
  onRematch,
  onReconnect,
  onExit,
}: GameTableViewProps) {
  const [pendingWildIndex, setPendingWildIndex] = useState<number | null>(null);

  useEffect(() => {
    setPendingWildIndex(null);
  }, [winnerBanner, view.phase.phase, view.current_turn]);

  const isMyTurn = view.current_turn === view.viewer;
  const opponents = view.players.filter((p) => p.id !== view.viewer);
  const activeOpponents = opponents.filter((p) => !p.eliminated);
  const selfPlayer = view.players.find((p) => p.id === view.viewer);

  const canDraw =
    isMyTurn && validActions.some((a) => a.type === "draw_card");
  const canAcceptPenalty =
    isMyTurn && validActions.some((a) => a.type === "accept_penalty");

  const handleCardClick = (cardIndex: number) => {
    if (!isMyTurn || view.phase.phase !== "awaiting_play") return;
    if (!isPlayableCardIndex(validActions, cardIndex)) return;

    const card = view.my_hand[cardIndex];
    if (cardRequiresChosenColor(card)) {
      setPendingWildIndex(cardIndex);
      return;
    }

    void onAction({
      type: "play_card",
      card_index: cardIndex,
      chosen_color: null,
    });
  };

  const handleWildColorSelected = (color: Color) => {
    if (pendingWildIndex === null) return;
    const idx = pendingWildIndex;
    setPendingWildIndex(null);
    void onAction({
      type: "play_card",
      card_index: idx,
      chosen_color: color,
    });
  };

  const showSwapModal =
    isMyTurn && view.phase.phase === "awaiting_swap_target";
  const showRouletteModal =
    isMyTurn && view.phase.phase === "awaiting_roulette_color";

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col justify-between gap-3 px-3 py-3 sm:px-6 sm:py-5">
      {/* Top Bar + Opponents */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-slate-800 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-300">
              {mode === "offline" ? "Offline vs IA" : "Online en Vivo"}
            </span>
            <span className="text-xs text-slate-400">
              Mazo: <strong className="text-slate-200">{view.draw_pile_count}</strong>
            </span>
          </div>

          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-bold text-slate-300 hover:bg-slate-800"
          >
            <LogOut className="h-3.5 w-3.5" />
            Salir
          </button>
        </div>

        {mode === "online" && !wsConnected && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/50 bg-amber-950/40 px-4 py-2.5 text-xs text-amber-200">
            <span className="inline-flex items-center gap-2 font-semibold">
              <WifiOff className="h-4 w-4 text-amber-400" />
              Conexión perdida con el servidor. Un bot temporal cubrirá tu turno hasta que vuelvas.
            </span>
            {onReconnect && (
              <button
                type="button"
                onClick={() => void onReconnect()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-black text-slate-950 hover:bg-amber-400"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reconectar
              </button>
            )}
          </div>
        )}

        {/* Opponents row (horizontal scroll on Android, wrap/grid on PC) */}
        <div className="hand-scroll flex gap-2.5 overflow-x-auto pb-1 sm:grid sm:grid-cols-3 lg:grid-cols-5">
          {opponents.map((opp) => (
            <PlayerBadge
              key={opp.id}
              player={opp}
              isCurrentTurn={view.current_turn === opp.id}
              isViewer={false}
              mercyLimit={view.mercy_limit}
              compact
            />
          ))}
        </div>
      </div>

      {/* Center Table Arena */}
      <div className="grid items-center gap-4 lg:grid-cols-3">
        <div className="order-2 lg:order-1">
          <EventFeed items={feed} />
        </div>

        <div className="order-1 flex flex-col items-center justify-center gap-4 rounded-3xl border border-slate-800/80 bg-slate-900/60 p-5 shadow-inner lg:order-2">
          {/* Status pills */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span
              className={`rounded-full border px-3 py-1 text-xs font-black uppercase ${ACTIVE_COLOR_BADGE[view.active_color]}`}
            >
              Color: {COLOR_LABELS_ES[view.active_color]}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-950 px-3 py-1 text-xs font-bold text-slate-300">
              {view.direction === "clockwise" ? (
                <>
                  <RotateCw className="h-3.5 w-3.5 text-sky-400" /> Horario
                </>
              ) : (
                <>
                  <RotateCcw className="h-3.5 w-3.5 text-amber-400" /> Antihorario
                </>
              )}
            </span>
          </div>

          {/* Pending Draw Penalty Alert */}
          {view.pending_draw > 0 && (
            <motion.div
              animate={{ scale: [1, 1.04, 1] }}
              transition={{ repeat: Infinity, duration: 1.1 }}
              className="flex items-center gap-2 rounded-2xl border border-rose-500 bg-rose-600/25 px-4 py-2 text-xs font-black text-rose-200"
            >
              <Flame className="h-4 w-4 text-rose-400" />
              PENALIZACIÓN ACTIVA: +{view.pending_draw} (apilar ≥ +{view.min_stack_value})
            </motion.div>
          )}

          {/* Deck + Discard */}
          <div className="flex items-center justify-center gap-5">
            {/* Draw pile / Penalty button */}
            <button
              type="button"
              disabled={!canDraw && !canAcceptPenalty}
              onClick={() =>
                void onAction({
                  type: canAcceptPenalty ? "accept_penalty" : "draw_card",
                })
              }
              className={[
                "flex h-36 w-24 flex-col items-center justify-center rounded-2xl border-2 p-2 text-center shadow-card transition sm:h-40 sm:w-28",
                canAcceptPenalty
                  ? "animate-pulse border-rose-400 bg-gradient-to-br from-rose-700 to-rose-950 text-white hover:brightness-110"
                  : canDraw
                    ? "border-emerald-400 bg-gradient-to-br from-slate-800 to-slate-950 text-white hover:-translate-y-1"
                    : "cursor-not-allowed border-slate-700 bg-slate-900/70 text-slate-500 opacity-60",
              ].join(" ")}
            >
              <span className="text-lg font-black">
                {canAcceptPenalty ? `+${view.pending_draw}` : "UNO"}
              </span>
              <span className="mt-1 text-[11px] font-bold">
                {canAcceptPenalty
                  ? "Aceptar Robo"
                  : canDraw
                    ? "Robar 1"
                    : "Mazo"}
              </span>
            </button>

            {/* Top Discard */}
            <motion.div
              key={`${view.discard_pile_count}-${view.top_card.kind.kind}`}
              initial={{ scale: 0.85, rotate: -6 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: "spring", stiffness: 320, damping: 22 }}
            >
              <UnoCard card={view.top_card} size="lg" />
            </motion.div>
          </div>
        </div>

        {/* Turn banner / Self badge */}
        <div className="order-3 flex flex-col gap-2">
          {selfPlayer && (
            <PlayerBadge
              player={selfPlayer}
              isCurrentTurn={isMyTurn}
              isViewer
              mercyLimit={view.mercy_limit}
            />
          )}
          <div
            className={[
              "rounded-2xl border px-4 py-3 text-center text-xs font-extrabold",
              isMyTurn
                ? "border-emerald-400/80 bg-emerald-500/15 text-emerald-200"
                : "border-slate-800 bg-slate-900/70 text-slate-400",
            ].join(" ")}
          >
            {isMyTurn
              ? "¡Es tu turno! Selecciona una carta iluminada o roba."
              : "Esperando jugada del oponente..."}
          </div>
          {error && (
            <div className="rounded-xl border border-rose-500/50 bg-rose-950/50 px-3 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}
        </div>
      </div>

      {/* Player Hand */}
      <section className="rounded-3xl border border-slate-800 bg-slate-900/85 p-3 sm:p-4">
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="font-bold text-slate-300">
            Tu mano ({view.my_hand.length} / {view.mercy_limit} cartas)
          </span>
          {view.my_hand.length >= view.mercy_limit - 5 && (
            <span className="font-black text-rose-400">
              ⚠ ¡Cuidado con la Mercy Rule (25)!
            </span>
          )}
        </div>

        <div className="hand-scroll flex gap-2 overflow-x-auto pb-2 pt-3 sm:flex-wrap sm:justify-center">
          {view.my_hand.map((card, idx) => {
            const playable =
              isMyTurn &&
              view.phase.phase === "awaiting_play" &&
              isPlayableCardIndex(validActions, idx);
            return (
              <div key={`${idx}-${card.color ?? "wild"}-${card.kind.kind}`} className="shrink-0">
                <UnoCard
                  card={card}
                  playable={playable}
                  dimmed={isMyTurn && !playable}
                  onClick={() => handleCardClick(idx)}
                />
              </div>
            );
          })}
        </div>
      </section>

      {/* Modals */}
      <ColorPickerModal
        open={pendingWildIndex !== null}
        onSelect={handleWildColorSelected}
        onCancel={() => setPendingWildIndex(null)}
      />

      <ColorPickerModal
        open={showRouletteModal}
        isRoulette
        onSelect={(color) =>
          void onAction({ type: "choose_roulette_color", color })
        }
      />

      <SwapTargetModal
        open={showSwapModal}
        opponents={activeOpponents}
        onSelect={(target) =>
          void onAction({ type: "choose_swap_target", target })
        }
      />

      {/* Game Over Overlay */}
      {winnerBanner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="w-full max-w-md rounded-3xl border border-amber-400/50 bg-slate-900 p-7 text-center shadow-2xl"
          >
            <Trophy className="mx-auto h-12 w-12 text-amber-400" />
            <h2 className="mt-3 text-2xl font-black text-white">
              ¡{winnerBanner.winnerName} ganó!
            </h2>
            <p className="mt-1 text-sm text-slate-300">{winnerBanner.reason}</p>
            <div className="mt-6 flex flex-col gap-2.5">
              {onRematch && isHost && (
                <button
                  type="button"
                  onClick={onRematch}
                  disabled={mode === "online" && !wsConnected}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 py-3.5 text-sm font-black text-white shadow-lg transition hover:brightness-110 disabled:opacity-50"
                >
                  <RefreshCw className="h-4 w-4" />
                  Revancha
                </button>
              )}
              {mode === "online" && !isHost && (
                <p className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs text-slate-400">
                  Esperando a que el anfitrión inicie la revancha...
                </p>
              )}
              <button
                type="button"
                onClick={onExit}
                className="w-full rounded-2xl bg-gradient-to-r from-rose-500 to-amber-500 py-3.5 text-sm font-black text-white shadow-lg"
              >
                Volver al Menú
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
