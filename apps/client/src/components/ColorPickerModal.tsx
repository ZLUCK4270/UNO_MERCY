import { AnimatePresence, motion } from "framer-motion";
import { ALL_COLORS, COLOR_LABELS_ES, type Color } from "../types/game";

interface ColorPickerModalProps {
  open: boolean;
  isRoulette?: boolean;
  onSelect: (color: Color) => void;
  onCancel?: () => void;
}

const BUTTON_COLORS: Record<Color, string> = {
  red: "from-rose-500 to-red-700 hover:from-rose-400 hover:to-red-600 text-white",
  yellow: "from-amber-300 to-yellow-500 hover:from-amber-200 hover:to-yellow-400 text-slate-950",
  green: "from-emerald-400 to-teal-700 hover:from-emerald-300 hover:to-teal-600 text-white",
  blue: "from-sky-500 to-indigo-700 hover:from-sky-400 hover:to-indigo-600 text-white",
};

export function ColorPickerModal({
  open,
  isRoulette = false,
  onSelect,
  onCancel,
}: ColorPickerModalProps) {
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
            className="w-full max-w-sm rounded-3xl border border-slate-700 bg-slate-900 p-6 shadow-2xl"
          >
            <h3 className="text-center text-lg font-extrabold text-white">
              {isRoulette ? "🎰 Ruleta de Color" : "🎨 Elige el Nuevo Color"}
            </h3>
            <p className="mt-1 text-center text-xs text-slate-300">
              {isRoulette
                ? "Robarás cartas automáticamente hasta sacar una del color elegido (los comodines no cuentan)."
                : "Selecciona el color activo para continuar la partida."}
            </p>

            <div className="mt-5 grid grid-cols-2 gap-3">
              {ALL_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => onSelect(color)}
                  className={[
                    "rounded-2xl bg-gradient-to-br py-4 text-sm font-black uppercase tracking-wider shadow-lg transition-transform active:scale-95",
                    BUTTON_COLORS[color],
                  ].join(" ")}
                >
                  {COLOR_LABELS_ES[color]}
                </button>
              ))}
            </div>

            {onCancel && !isRoulette && (
              <button
                type="button"
                onClick={onCancel}
                className="mt-4 w-full rounded-xl border border-slate-700 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
              >
                Cancelar
              </button>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
