import { useState } from "react";
import { ArrowLeft, Bot, Play, ShieldAlert } from "lucide-react";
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
    accent: "border-emerald-500/60 bg-emerald-950/30",
  },
  {
    id: "normal",
    title: "Normal",
    desc: "Bots tácticos: buscan colores fuertes y atacan al líder.",
    accent: "border-amber-500/60 bg-amber-950/30",
  },
  {
    id: "hard",
    title: "No Mercy",
    desc: "IA agresiva: evita rebotes +4, optimiza Ruleta y protege manos cortas.",
    accent: "border-rose-500/70 bg-rose-950/40",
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
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-6 sm:py-10">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex w-fit items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-300 hover:bg-slate-800"
      >
        <ArrowLeft className="h-4 w-4" />
        Volver al Hub
      </button>

      <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-6 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
            <Bot className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-xl font-black text-white">
              Modo Offline — Contra Bots Locales
            </h2>
            <p className="text-xs text-slate-400">
              Jugador: <strong className="text-slate-200">{playerName || "Jugador"}</strong> · Motor Rust local sin internet
            </p>
          </div>
        </div>

        {!inTauri && (
          <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-amber-500/40 bg-amber-950/30 p-3.5 text-xs text-amber-200">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div>
              Estás viendo el frontend en navegador web. Para ejecutar partidas Offline en Rust usa{" "}
              <code className="rounded bg-black/40 px-1 py-0.5">npm.cmd run tauri dev</code>{" "}
              (o entra al <strong>Modo Online</strong> para jugar desde el navegador).
            </div>
          </div>
        )}

        {/* Bot count */}
        <div className="mt-6">
          <label className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Cantidad de Bots ({botCount} bots · {botCount + 1} jugadores en mesa)
          </label>
          <div className="mt-2.5 grid grid-cols-5 gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setBotCount(n)}
                className={[
                  "rounded-2xl border py-3 text-sm font-black transition",
                  botCount === n
                    ? "border-emerald-400 bg-emerald-500/20 text-emerald-300"
                    : "border-slate-700 bg-slate-950/60 text-slate-300 hover:bg-slate-800",
                ].join(" ")}
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        {/* Difficulty */}
        <div className="mt-6">
          <label className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Nivel de Inteligencia Artificial
          </label>
          <div className="mt-2.5 grid gap-3 sm:grid-cols-3">
            {DIFFICULTIES.map((diff) => {
              const selected = difficulty === diff.id;
              return (
                <button
                  key={diff.id}
                  type="button"
                  onClick={() => setDifficulty(diff.id)}
                  className={[
                    "rounded-2xl border p-4 text-left transition",
                    selected
                      ? `${diff.accent} ring-2 ring-white/30`
                      : "border-slate-800 bg-slate-950/60 hover:bg-slate-800/70",
                  ].join(" ")}
                >
                  <p className="text-sm font-black text-white">{diff.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">
                    {diff.desc}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <p className="mt-4 rounded-xl border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-200">
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={() => void handleStart()}
          disabled={starting}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 py-4 text-sm font-black text-white shadow-lg transition hover:brightness-110 disabled:opacity-60"
        >
          <Play className="h-5 w-5" />
          {starting ? "Iniciando motor Rust..." : "¡Repartir Cartas!"}
        </button>
      </div>
    </div>
  );
}
