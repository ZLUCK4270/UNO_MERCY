import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";

interface RulesModalProps {
  open: boolean;
  onClose: () => void;
}

const RULES = [
  {
    title: "1. Mercy Rule (Límite de 25 cartas)",
    desc: "Si un jugador alcanza 25 o más cartas queda eliminado al instante. Gana quien vacíe su mano o el último en pie.",
  },
  {
    title: "2. Apilamiento Estricto (+2, +4, +6, +10)",
    desc: "Solo puedes apilar una carta de robo de igual o mayor valor que la última lanzada. No se juegan varias cartas por turno.",
  },
  {
    title: "3. Regla del 7 y 0",
    desc: "Jugar un 7 obliga a intercambiar mano con un rival elegido. Jugar un 0 rota todas las manos en el sentido de juego.",
  },
  {
    title: "4. Cartas Especiales No Mercy",
    desc: "Skip Everyone te da otro turno inmediato; Discard All descarta todas tus cartas de ese color; Wild Reverse +4 rebota a ti en 2 jugadores salvo apilar; Wild Color Roulette obliga al siguiente a elegir color y robar hasta encontrarlo.",
  },
  {
    title: "5. Baraja Oficial de 168 Cartas",
    desc: "144 cartas de color (incluye +4 de color) + 24 comodines letales.",
  },
];

export function RulesModal({ open, onClose }: RulesModalProps) {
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
            initial={{ scale: 0.94, y: 12 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.94, y: 12 }}
            className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-slate-700 bg-slate-900 p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-white">
                Reglas Estrictas — UNO Show &apos;Em No Mercy
              </h3>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 flex flex-col gap-3">
              {RULES.map((rule) => (
                <div
                  key={rule.title}
                  className="rounded-2xl border border-slate-800 bg-slate-950/70 p-3.5"
                >
                  <h4 className="text-sm font-bold text-rose-400">{rule.title}</h4>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">
                    {rule.desc}
                  </p>
                </div>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
