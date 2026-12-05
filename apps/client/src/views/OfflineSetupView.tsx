import { useState } from "react";
import { ArrowLeft, Bot, Globe, Play, User } from "lucide-react";
import { isTauriRuntime } from "../transport/GameTransport";
import type { BotDifficulty } from "../types/game";

interface OfflineSetupViewProps {
  playerName: string;
  onBack: () => void;
  onStartMatch: (botCount: number, difficulty: BotDifficulty) => Promise<void>;
  error: string | null;
}

const DIFFICULTIES: {
  id: BotDifficulty;
  title: string;
  desc: string;
  accent: string;
}[] = [
  {
    id: "easy",
    title: "Fácil",
    desc: "Bots relajados. Ideal para aprender las cartas especiales.",
    accent: "border-uno-green bg-[#10261A]",
  },
  {
    id: "normal",
    title: "Normal",
    desc: "Bots tácticos: buscan colores fuertes y atacan al líder.",
    accent: "border-uno-yellow bg-[#251E09]",
  },
  {
    id: "hard",
    title: "No Mercy",
    desc: "IA agresiva: evita rebotes +4, optimiza Ruleta y protege manos cortas.",
    accent: "border-uno-red bg-[#281016]",
  },
  {
    id: "ruthless",
    title: "Despiadado",
    desc: "IA posicional sin piedad: caza eliminaciones Mercy, encadena combos y castiga cualquier descuido.",
    accent: "border-[#EC4B5B] bg-[#180E14]",
  },
];

export function OfflineSetupView({
  playerName,
  onBack,
  onStartMatch,
  error,
}: OfflineSetupViewProps) {
  const [botCount, setBotCount] = useState(3);
  const [difficulty, setDifficulty] = useState<BotDifficulty>("normal");
  const [starting, setStarting] = useState(false);

  const inTauri = isTauriRuntime();

  const handleStart = async () => {
    setStarting(true);
    try {
      await onStartMatch(botCount, difficulty);
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="tabletop-felt safe-area-shell min-h-screen w-full">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-3.5 py-4 sm:gap-5 sm:px-4 sm:py-10">
        <button
          type="button"
          onClick={onBack}
          className="arcade-panel inline-flex w-fit items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-extrabold text-arcade-ink transition hover:border-arcade-bevelStrong"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver al Hub
        </button>

        <div className="arcade-panel rounded-3xl p-4 sm:p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-uno-green/60 bg-[#10261A] text-uno-green">
              <Bot className="h-6 w-6" />
            </div>
            <div>
              <h2 className="font-display text-xl font-black text-arcade-ink">
                {inTauri
                  ? "Modo Offline — Contra Bots Locales"
                  : "Jugar Contra Bots"}
              </h2>
              <p className="text-xs text-arcade-inkMuted">
                Jugador:{" "}
                <strong className="text-arcade-ink">
                  {playerName || "Jugador"}
                </strong>{" "}
                ·{" "}
                {inTauri
                  ? "Motor Rust local sin internet"
                  : "Sala privada instantánea en servidor"}
              </p>
            </div>
          </div>

          {!inTauri && (
            <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-arcade-bevel bg-arcade-panelInset p-3.5 text-xs text-arcade-inkMuted">
              <Globe className="mt-0.5 h-4 w-4 shrink-0 text-uno-green" />
              <div>
                Estás jugando desde la web: tu partida contra bots corre al
                instante en una sala privada del servidor. Si instalas la app de
                PC o Android, también podrás jugar 100% sin conexión.
              </div>
            </div>
          )}

          {/* Bot count */}
          <div className="mt-6">
            <label className="text-xs font-extrabold uppercase tracking-wider text-arcade-inkMuted">
              Cantidad de Bots (<span className="num-tabular">{botCount}</span> bots ·{" "}
              <span className="num-tabular">{botCount + 1}</span> jugadores en mesa)
            </label>
            <div className="mt-2.5 grid grid-cols-5 gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setBotCount(n)}
                  className={[
                    "num-tabular rounded-2xl border py-3 font-display text-sm font-black transition",
                    botCount === n
                      ? "border-uno-green bg-[#10261A] text-uno-green shadow-[0_3px_0_#090D11]"
                      : "border-arcade-bevel bg-arcade-panelInset text-arcade-inkMuted hover:border-arcade-bevelStrong hover:text-arcade-ink",
                  ].join(" ")}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          {/* Difficulty */}
          <div className="mt-6">
            <label className="text-xs font-extrabold uppercase tracking-wider text-arcade-inkMuted">
              Nivel de Inteligencia Artificial
            </label>
            <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
              {DIFFICULTIES.map((diff) => {
                const selected = difficulty === diff.id;
                return (
                  <button
                    key={diff.id}
                    type="button"
                    onClick={() => setDifficulty(diff.id)}
                    className={[
                      "min-w-0 rounded-2xl border p-4 text-left transition",
                      selected
                        ? `${diff.accent} shadow-[0_3px_0_#090D11]`
                        : "border-arcade-bevel bg-arcade-panelInset hover:border-arcade-bevelStrong",
                    ].join(" ")}
                  >
                    <p className="font-display text-sm font-black text-arcade-ink">
                      {diff.title}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-arcade-inkMuted">
                      {diff.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Seat preview */}
          <div className="mt-5 rounded-2xl border border-arcade-bevel bg-arcade-panelInset p-3.5">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-arcade-inkMuted">
              Mesa Previa ({botCount + 1} asientos)
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-uno-green/60 bg-[#10261A] px-2.5 py-1 text-xs font-bold text-arcade-ink">
                <User className="h-3.5 w-3.5 text-uno-green" />
                {playerName.trim() || "Jugador"}
              </span>
              {Array.from({ length: botCount }).map((_, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-arcade-bevel bg-arcade-panel px-2.5 py-1 text-xs font-semibold text-arcade-inkMuted"
                >
                  <Bot
                    className={[
                      "h-3.5 w-3.5",
                      difficulty === "ruthless" || difficulty === "hard"
                        ? "text-uno-red"
                        : difficulty === "normal"
                          ? "text-uno-yellow"
                          : "text-uno-blue",
                    ].join(" ")}
                  />
                  Bot-{idx + 1}
                </span>
              ))}
            </div>
          </div>

          {error && (
            <p className="mt-4 rounded-xl border border-uno-red bg-[#281016] p-3 text-xs font-semibold text-[#F6F4EC]">
              {error}
            </p>
          )}

          <button
            type="button"
            onClick={() => void handleStart()}
            disabled={starting}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-uno-green py-4 font-display text-sm font-black uppercase tracking-wide text-[#F6F4EC] shadow-[0_4px_0_#125E32] transition hover:brightness-110 active:translate-y-[2px] disabled:opacity-60"
          >
            <Play className="h-5 w-5" />
            {starting
              ? inTauri
                ? "Iniciando motor Rust..."
                : "Preparando mesa contra bots..."
              : "¡Repartir Cartas!"}
          </button>
        </div>
      </div>
    </div>
  );
}
