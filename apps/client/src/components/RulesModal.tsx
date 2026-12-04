import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";

interface RulesModalProps {
  open: boolean;
  onClose: () => void;
}

const RULES = [
  {
    badge: "25",
    accent: "border-uno-red text-uno-red",
    title: "Mercy Rule (Límite de 25 cartas)",
    desc: "Si un jugador alcanza 25 o más cartas queda eliminado al instante. Gana quien vacíe su mano o el último en pie.",
  },
  {
    badge: "+10",
    accent: "border-uno-blue text-uno-blue",
    title: "Apilamiento Estricto (+2, +4, +6, +10)",
    desc: "Solo puedes apilar una carta de robo de igual o mayor valor que la última lanzada. No se juegan varias cartas por turno.",
  },
  {
    badge: "7/0",
    accent: "border-uno-yellow text-uno-yellow",
    title: "Regla del 7 y 0",
    desc: "Jugar un 7 obliga a intercambiar mano con un rival elegido. Jugar un 0 rota todas las manos en el sentido de juego.",
  },
  {
    badge: "NM",
    accent: "border-uno-green text-uno-green",
    title: "Cartas Especiales No Mercy",
    desc: "Skip Everyone te da otro turno inmediato; Discard All descarta todas tus cartas de ese color; Wild Reverse +4 rebota a ti en 2 jugadores salvo apilar; Wild Color Roulette obliga al siguiente a elegir color y robar hasta encontrarlo.",
  },
  {
    badge: "+∞",
    accent: "border-uno-blue text-uno-blue",
    title: "Robar hasta poder jugar (Regla Oficial)",
    desc: "Si no tienes carta jugable en tu turno, robas del mazo sin parar hasta encontrar una que sí sirva y la juegas de inmediato.",
  },
  {
    badge: "UNO",
    accent: "border-uno-yellow text-uno-yellow",
    title: "Cantar ¡UNO! o ser atrapado (+2)",
    desc: "Canta ¡UNO! antes de quedarte con 1 carta. Si olvidas cantarlo y un rival te atrapa antes de su jugada, robas 2 cartas.",
  },
  {
    badge: "168",
    accent: "border-[#C7CDD8] text-[#C7CDD8]",
    title: "Baraja Oficial de 168 Cartas",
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
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#06090D]/88 p-4"
        >
          <motion.div
            initial={{ scale: 0.94, y: 12 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.94, y: 12 }}
            transition={{ type: "spring", stiffness: 360, damping: 28 }}
            className="arcade-panel arcade-scroll max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-3xl p-6"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-black text-arcade-ink">
                Reglas Estrictas — UNO Show &apos;Em No Mercy
              </h3>
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar reglas"
                className="rounded-xl border border-arcade-bevel bg-arcade-panelInset p-1.5 text-arcade-inkMuted hover:border-arcade-bevelStrong hover:text-arcade-ink"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 flex flex-col gap-3">
              {RULES.map((rule) => (
                <div
                  key={rule.title}
                  className="flex items-start gap-3 rounded-2xl border border-arcade-bevel bg-arcade-panelInset p-3.5"
                >
                  <span
                    className={[
                      "num-tabular flex h-8 w-9 shrink-0 items-center justify-center rounded-lg border bg-arcade-panel font-display text-xs font-black",
                      rule.accent,
                    ].join(" ")}
                  >
                    {rule.badge}
                  </span>
                  <div>
                    <h4 className="text-sm font-extrabold text-arcade-ink">
                      {rule.title}
                    </h4>
                    <p className="mt-1 text-xs leading-relaxed text-arcade-inkMuted">
                      {rule.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
