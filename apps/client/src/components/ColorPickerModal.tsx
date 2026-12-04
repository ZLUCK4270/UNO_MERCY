import { AnimatePresence, motion } from "framer-motion";
import { COLOR_LABELS_ES, type Color } from "../types/game";
import { ColorWheelIcon } from "./card/CardSymbols";

interface ColorPickerModalProps {
  open: boolean;
  isRoulette?: boolean;
  onSelect: (color: Color) => void;
  onCancel?: () => void;
}

interface WedgeSpec {
  color: Color;
  path: string;
  fill: string;
  hoverFill: string;
  labelX: number;
  labelY: number;
  textColor: string;
}

const WEDGES: WedgeSpec[] = [
  {
    color: "red",
    path: "M 120 120 L 120 16 A 104 104 0 0 1 224 120 Z",
    fill: "#D92638",
    hoverFill: "#EC4B5B",
    labelX: 164,
    labelY: 78,
    textColor: "#F6F4EC",
  },
  {
    color: "blue",
    path: "M 120 120 L 224 120 A 104 104 0 0 1 120 224 Z",
    fill: "#1868B7",
    hoverFill: "#3787D6",
    labelX: 164,
    labelY: 166,
    textColor: "#F6F4EC",
  },
  {
    color: "green",
    path: "M 120 120 L 120 224 A 104 104 0 0 1 16 120 Z",
    fill: "#229A54",
    hoverFill: "#37B86C",
    labelX: 76,
    labelY: 166,
    textColor: "#F6F4EC",
  },
  {
    color: "yellow",
    path: "M 120 120 L 16 120 A 104 104 0 0 1 120 16 Z",
    fill: "#F2B705",
    hoverFill: "#FFD042",
    labelX: 76,
    labelY: 78,
    textColor: "#1C1606",
  },
];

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
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#06090D]/88 p-4"
        >
          <motion.div
            initial={{ scale: 0.9, y: 18 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.92, y: 14 }}
            transition={{ type: "spring", stiffness: 360, damping: 26 }}
            className="arcade-panel w-full max-w-sm rounded-3xl p-6"
          >
            <div className="flex items-center justify-center gap-2">
              <ColorWheelIcon className="h-6 w-6" />
              <h3 className="font-display text-xl font-black tracking-tight text-arcade-ink">
                {isRoulette ? "Ruleta de Color" : "Elige el Nuevo Color"}
              </h3>
            </div>
            <p className="mt-1.5 text-center text-xs leading-relaxed text-arcade-inkMuted">
              {isRoulette
                ? "Robarás cartas automáticamente hasta sacar una del color elegido (los comodines no cuentan)."
                : "Toca un cuadrante de la rueda para definir el color activo."}
            </p>

            {/* Interactive SVG Radial Color Wheel */}
            <div className="mt-5 flex justify-center">
              <svg
                viewBox="0 0 240 240"
                className="h-56 w-56 drop-shadow-[0_8px_0_rgba(7,9,13,0.75)]"
                role="group"
                aria-label="Selector radial de color"
              >
                <circle
                  cx="120"
                  cy="120"
                  r="112"
                  fill="#0C1116"
                  stroke="#3B4A5A"
                  strokeWidth="3"
                />

                {WEDGES.map((wedge) => (
                  <motion.g
                    key={wedge.color}
                    role="button"
                    tabIndex={0}
                    aria-label={COLOR_LABELS_ES[wedge.color]}
                    onClick={() => onSelect(wedge.color)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelect(wedge.color);
                      }
                    }}
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.97 }}
                    style={{ transformOrigin: "120px 120px" }}
                    className="cursor-pointer outline-none focus-visible:brightness-110"
                  >
                    <path
                      d={wedge.path}
                      fill={wedge.fill}
                      stroke="#F6F4EC"
                      strokeWidth="3.5"
                      strokeLinejoin="round"
                    />
                    <text
                      x={wedge.labelX}
                      y={wedge.labelY}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill={wedge.textColor}
                      fontFamily="Rubik, Arial Black, sans-serif"
                      fontWeight="900"
                      fontSize="13"
                      className="pointer-events-none select-none uppercase"
                    >
                      {COLOR_LABELS_ES[wedge.color]}
                    </text>
                  </motion.g>
                ))}

                {/* Center metallic arcade hub */}
                <circle
                  cx="120"
                  cy="120"
                  r="30"
                  fill="#15161D"
                  stroke="#F6F4EC"
                  strokeWidth="3.5"
                />
                <circle
                  cx="120"
                  cy="120"
                  r="22"
                  fill="none"
                  stroke={isRoulette ? "#E62E45" : "#C7CDD8"}
                  strokeWidth="2"
                />
                <text
                  x="120"
                  y="121"
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill="#F6F4EC"
                  fontFamily="Rubik, Arial Black, sans-serif"
                  fontWeight="900"
                  fontSize="10"
                  letterSpacing="0.8"
                >
                  {isRoulette ? "SPIN" : "WILD"}
                </text>
              </svg>
            </div>

            {onCancel && !isRoulette && (
              <button
                type="button"
                onClick={onCancel}
                className="mt-5 w-full rounded-xl border border-arcade-bevel bg-arcade-panelInset py-2.5 text-xs font-bold text-arcade-inkMuted transition hover:border-arcade-bevelStrong hover:text-arcade-ink"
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
