import { AnimatePresence, motion } from "framer-motion";
import type { PublicPlayerInfo } from "../types/game";
import { SwapHandsIcon } from "./card/CardSymbols";
import { UnoCardBack } from "./UnoCard";

interface SwapTargetModalProps {
  open: boolean;
  opponents: PublicPlayerInfo[];
  onSelect: (targetId: number) => void;
}

export function SwapTargetModal({
  open,
  opponents,
  onSelect,
}: SwapTargetModalProps) {
  const minCards = opponents.reduce(
    (min, opp) => Math.min(min, opp.card_count),
    Number.POSITIVE_INFINITY
  );

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#06090D]/88 p-4"
        >
          <motion.div
            initial={{ scale: 0.9, y: 18 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.92, y: 14 }}
            transition={{ type: "spring", stiffness: 360, damping: 26 }}
            className="arcade-panel w-full max-w-md rounded-3xl p-6"
          >
            <div className="flex items-center justify-center gap-2 text-uno-yellow">
              <SwapHandsIcon className="h-5 w-5" />
              <h3 className="font-display text-lg font-black tracking-tight text-arcade-ink">
                Regla del 7: Intercambia tu mano
              </h3>
            </div>
            <p className="mt-1 text-center text-xs text-arcade-inkMuted">
              Elige a un rival activo para intercambiar todas tus cartas con las suyas.
            </p>

            <div className="mt-5 flex flex-col gap-2.5">
              {opponents.map((opp) => {
                const isSmallest = opp.card_count === minCards;
                const miniCards = Math.min(4, Math.max(1, opp.card_count));
                return (
                  <motion.button
                    key={opp.id}
                    type="button"
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => onSelect(opp.id)}
                    className={[
                      "flex items-center justify-between rounded-2xl border px-4 py-3 text-left transition",
                      isSmallest
                        ? "border-uno-yellow bg-arcade-panelRaised shadow-[0_3px_0_#090D11]"
                        : "border-arcade-bevel bg-arcade-panelInset hover:border-arcade-bevelStrong",
                    ].join(" ")}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-extrabold text-arcade-ink">
                          {opp.name}
                        </p>
                        {isSmallest && (
                          <span className="rounded-md bg-uno-yellow px-1.5 py-0.5 text-[10px] font-black uppercase text-[#1C1606]">
                            Menor mano
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-arcade-inkMuted">
                        {opp.kind.type === "bot" ? "Bot IA" : "Jugador"}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="flex items-center pl-2" aria-hidden="true">
                        {Array.from({ length: miniCards }).map((_, i) => (
                          <div
                            key={i}
                            className={i > 0 ? "-ml-4" : ""}
                            style={{ transform: `rotate(${(i - 1) * 5}deg)` }}
                          >
                            <UnoCardBack size="xs" />
                          </div>
                        ))}
                      </div>
                      <span className="num-tabular rounded-lg border border-arcade-bevel bg-arcade-panel px-2.5 py-1 text-xs font-extrabold text-uno-yellow">
                        {opp.card_count}
                      </span>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
