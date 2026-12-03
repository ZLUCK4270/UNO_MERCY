import { useEffect, useState } from "react";
import {
  BookOpen,
  Bot,
  Crown,
  Dices,
  Flame,
  Globe,
  RefreshCw,
  Trophy,
  User,
} from "lucide-react";
import {
  fetchHealth,
  fetchRecentMatches,
  fetchStats,
} from "../transport/WebSocketTransport";
import type { MatchRecord, PlayerStat } from "../types/game";

interface GameHubViewProps {
  playerName: string;
  onChangePlayerName: (name: string) => void;
  serverUrl: string;
  onSelectOffline: () => void;
  onSelectOnline: () => void;
  onOpenRules: () => void;
}

export function GameHubView({
  playerName,
  onChangePlayerName,
  serverUrl,
  onSelectOffline,
  onSelectOnline,
  onOpenRules,
}: GameHubViewProps) {
  const [serverOnline, setServerOnline] = useState<boolean | null>(null);
  const [stats, setStats] = useState<PlayerStat[]>([]);
  const [recent, setRecent] = useState<MatchRecord[]>([]);
  const [loadingStats, setLoadingStats] = useState(false);

  const refreshServerInfo = async () => {
    setLoadingStats(true);
    const ok = await fetchHealth(serverUrl);
    setServerOnline(ok);
    if (ok) {
      try {
        const [s, r] = await Promise.all([
          fetchStats(serverUrl),
          fetchRecentMatches(serverUrl),
        ]);
        setStats(s.slice(0, 5));
        setRecent(r.slice(0, 5));
      } catch {
        // Non-fatal if stats fail temporarily
      }
    }
    setLoadingStats(false);
  };

  useEffect(() => {
    void refreshServerInfo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverUrl]);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 lg:py-8">
      {/* Header */}
      <header className="flex flex-col gap-4 rounded-3xl border border-slate-800 bg-slate-900/80 p-5 shadow-xl sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-rose-500/30 bg-rose-500/10 px-3 py-1 text-xs font-bold text-rose-300">
            <Flame className="h-3.5 w-3.5" />
            GAME HUB · 100% GRATUITO & OPEN SOURCE
          </div>
          <h1 className="mt-2 text-2xl font-black tracking-tight text-white sm:text-3xl">
            UNO Show &apos;Em No Mercy
          </h1>
          <p className="text-xs text-slate-400 sm:text-sm">
            Juega offline contra IA local en Rust o compite online en tiempo real (2 a 6 jugadores).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 rounded-2xl border border-slate-700 bg-slate-950/80 px-3 py-2">
            <User className="h-4 w-4 text-emerald-400" />
            <input
              type="text"
              value={playerName}
              maxLength={24}
              onChange={(e) => onChangePlayerName(e.target.value)}
              placeholder="Tu nombre"
              className="w-32 bg-transparent text-sm font-semibold text-white outline-none placeholder:text-slate-500"
            />
          </div>

          <button
            type="button"
            onClick={onOpenRules}
            className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-bold text-slate-200 transition hover:bg-slate-700"
          >
            <BookOpen className="h-4 w-4 text-amber-300" />
            Reglas
          </button>
        </div>
      </header>

      {/* Main grid */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Game catalog */}
        <section className="flex flex-col gap-4 lg:col-span-2">
          <div className="relative overflow-hidden rounded-3xl border border-rose-500/40 bg-gradient-to-br from-slate-900 via-slate-900 to-rose-950/40 p-6 shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full bg-rose-600 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-white">
                Disponible Ahora
              </span>
              <span className="text-xs font-semibold text-slate-300">
                168 Cartas · Mercy Rule 25 · 2–6 Jugadores
              </span>
            </div>

            <h2 className="mt-4 text-2xl font-black text-white">
              UNO Show &apos;Em No Mercy
            </h2>
            <p className="mt-1.5 max-w-xl text-sm text-slate-300">
              Apilamiento extremo (+2, +4, +6, +10), regla del 7 y 0, Skip Everyone, Discard All,
              Wild Reverse +4 con rebote en 2 jugadores y Ruleta de Color.
            </p>

            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={onSelectOffline}
                className="flex items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 px-5 py-4 text-sm font-black text-white shadow-lg shadow-emerald-950/50 transition hover:brightness-110 active:scale-[0.98]"
              >
                <Bot className="h-5 w-5" />
                Jugar Offline vs Bots
              </button>

              <button
                type="button"
                onClick={onSelectOnline}
                className="flex items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-rose-500 to-amber-500 px-5 py-4 text-sm font-black text-white shadow-lg shadow-rose-950/50 transition hover:brightness-110 active:scale-[0.98]"
              >
                <Globe className="h-5 w-5" />
                Multijugador Online
              </button>
            </div>
          </div>

          {/* Future modular hub games */}
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              {
                name: "Dominó Clásico",
                desc: "Próximamente sobre el mismo trait BoardGame (2–4 jugadores).",
              },
              {
                name: "Ludo / Parqués",
                desc: "Próximamente sobre el mismo lobby WebSocket y SQLite.",
              },
            ].map((upcoming) => (
              <div
                key={upcoming.name}
                className="flex flex-col justify-between rounded-3xl border border-slate-800/90 bg-slate-900/50 p-5 opacity-75"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-slate-200">
                    <Dices className="h-5 w-5 text-sky-400" />
                    <h3 className="font-bold">{upcoming.name}</h3>
                  </div>
                  <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[10px] font-bold uppercase text-slate-400">
                    Próximamente
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-400">{upcoming.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Server status + Leaderboard */}
        <aside className="flex flex-col gap-4 rounded-3xl border border-slate-800 bg-slate-900/75 p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span
                className={[
                  "h-2.5 w-2.5 rounded-full",
                  serverOnline === true
                    ? "bg-emerald-400 shadow-[0_0_8px_#34d399]"
                    : serverOnline === false
                      ? "bg-rose-500"
                      : "bg-amber-400",
                ].join(" ")}
              />
              <span className="text-xs font-bold text-slate-200">
                {serverOnline === true
                  ? "Servidor Online Activo"
                  : serverOnline === false
                    ? "Servidor Offline (Local disponible)"
                    : "Comprobando servidor..."}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void refreshServerInfo()}
              disabled={loadingStats}
              className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              title="Actualizar"
            >
              <RefreshCw
                className={`h-4 w-4 ${loadingStats ? "animate-spin" : ""}`}
              />
            </button>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-3.5">
            <div className="mb-2 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-300">
              <Trophy className="h-4 w-4" />
              Top Ganadores
            </div>
            {stats.length === 0 ? (
              <p className="text-xs text-slate-500">
                Sin partidas registradas aún en el servidor.
              </p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {stats.map((s, idx) => (
                  <li
                    key={s.player_name}
                    className="flex items-center justify-between text-xs"
                  >
                    <span className="flex items-center gap-1.5 font-semibold text-slate-200">
                      {idx === 0 && <Crown className="h-3.5 w-3.5 text-amber-400" />}
                      {idx + 1}. {s.player_name}
                    </span>
                    <span className="text-slate-400">
                      {s.wins}V / {s.games_played}J
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-3.5">
            <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-400">
              Últimas Partidas Online
            </p>
            {recent.length === 0 ? (
              <p className="text-xs text-slate-500">Ninguna partida reciente.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {recent.map((m) => (
                  <li
                    key={m.id}
                    className="rounded-xl bg-slate-900/90 px-2.5 py-2 text-[11px]"
                  >
                    <div className="flex items-center justify-between font-bold text-slate-200">
                      <span>🏆 {m.winner_name}</span>
                      <span className="text-slate-500">#{m.room_code}</span>
                    </div>
                    <p className="text-slate-400">
                      {m.reason} · {m.player_count} jugadores
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
