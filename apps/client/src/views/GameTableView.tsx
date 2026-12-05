import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { BookOpen, History, LogOut, RefreshCw, Volume2, VolumeX, WifiOff, X } from "lucide-react";
import { ColorPickerModal } from "../components/ColorPickerModal";
import { EventFeed, type FeedItem } from "../components/EventFeed";
import { PlayerBadge } from "../components/PlayerBadge";
import { SwapTargetModal } from "../components/SwapTargetModal";
import {
  TableJuiceOverlay,
  type FlightBurst,
  type ImpactSignal,
} from "../components/TableJuiceOverlay";
import { UnoCard, UnoCardBack } from "../components/UnoCard";
import {
  MercySkullIcon,
  StackDangerIcon,
  TrophyCrestIcon,
} from "../components/card/CardSymbols";
import {
  COLOR_LABELS_ES,
  cardRequiresChosenColor,
  isPlayableCardIndex,
  type Card,
  type Color,
  type UnoAction,
  type UnoEvent,
  type UnoPlayerView,
} from "../types/game";
import {
  cardSignature,
  computeResponsiveFanLayout,
  deterministicDiscardPose,
  handNeedsHorizontalScroll,
  reconcileHandKeys,
  type HandKeyEntry,
} from "../utils/cardPresentation";
import {
  classifyGameEvents,
  computeDrawStaggerDelay,
} from "../utils/gameFeel";
import { isSfxMuted, playSfx, setSfxMuted } from "../utils/sfx";

interface GameTableViewProps {
  mode: "offline" | "online";
  isHost: boolean;
  wsConnected: boolean;
  view: UnoPlayerView;
  validActions: UnoAction[];
  feed: FeedItem[];
  discardHistory: { card: Card; seq: number }[];
  lastEventBatch?: { id: number; events: UnoEvent[] } | null;
  mercyAlert: { id: number; playerName: string; handSize: number } | null;
  onDismissMercyAlert: () => void;
  winnerBanner: { winnerName: string; reason: string } | null;
  error: string | null;
  onAction: (action: UnoAction) => Promise<void>;
  onRematch?: () => void;
  onReconnect?: () => Promise<void>;
  onOpenRules?: () => void;
  onExit: () => void;
}

const ACTIVE_COLOR_PILL: Record<Color, string> = {
  red: "border-[#EC4B5B] bg-[#D92638] text-[#F6F4EC]",
  yellow: "border-[#FFD042] bg-[#F2B705] text-[#1C1606]",
  green: "border-[#37B86C] bg-[#229A54] text-[#F6F4EC]",
  blue: "border-[#3787D6] bg-[#1868B7] text-[#F6F4EC]",
};

const ACTIVE_COLOR_AURA: Record<Color, string> = {
  red: "var(--aura-red)",
  yellow: "var(--aura-yellow)",
  green: "var(--aura-green)",
  blue: "var(--aura-blue)",
};

const RING_STROKE: Record<Color, string> = {
  red: "#EC4B5B",
  yellow: "#F2B705",
  green: "#37B86C",
  blue: "#3787D6",
};

export function GameTableView({
  mode,
  isHost,
  wsConnected,
  view,
  validActions,
  feed,
  discardHistory,
  lastEventBatch,
  mercyAlert,
  onDismissMercyAlert,
  winnerBanner,
  error,
  onAction,
  onRematch,
  onReconnect,
  onOpenRules,
  onExit,
}: GameTableViewProps) {
  const reducedMotion = useReducedMotion();
  const [pendingWildIndex, setPendingWildIndex] = useState<number | null>(null);
  const [isCompact, setIsCompact] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth < 640 : false
  );
  const [handWidth, setHandWidth] = useState(() =>
    typeof window !== "undefined" ? Math.max(300, window.innerWidth - 48) : 900
  );
  const [sfxMuted, setMutedState] = useState(() => isSfxMuted());
  const [impactSignal, setImpactSignal] = useState<ImpactSignal | null>(null);
  const [shakeTrigger, setShakeTrigger] = useState<{
    id: number;
    intensity: 1 | 2;
  } | null>(null);
  const [flightBurst, setFlightBurst] = useState<FlightBurst | null>(null);
  const [lastPlayedByViewer, setLastPlayedByViewer] = useState(false);
  const [mobileFeedOpen, setMobileFeedOpen] = useState(false);

  const deckRef = useRef<HTMLButtonElement | null>(null);
  const handContainerRef = useRef<HTMLDivElement | null>(null);
  const prevHandEntriesRef = useRef<HandKeyEntry[]>([]);
  const nextUidSeqRef = useRef(0);

  useEffect(() => {
    setPendingWildIndex(null);
  }, [winnerBanner, view.phase.phase, view.current_turn]);

  useEffect(() => {
    if (!mercyAlert) return;
    const timer = setTimeout(onDismissMercyAlert, 4200);
    return () => clearTimeout(timer);
  }, [mercyAlert, onDismissMercyAlert]);

  useEffect(() => {
    if (!lastEventBatch || lastEventBatch.events.length === 0) return;

    const result = classifyGameEvents(lastEventBatch.events, view.viewer);
    for (const cue of result.sfx) {
      playSfx(cue);
    }
    setLastPlayedByViewer(result.playedByViewer);

    let impactTimer: ReturnType<typeof setTimeout> | undefined;
    let shakeTimer: ReturnType<typeof setTimeout> | undefined;
    let flightTimer: ReturnType<typeof setTimeout> | undefined;

    if (result.impact) {
      setImpactSignal({ ...result, id: lastEventBatch.id });
      impactTimer = setTimeout(() => setImpactSignal(null), 700);
      const shakeLevel = result.shakeIntensity;
      if (shakeLevel !== 0) {
        setShakeTrigger({
          id: lastEventBatch.id,
          intensity: shakeLevel,
        });
        shakeTimer = setTimeout(() => setShakeTrigger(null), 380);
      }
    }

    if (
      result.drawnCountForViewer > 0 &&
      deckRef.current &&
      handContainerRef.current
    ) {
      const fromRect = deckRef.current.getBoundingClientRect();
      const toRect = handContainerRef.current.getBoundingClientRect();
      setFlightBurst({
        id: lastEventBatch.id,
        count: result.drawnCountForViewer,
        fromX: fromRect.left + fromRect.width / 2,
        fromY: fromRect.top + fromRect.height / 2,
        toX: toRect.left + toRect.width / 2,
        toY: toRect.top + toRect.height / 2,
      });
      flightTimer = setTimeout(() => setFlightBurst(null), 650);
    }

    return () => {
      if (impactTimer) clearTimeout(impactTimer);
      if (shakeTimer) clearTimeout(shakeTimer);
      if (flightTimer) clearTimeout(flightTimer);
    };
  }, [lastEventBatch, view.viewer]);

  const toggleSfxMute = () => {
    const next = !sfxMuted;
    setSfxMuted(next);
    setMutedState(next);
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 639px)");
    const sync = () => setIsCompact(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const el = handContainerRef.current;
    if (!el) return;
    const updateWidth = () => {
      if (el.clientWidth > 0) {
        setHandWidth(el.clientWidth);
      }
    };
    updateWidth();
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(() => updateWidth());
      observer.observe(el);
      return () => observer.disconnect();
    }
    window.addEventListener("resize", updateWidth);
    return () => window.removeEventListener("resize", updateWidth);
  }, []);

  const handEntries = useMemo(() => {
    let localSeq = nextUidSeqRef.current;
    return reconcileHandKeys(
      prevHandEntriesRef.current,
      view.my_hand,
      () => `hand-${++localSeq}`
    );
  }, [view.my_hand]);

  useEffect(() => {
    prevHandEntriesRef.current = handEntries;
    nextUidSeqRef.current += view.my_hand.length;
  }, [handEntries, view.my_hand.length]);

  const prevUidSet = new Set(prevHandEntriesRef.current.map((e) => e.uid));
  const newUids = handEntries
    .filter((e) => !prevUidSet.has(e.uid))
    .map((e) => e.uid);
  const newCardOrdinalMap = new Map(newUids.map((uid, idx) => [uid, idx]));

  const isMyTurn = view.current_turn === view.viewer;
  const opponents = view.players.filter((p) => p.id !== view.viewer);
  const activeOpponents = opponents.filter((p) => !p.eliminated);
  const selfPlayer = view.players.find((p) => p.id === view.viewer);
  const currentTurnPlayerName =
    view.players.find((p) => p.id === view.current_turn)?.name ?? "Oponente";
  const alivePlayersCount = view.players.filter((p) => !p.eliminated).length;
  const playableCount =
    isMyTurn && view.phase.phase === "awaiting_play"
      ? view.my_hand.reduce(
          (acc, _, idx) => acc + (isPlayableCardIndex(validActions, idx) ? 1 : 0),
          0
        )
      : 0;

  const canDraw =
    isMyTurn && validActions.some((a) => a.type === "draw_card");
  const canAcceptPenalty =
    isMyTurn && validActions.some((a) => a.type === "accept_penalty");
  const canCallUno =
    isMyTurn && validActions.some((a) => a.type === "call_uno");
  const catchableTargets = isMyTurn
    ? validActions
        .filter(
          (a): a is Extract<UnoAction, { type: "catch_uno" }> =>
            a.type === "catch_uno"
        )
        .map((a) => {
          const p = view.players.find((seat) => seat.id === a.target);
          return { id: a.target, name: p?.name ?? `J${a.target + 1}` };
        })
    : [];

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

  const visibleDiscardStack =
    discardHistory.length > 0
      ? discardHistory
      : [{ card: view.top_card, seq: view.discard_pile_count }];
  const lowerDiscardCards = visibleDiscardStack.slice(0, -1);
  const topDiscardEntry = visibleDiscardStack[visibleDiscardStack.length - 1];
  const topPose = deterministicDiscardPose(
    topDiscardEntry.seq,
    cardSignature(view.top_card)
  );

  const hasTension = view.pending_draw > 0;
  const ringStroke = RING_STROKE[view.active_color];
  const pileCardSize = isCompact ? "sm" : "md";
  const fanCardSize = isCompact && handEntries.length > 7 ? "sm" : "md";
  const fanCardWidth =
    fanCardSize === "sm" ? 56 : isCompact ? 80 : 96;
  const needsHandScroll = handNeedsHorizontalScroll(
    handEntries.length,
    handWidth,
    fanCardWidth,
    isCompact
  );

  return (
    <div className="tabletop-felt safe-area-shell relative flex h-[100dvh] w-full flex-col justify-between overflow-hidden">
      {/* Controlled overhead active-color ambient light & stack-tension perimeter */}
      <div
        className="pointer-events-none fixed inset-0 transition-opacity duration-300"
        style={{
          background: `radial-gradient(circle 420px at 50% 46%, ${ACTIVE_COLOR_AURA[view.active_color]}, transparent 75%)`,
        }}
        aria-hidden="true"
      />
      {hasTension && (
        <div
          className="pointer-events-none fixed inset-0"
          style={{
            boxShadow: "inset 0 0 95px var(--aura-tension)",
          }}
          aria-hidden="true"
        />
      )}

      <motion.div
        animate={
          !reducedMotion && shakeTrigger
            ? shakeTrigger.intensity === 2
              ? {
                  x: [0, -7, 7, -5, 4, -2, 0],
                  y: [0, 3, -3, 2, -1, 0],
                }
              : {
                  x: [0, -4, 4, -2, 2, 0],
                  y: [0, 2, -2, 1, 0],
                }
            : { x: 0, y: 0 }
        }
        transition={{ duration: 0.34, ease: "easeOut" }}
        className="relative z-10 mx-auto flex h-full min-h-0 w-full max-w-[1440px] flex-col justify-between gap-2 px-2.5 py-2 sm:gap-3 sm:px-6 sm:py-3.5"
      >
        {/* Top Bar + Opponents */}
        <div className="flex shrink-0 flex-col gap-2 sm:gap-3">
          <div className="flex items-center justify-between gap-1.5 sm:gap-2">
            <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
              <span className="arcade-panel truncate rounded-xl px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-arcade-ink sm:px-3 sm:py-1.5 sm:text-[11px]">
                {mode === "offline" ? "Offline vs IA" : "Online"}
              </span>
              <span className="arcade-panel num-tabular rounded-xl px-2.5 py-1 text-[11px] font-bold text-arcade-inkMuted sm:px-3 sm:py-1.5 sm:text-xs">
                Mazo: <strong className="text-arcade-ink">{view.draw_pile_count}</strong>
              </span>
              <span className="arcade-panel num-tabular hidden rounded-xl px-3 py-1.5 text-xs font-bold text-arcade-inkMuted sm:inline-flex">
                Límite Mercy: <strong className="ml-1 text-arcade-ink">{view.mercy_limit}</strong>
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => setMobileFeedOpen(true)}
                aria-label="Ver historial de jugadas"
                className="arcade-panel inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-extrabold text-arcade-ink transition hover:border-arcade-bevelStrong lg:hidden"
              >
                <History className="h-3.5 w-3.5 text-uno-blue" />
                <span className="num-tabular">{feed.length}</span>
              </button>
              <button
                type="button"
                onClick={toggleSfxMute}
                aria-label={sfxMuted ? "Activar efectos de sonido" : "Silenciar efectos de sonido"}
                title={sfxMuted ? "Sonido silenciado" : "Sonido activo"}
                className="arcade-panel inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-extrabold text-arcade-ink transition hover:border-arcade-bevelStrong sm:px-3 sm:py-1.5"
              >
                {sfxMuted ? (
                  <VolumeX className="h-3.5 w-3.5 text-arcade-inkMuted" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5 text-uno-yellow" />
                )}
                <span className="hidden sm:inline">
                  {sfxMuted ? "Sin audio" : "Audio"}
                </span>
              </button>
              {onOpenRules && (
                <button
                  type="button"
                  onClick={onOpenRules}
                  aria-label="Reglas"
                  className="arcade-panel inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-extrabold text-arcade-ink transition hover:border-arcade-bevelStrong sm:px-3.5 sm:py-1.5"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Reglas</span>
                </button>
              )}
              <button
                type="button"
                onClick={onExit}
                aria-label="Salir"
                className="arcade-panel inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-extrabold text-arcade-ink transition hover:border-arcade-bevelStrong sm:px-3.5 sm:py-1.5"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Salir</span>
              </button>
            </div>
          </div>

          {mode === "online" && !wsConnected && (
            <div className="arcade-panel flex flex-wrap items-center justify-between gap-2 rounded-2xl border-uno-yellow px-4 py-2.5 text-xs text-arcade-ink">
              <span className="inline-flex items-center gap-2 font-semibold">
                <WifiOff className="h-4 w-4 text-uno-yellow" />
                Conexión perdida con el servidor. Un bot temporal cubrirá tu turno hasta que vuelvas.
              </span>
              {onReconnect && (
                <button
                  type="button"
                  onClick={() => void onReconnect()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-uno-yellow px-3.5 py-1.5 text-xs font-black text-[#1C1606] shadow-[0_3px_0_#B37D00] active:translate-y-[1px]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Reconectar
                </button>
              )}
            </div>
          )}

          {/* Opponents strip */}
          <div className="arcade-scroll flex flex-nowrap gap-3 overflow-x-auto pb-1 sm:flex-wrap sm:justify-center">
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

        {/* Mercy Rule KO Toast */}
        <AnimatePresence>
          {mercyAlert && (
            <motion.div
              key={mercyAlert.id}
              initial={{ opacity: 0, y: -14, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.96 }}
              transition={{ type: "spring", stiffness: 360, damping: 24 }}
              className="mx-auto flex items-center gap-3 rounded-2xl border-2 border-uno-red bg-[#261016] px-4 py-2.5 shadow-[0_6px_0_#090D11]"
            >
              <MercySkullIcon className="h-5 w-5 text-uno-red" />
              <p className="text-xs font-extrabold uppercase tracking-wide text-[#F6F4EC]">
                Mercy Rule: {mercyAlert.playerName} eliminado con{" "}
                <span className="num-tabular text-uno-yellow">
                  {mercyAlert.handSize}
                </span>{" "}
                cartas
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Center Tabletop Arena */}
        <div className="flex min-h-0 flex-1 items-stretch lg:items-center">
          <div className="grid h-full w-full grid-cols-1 items-stretch gap-2.5 lg:max-h-[380px] lg:min-h-[300px] lg:grid-cols-[minmax(320px,380px)_minmax(0,1fr)_minmax(270px,320px)] lg:gap-4">
            <div className="order-2 hidden min-h-0 min-w-0 lg:order-1 lg:block">
              <EventFeed items={feed} />
            </div>

            <div className="arcade-panel order-1 relative flex h-full min-h-0 min-w-0 flex-col items-center justify-between gap-2 overflow-hidden rounded-3xl px-3.5 py-3 sm:justify-center sm:gap-4 sm:p-6 lg:order-2">
              {/* Animated Directional Ring centered cleanly around piles */}
              <div
                className="pointer-events-none absolute inset-0 flex items-center justify-center"
                aria-hidden="true"
              >
                <motion.svg
                  viewBox="0 0 240 240"
                  animate={{ rotate: view.direction === "clockwise" ? 360 : -360 }}
                  transition={{ repeat: Infinity, duration: 18, ease: "linear" }}
                  className="h-60 w-60 opacity-30 sm:h-72 sm:w-72"
                >
                  <circle
                    cx="120"
                    cy="120"
                    r="102"
                    fill="none"
                    stroke={ringStroke}
                    strokeWidth="2.5"
                    strokeDasharray="16 14"
                  />
                  <path
                    d={
                      view.direction === "clockwise"
                        ? "M120 11l9 7-9 7V11Z"
                        : "M120 11l-9 7 9 7V11Z"
                    }
                    fill={ringStroke}
                  />
                  <path
                    d={
                      view.direction === "clockwise"
                        ? "M120 229l-9-7 9-7v14Z"
                        : "M120 229l9-7-9-7v14Z"
                    }
                    fill={ringStroke}
                  />
                </motion.svg>
              </div>

            {/* Active Color & Direction + Stacking Tension Header */}
            <div className="relative z-20 flex shrink-0 flex-col items-center gap-1.5 sm:gap-2">
              <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
                <span
                  className={[
                    "rounded-xl border-2 px-3 py-0.5 font-display text-[11px] font-black uppercase tracking-wider shadow-[0_3px_0_#090D11] sm:px-3.5 sm:py-1 sm:text-xs",
                    ACTIVE_COLOR_PILL[view.active_color],
                  ].join(" ")}
                >
                  Color: {COLOR_LABELS_ES[view.active_color]}
                </span>
                <span className="rounded-xl border border-arcade-bevel bg-arcade-panelInset px-2.5 py-0.5 text-[11px] font-bold text-arcade-inkMuted sm:px-3 sm:py-1 sm:text-xs">
                  {view.direction === "clockwise" ? "Sentido Horario" : "Antihorario"}
                </span>
              </div>

              <AnimatePresence>
                {view.pending_draw > 0 && (
                  <motion.div
                    initial={{ scale: 0.85, opacity: 0 }}
                    animate={{ scale: [1, 1.04, 1], opacity: 1 }}
                    exit={{ scale: 0.85, opacity: 0 }}
                    transition={{
                      scale: { repeat: Infinity, duration: 1.2 },
                      opacity: { duration: 0.15 },
                    }}
                    className="flex items-center gap-2 rounded-xl border-2 border-uno-red bg-[#281016] px-3 py-1 shadow-[0_3px_0_#090D11] sm:gap-2.5 sm:rounded-2xl sm:px-4 sm:py-2 sm:shadow-[0_4px_0_#090D11]"
                  >
                    <StackDangerIcon className="h-4 w-4 text-uno-red sm:h-5 sm:w-5" />
                    <div className="flex items-baseline gap-2">
                      <span className="num-tabular font-display text-sm font-black text-[#F6F4EC] sm:text-lg">
                        +{view.pending_draw}
                      </span>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-uno-yellow sm:text-[11px]">
                        Mínimo +{view.min_stack_value}
                      </span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Draw Deck & Organic Discard Stack */}
            <div className="relative z-10 flex shrink-0 items-center justify-center gap-6 py-0.5 sm:gap-10 sm:py-1">
              {/* Physical Stacked Draw Pile */}
              <div className="flex flex-col items-center gap-1 sm:gap-2">
                <motion.button
                  ref={deckRef}
                  type="button"
                  disabled={!canDraw}
                  onClick={() => void onAction({ type: "draw_card" })}
                  aria-label="Robar carta del mazo"
                  whileHover={
                    canDraw
                      ? {
                          y: -6,
                          scale: 1.04,
                          transition: { type: "spring", stiffness: 420, damping: 24 },
                        }
                      : undefined
                  }
                  whileTap={canDraw ? { y: -1, scale: 0.97 } : undefined}
                  className={[
                    "relative select-none",
                    canDraw ? "cursor-pointer" : "cursor-default opacity-80",
                  ].join(" ")}
                >
                  <div className="pointer-events-none absolute -left-1 top-1 opacity-75">
                    <UnoCardBack size={pileCardSize} />
                  </div>
                  <div className="pointer-events-none absolute left-1 -top-1 opacity-90">
                    <UnoCardBack size={pileCardSize} />
                  </div>
                  <div
                    className={[
                      "relative rounded-[14px]",
                      canDraw
                        ? "ring-2 ring-uno-yellow ring-offset-2 ring-offset-arcade-panel"
                        : "",
                    ].join(" ")}
                  >
                    <UnoCardBack size={pileCardSize} />
                  </div>
                </motion.button>
                <span className="num-tabular rounded-lg border border-arcade-bevel bg-arcade-panelInset px-2 py-0.5 text-[10px] font-extrabold text-arcade-inkMuted sm:px-2.5 sm:text-[11px]">
                  {canDraw ? "Robar hasta jugar" : `Mazo ${view.draw_pile_count}`}
                </span>
              </div>

              {/* Organic Discard Pile */}
              <div className="flex flex-col items-center gap-1 sm:gap-2">
                <div className="relative flex h-[84px] w-[58px] items-center justify-center sm:h-[138px] sm:w-[100px]">
                  {lowerDiscardCards.map((entry) => {
                    const pose = deterministicDiscardPose(
                      entry.seq,
                      cardSignature(entry.card)
                    );
                    return (
                      <div
                        key={`under-${entry.seq}`}
                        className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-85"
                        style={{
                          transform: `translate(${pose.offsetX}px, ${pose.offsetY}px) rotate(${pose.rotateDeg}deg)`,
                        }}
                      >
                        <UnoCard card={entry.card} size={pileCardSize} />
                      </div>
                    );
                  })}

                  {!reducedMotion && (
                    <motion.div
                      key={`pulse-${topDiscardEntry.seq}-${cardSignature(view.top_card)}`}
                      initial={{ scale: 0.72, opacity: 0.5 }}
                      animate={{ scale: 1.38, opacity: 0 }}
                      transition={{ duration: 0.42, ease: "easeOut" }}
                      style={{ borderColor: ringStroke }}
                      className="pointer-events-none absolute inset-0 rounded-2xl border-2"
                      aria-hidden="true"
                    />
                  )}

                  <motion.div
                    key={`top-${topDiscardEntry.seq}-${cardSignature(view.top_card)}`}
                    initial={
                      reducedMotion
                        ? { opacity: 0.6 }
                        : {
                            scale: 0.9,
                            x: lastPlayedByViewer ? -10 : 10,
                            y: isCompact
                              ? lastPlayedByViewer
                                ? 38
                                : -24
                              : lastPlayedByViewer
                                ? 96
                                : -78,
                            rotate: topPose.rotateDeg + (lastPlayedByViewer ? -10 : 8),
                          }
                    }
                    animate={{
                      opacity: 1,
                      scale: 1,
                      x: topPose.offsetX,
                      y: topPose.offsetY,
                      rotate: topPose.rotateDeg,
                    }}
                    transition={{
                      type: "spring",
                      stiffness: 390,
                      damping: 23,
                      mass: 0.85,
                    }}
                    className="relative z-10"
                  >
                    <UnoCard card={view.top_card} size={pileCardSize} />
                  </motion.div>
                </div>
                <span className="num-tabular rounded-lg border border-arcade-bevel bg-arcade-panelInset px-2 py-0.5 text-[10px] font-extrabold text-arcade-inkMuted sm:px-2.5 sm:text-[11px]">
                  Descarte: {view.discard_pile_count}
                </span>
              </div>
            </div>

            {/* 1-Line Mobile Event Ticker (tap to open full log) */}
            <button
              type="button"
              onClick={() => setMobileFeedOpen(true)}
              className="relative z-20 flex w-full items-center justify-between gap-2 rounded-xl border border-arcade-bevel bg-arcade-panelInset px-3 py-1 text-left text-[11px] text-arcade-inkMuted lg:hidden"
            >
              <span className="truncate font-semibold text-arcade-ink">
                {feed[0]?.text ?? "Partida iniciada — esperando jugada"}
              </span>
              <span className="shrink-0 font-display text-[10px] font-black uppercase text-uno-blue">
                Ver ({feed.length})
              </span>
            </button>

            {canAcceptPenalty && (
              <motion.button
                type="button"
                whileHover={{ y: -2 }}
                whileTap={{ y: 1 }}
                onClick={() => void onAction({ type: "accept_penalty" })}
                className="relative z-20 hidden w-full rounded-2xl bg-uno-red py-2.5 font-display text-xs font-black uppercase tracking-wide text-[#F6F4EC] shadow-[0_4px_0_#8F1120] transition hover:brightness-110 lg:block"
              >
                Aceptar castigo (+{view.pending_draw} cartas)
              </motion.button>
            )}
          </div>

          {/* Desktop Self Status + Turn Prompt */}
          <div className="order-3 hidden min-h-0 min-w-0 flex-col justify-between gap-3 lg:flex">
            {selfPlayer && (
              <PlayerBadge
                player={selfPlayer}
                isCurrentTurn={isMyTurn}
                isViewer
                mercyLimit={view.mercy_limit}
              />
            )}

            <div className="arcade-panel flex flex-1 flex-col justify-between gap-3 rounded-3xl p-4">
              <div
                className={[
                  "rounded-2xl border p-3.5 text-center",
                  isMyTurn
                    ? "border-uno-yellow bg-[#252010] text-arcade-ink"
                    : "border-arcade-bevel bg-arcade-panelInset text-arcade-inkMuted",
                ].join(" ")}
              >
                <p className="font-display text-xs font-black uppercase tracking-wider">
                  {isMyTurn
                    ? view.pending_draw > 0
                      ? `Apila +${view.min_stack_value} o acepta el castigo`
                      : "Es tu turno — Juega o roba una carta"
                    : `Turno de ${currentTurnPlayerName}`}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-arcade-bevel bg-arcade-panelInset px-3 py-2 text-center">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-arcade-inkMuted">
                    Jugables
                  </p>
                  <p className="num-tabular mt-0.5 font-display text-base font-black text-arcade-ink">
                    {isMyTurn ? playableCount : "—"}
                  </p>
                </div>
                <div className="rounded-xl border border-arcade-bevel bg-arcade-panelInset px-3 py-2 text-center">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-arcade-inkMuted">
                    En pie
                  </p>
                  <p className="num-tabular mt-0.5 font-display text-base font-black text-arcade-ink">
                    {alivePlayersCount}/{view.players.length}
                  </p>
                </div>
              </div>

              {canDraw && (
                <button
                  type="button"
                  onClick={() => void onAction({ type: "draw_card" })}
                  className="w-full rounded-2xl bg-uno-yellow py-2.5 font-display text-xs font-black uppercase tracking-wide text-[#1C1606] shadow-[0_3px_0_#B37D00] transition hover:brightness-105 active:translate-y-[1px]"
                >
                  Robar hasta poder jugar
                </button>
              )}

              {canCallUno && (
                <button
                  type="button"
                  onClick={() => void onAction({ type: "call_uno" })}
                  className="w-full rounded-2xl border-2 border-uno-yellow bg-[#D92638] py-2.5 font-display text-xs font-black uppercase tracking-wider text-[#F6F4EC] shadow-[0_4px_0_#8F1120] transition hover:brightness-110 active:translate-y-[1px]"
                >
                  ¡CANTAR UNO!
                </button>
              )}

              {catchableTargets.map((target) => (
                <button
                  key={target.id}
                  type="button"
                  onClick={() =>
                    void onAction({ type: "catch_uno", target: target.id })
                  }
                  className="w-full rounded-2xl border border-uno-red bg-[#281016] py-2 font-display text-[11px] font-black uppercase tracking-wide text-uno-yellow shadow-[0_3px_0_#090D11] transition hover:brightness-110 active:translate-y-[1px]"
                >
                  ¡Atrapar a {target.name} (+2)!
                </button>
              ))}

              {canAcceptPenalty && (
                <p className="rounded-xl border border-uno-red/60 bg-[#281016] px-3 py-2 text-center text-[11px] font-bold text-[#F6F4EC]">
                  Castigo activo (+{view.pending_draw}): apila o acéptalo en la mesa.
                </p>
              )}
            </div>

            {error && (
              <div className="rounded-2xl border border-uno-red bg-[#281016] px-3 py-2 text-xs font-semibold text-[#F6F4EC]">
                {error}
              </div>
            )}
          </div>
          </div>
        </div>

        {/* Mobile Inline Turn & Quick Action Strip (< lg) */}
        <div className="flex shrink-0 flex-col gap-1.5 lg:hidden">
          <div
            className={[
              "arcade-panel flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3 py-2",
              isMyTurn ? "border-uno-yellow bg-[#252010]" : "",
            ].join(" ")}
          >
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-[11px] font-black uppercase tracking-wide text-arcade-ink">
                {isMyTurn
                  ? view.pending_draw > 0
                    ? `Apila +${view.min_stack_value} o acepta`
                    : "Es tu turno — Juega o roba"
                  : `Turno de ${currentTurnPlayerName}`}
              </p>
              <p className="num-tabular text-[10px] font-semibold text-arcade-inkMuted">
                En pie {alivePlayersCount}/{view.players.length} · Tus cartas:{" "}
                <strong className="text-arcade-ink">{view.my_hand.length}</strong>/{view.mercy_limit}
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
              {canAcceptPenalty && (
                <button
                  type="button"
                  onClick={() => void onAction({ type: "accept_penalty" })}
                  className="rounded-xl bg-uno-red px-3 py-1.5 font-display text-[11px] font-black uppercase text-[#F6F4EC] shadow-[0_2px_0_#8F1120] active:translate-y-[1px]"
                >
                  Aceptar +{view.pending_draw}
                </button>
              )}
              {canDraw && (
                <button
                  type="button"
                  onClick={() => void onAction({ type: "draw_card" })}
                  className="rounded-xl bg-uno-yellow px-3 py-1.5 font-display text-[11px] font-black uppercase text-[#1C1606] shadow-[0_2px_0_#B37D00] active:translate-y-[1px]"
                >
                  Robar
                </button>
              )}
              {catchableTargets.slice(0, 1).map((target) => (
                <button
                  key={target.id}
                  type="button"
                  onClick={() =>
                    void onAction({ type: "catch_uno", target: target.id })
                  }
                  className="rounded-xl border border-uno-red bg-[#281016] px-2.5 py-1.5 font-display text-[10px] font-black uppercase text-uno-yellow active:translate-y-[1px]"
                >
                  ¡Atrapar {target.name}!
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-uno-red bg-[#281016] px-3 py-1.5 text-[11px] font-semibold text-[#F6F4EC]">
              {error}
            </div>
          )}
        </div>

        {/* Bottom Dynamic Fan Hand */}
        <section className="arcade-panel min-w-0 shrink-0 overflow-visible rounded-3xl px-2.5 pb-2 pt-1.5 sm:px-5 sm:pb-4 sm:pt-2.5">
          <div className="mb-0.5 flex flex-wrap items-center justify-between gap-1.5 px-1 sm:mb-1 sm:gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-arcade-inkMuted sm:text-xs">
              Tu Mano (<span className="num-tabular text-arcade-ink">{view.my_hand.length}</span> /{" "}
              <span className="num-tabular">{view.mercy_limit}</span>)
            </span>
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              {canCallUno && (
                <button
                  type="button"
                  onClick={() => void onAction({ type: "call_uno" })}
                  className="rounded-lg border border-uno-yellow bg-[#D92638] px-3 py-0.5 font-display text-[11px] font-black uppercase tracking-wider text-[#F6F4EC] shadow-[0_2px_0_#8F1120] transition hover:brightness-110 active:translate-y-[1px]"
                >
                  ¡CANTAR UNO!
                </button>
              )}
              {selfPlayer?.called_uno && view.my_hand.length === 1 && (
                <span className="rounded-lg border border-uno-yellow bg-[#252010] px-2.5 py-0.5 font-display text-[11px] font-black uppercase tracking-wider text-uno-yellow">
                  ¡UNO cantado!
                </span>
              )}
              {isMyTurn && view.phase.phase === "awaiting_play" && (
                <span
                  className={[
                    "rounded-lg border px-2 py-0.5 text-[10px] font-extrabold sm:px-2.5 sm:text-[11px]",
                    playableCount > 0
                      ? "border-uno-green/70 bg-[#12261C] text-[#9EE6B8]"
                      : "border-uno-yellow/70 bg-[#252010] text-uno-yellow",
                  ].join(" ")}
                >
                  {playableCount > 0
                    ? `${playableCount} jugable${playableCount === 1 ? "" : "s"}`
                    : "Roba del mazo"}
                </span>
              )}
              {view.my_hand.length >= view.mercy_limit - 5 && (
                <span className="inline-flex items-center gap-1 rounded-lg border border-uno-red bg-[#281016] px-2 py-0.5 text-[10px] font-black text-[#F6F4EC] sm:gap-1.5 sm:px-2.5 sm:text-[11px]">
                  <MercySkullIcon className="h-3.5 w-3.5 text-uno-red" />
                  <span className="hidden sm:inline">¡Cuidado con la Mercy Rule ({view.mercy_limit})!</span>
                  <span className="sm:hidden">Peligro {view.mercy_limit}</span>
                </span>
              )}
            </div>
          </div>

          <div
            ref={handContainerRef}
            className={
              needsHandScroll
                ? "hand-scroll w-full overflow-x-auto overflow-y-hidden pb-3 pt-4 sm:pb-7 sm:pt-8"
                : "w-full overflow-visible pb-3 pt-4 sm:pb-7 sm:pt-8"
            }
          >
            <div className="mx-auto flex w-max items-end px-4">
              {handEntries.map((entry, idx) => {
                const playable =
                  isMyTurn &&
                  view.phase.phase === "awaiting_play" &&
                  isPlayableCardIndex(validActions, idx);
                const pose = computeResponsiveFanLayout(
                  idx,
                  handEntries.length,
                  handWidth,
                  fanCardWidth,
                  isCompact
                );

                const newOrdinal = newCardOrdinalMap.get(entry.uid);
                const enterDelay =
                  !reducedMotion && newOrdinal !== undefined
                    ? computeDrawStaggerDelay(newOrdinal, newUids.length)
                    : 0;

                return (
                  <motion.div
                    key={entry.uid}
                    layout="position"
                    initial={
                      reducedMotion
                        ? { opacity: 0 }
                        : { opacity: 0, y: -44, scale: 0.84 }
                    }
                    animate={{
                      opacity: 1,
                      rotate: pose.rotateDeg,
                      y: playable ? pose.translateY - 10 : pose.translateY,
                      scale: 1,
                    }}
                    transition={{
                      y: { type: "spring", stiffness: 360, damping: 26, delay: enterDelay },
                      scale: { type: "spring", stiffness: 360, damping: 26, delay: enterDelay },
                      opacity: { duration: 0.18, delay: enterDelay },
                      rotate: { type: "spring", stiffness: 360, damping: 26 },
                    }}
                    style={{
                      marginLeft: `${pose.marginLeftPx}px`,
                      zIndex: playable ? 40 + pose.zIndex : pose.zIndex,
                    }}
                    className="relative shrink-0 origin-bottom hover:!z-50"
                  >
                    <UnoCard
                      card={entry.card}
                      size={fanCardSize}
                      playable={playable}
                      dimmed={isMyTurn && !playable}
                      onClick={() => handleCardClick(idx)}
                    />
                  </motion.div>
                );
              })}
            </div>
          </div>
        </section>
      </motion.div>

      <TableJuiceOverlay
        impactSignal={impactSignal}
        flightBurst={flightBurst}
      />

      {/* Mobile Feed Drawer Modal (< lg) */}
      {mobileFeedOpen && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-[#06090D]/80 p-3 lg:hidden"
          onClick={() => setMobileFeedOpen(false)}
        >
          <div
            className="arcade-panel flex max-h-[70dvh] w-full max-w-md flex-col gap-3 rounded-3xl p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="font-display text-sm font-black uppercase tracking-wide text-arcade-ink">
                Últimas Jugadas ({feed.length})
              </span>
              <button
                type="button"
                onClick={() => setMobileFeedOpen(false)}
                aria-label="Cerrar historial"
                className="rounded-xl border border-arcade-bevel bg-arcade-panelInset p-1.5 text-arcade-inkMuted hover:text-arcade-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-hidden">
              <EventFeed items={feed} />
            </div>
          </div>
        </div>
      )}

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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#06090D]/88 p-4">
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 340, damping: 24 }}
            className="arcade-panel w-full max-w-md rounded-3xl border-uno-yellow p-7 text-center"
          >
            <TrophyCrestIcon className="mx-auto h-14 w-14" />
            <h2 className="mt-3 font-display text-2xl font-black text-arcade-ink">
              ¡{winnerBanner.winnerName} ganó!
            </h2>
            <p className="mt-1 text-sm text-arcade-inkMuted">{winnerBanner.reason}</p>
            <div className="mt-6 flex flex-col gap-3">
              {onRematch && isHost && (
                <button
                  type="button"
                  onClick={onRematch}
                  disabled={mode === "online" && !wsConnected}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-uno-green py-3.5 font-display text-sm font-black uppercase tracking-wide text-[#F6F4EC] shadow-[0_4px_0_#125E32] transition hover:brightness-110 active:translate-y-[2px] disabled:opacity-50"
                >
                  <RefreshCw className="h-4 w-4" />
                  Revancha
                </button>
              )}
              {mode === "online" && !isHost && (
                <p className="rounded-xl border border-arcade-bevel bg-arcade-panelInset px-3 py-2 text-xs text-arcade-inkMuted">
                  Esperando a que el anfitrión inicie la revancha...
                </p>
              )}
              <button
                type="button"
                onClick={onExit}
                className="w-full rounded-2xl bg-uno-red py-3.5 font-display text-sm font-black uppercase tracking-wide text-[#F6F4EC] shadow-[0_4px_0_#8F1120] transition hover:brightness-110 active:translate-y-[2px]"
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
