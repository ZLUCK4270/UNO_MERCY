import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeftRight } from "lucide-react";
import type { PublicPlayerInfo } from "../types/game";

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
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <motion.div
            initial={{ scale: 0.9, y: 16 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.9, y: 16 }}
            className="w-full max-w-md rounded-3xl border border-slate-700 bg-slate-900 p-6 shadow-2xl"
          >
            <div className="flex items-center justify-center gap-2 text-amber-300">
              <ArrowLeftRight className="h-5 w-5" />
              <h3 className="text-lg font-extrabold text-white">
                ¡Regla del 7! Intercambia tu mano
              </h3>
            </div>
            <p className="mt-1 text-center text-xs text-slate-300">
              Elige a un jugador activo para intercambiar todas sus cartas con las tuyas.
            </p>

            <div className="mt-5 flex flex-col gap-2.5">
              {opponents.map((opp) => (
                <button
                  key={opp.id}
                  type="button"
                  onClick={() => onSelect(opp.id)}
                  className="flex items-center justify-between rounded-2xl border border-slate-700 bg-slate-800/80 px-4 py-3 text-left transition hover:border-amber-400 hover:bg-slate-800"
                >
                  <div>
                    <p className="text-sm font-bold text-white">{opp.name}</p>
                    <p className="text-xs text-slate-400">
                      {opp.kind.type === "bot" ? "Bot IA" : "Jugador"}
                    </p>
                  </div>
                  <span className="rounded-full bg-slate-900 px-3 py-1 text-xs font-extrabold text-amber-300">
                    {opp.card_count} cartas
                  </span>
                </button>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
