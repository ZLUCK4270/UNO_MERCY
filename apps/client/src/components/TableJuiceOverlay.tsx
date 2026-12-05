import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { GameFeelResult } from "../utils/gameFeel";
import { UnoCardBack } from "./UnoCard";
import { MercySkullIcon, StackDangerIcon } from "./card/CardSymbols";

export interface ImpactSignal extends GameFeelResult {
  id: number;
}

export interface FlightBurst {
  id: number;
  count: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}

interface TableJuiceOverlayProps {
  impactSignal: ImpactSignal | null;
  flightBurst: FlightBurst | null;
}

const FLASH_STYLES = {
  red: "radial-gradient(circle at 50% 45%, rgba(217, 38, 56, 0.22), rgba(217, 38, 56, 0.42) 88%)",
  yellow:
    "radial-gradient(circle at 50% 45%, rgba(242, 183, 5, 0.16), rgba(242, 183, 5, 0.34) 88%)",
  obsidian:
    "radial-gradient(circle at 50% 45%, rgba(217, 38, 56, 0.18), rgba(15, 17, 25, 0.56) 90%)",
} as const;

const CREST_STYLES = {
  red: "border-uno-red bg-[#281016] text-[#F6F4EC]",
  yellow: "border-uno-yellow bg-[#251E09] text-uno-yellow",
  obsidian: "border-[#EC4B5B] bg-[#15161D] text-[#F6F4EC]",
} as const;

export function TableJuiceOverlay({
  impactSignal,
  flightBurst,
}: TableJuiceOverlayProps) {
  const reducedMotion = useReducedMotion();
  const visibleFlights = flightBurst ? Math.min(flightBurst.count, 6) : 0;

  return (
    <>
      {/* Controlled perimeter impact flash + center arcade crest */}
      <AnimatePresence>
        {impactSignal && impactSignal.label && (
          <motion.div
            key={`flash-${impactSignal.id}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: reducedMotion ? [0, 0.55, 0] : [0, 0.85, 0] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.48, ease: "easeOut" }}
            style={{ background: FLASH_STYLES[impactSignal.accent] }}
            className="pointer-events-none fixed inset-0 z-40"
            aria-hidden="true"
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {impactSignal && impactSignal.label && (
          <div
            key={`crest-wrap-${impactSignal.id}`}
            className="pointer-events-none fixed inset-x-0 top-20 z-50 flex justify-center px-4"
            aria-hidden="true"
          >
            <motion.div
              initial={
                reducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.68, y: 12 }
              }
              animate={
                reducedMotion
                  ? { opacity: 1 }
                  : { opacity: 1, scale: 1, y: 0 }
              }
              exit={
                reducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.88, y: -12 }
              }
              transition={{ type: "spring", stiffness: 420, damping: 24 }}
              className={[
                "inline-flex items-center gap-2.5 rounded-2xl border-2 px-5 py-2.5 font-display text-lg font-black uppercase tracking-wider shadow-[0_6px_0_#090D11]",
                CREST_STYLES[impactSignal.accent],
              ].join(" ")}
            >
              {impactSignal.impact === "mercy_ko" ? (
                <MercySkullIcon className="h-5 w-5 text-uno-red" />
              ) : (
                <StackDangerIcon className="h-5 w-5 text-uno-yellow" />
              )}
              <span className="num-tabular">{impactSignal.label}</span>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* GPU-accelerated staggered card flight from draw deck to player's hand */}
      {!reducedMotion && flightBurst && visibleFlights > 0 && (
        <div
          key={`flight-${flightBurst.id}`}
          className="pointer-events-none fixed inset-0 z-40 overflow-hidden"
          aria-hidden="true"
        >
          {Array.from({ length: visibleFlights }).map((_, idx) => {
            const spreadOffset = (idx - (visibleFlights - 1) / 2) * 14;
            return (
              <motion.div
                key={idx}
                initial={{
                  x: flightBurst.fromX - 28,
                  y: flightBurst.fromY - 40,
                  scale: 0.88,
                  rotate: -6 + idx * 3,
                  opacity: 0.96,
                }}
                animate={{
                  x: flightBurst.toX - 28 + spreadOffset,
                  y: flightBurst.toY - 40,
                  scale: 0.96,
                  rotate: spreadOffset * 0.35,
                  opacity: [0.96, 1, 0],
                }}
                transition={{
                  delay: idx * 0.055,
                  duration: 0.34,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="fixed left-0 top-0 will-change-transform"
              >
                <UnoCardBack size="sm" />
              </motion.div>
            );
          })}
        </div>
      )}
    </>
  );
}
