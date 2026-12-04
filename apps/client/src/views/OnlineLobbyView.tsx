import { useState } from "react";
import {
  ArrowLeft,
  Bot,
  Check,
  Copy,
  Globe,
  Lock,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  Users,
} from "lucide-react";
import type { BotDifficulty, RoomSummary } from "../types/game";
import type { SavedReconnectSession } from "../utils/storage";

interface OnlineLobbyViewProps {
  playerName: string;
  serverUrl: string;
  onChangeServerUrl: (url: string) => void;
  connected: boolean;
  room: RoomSummary | null;
  myPlayerId: number | null;
  publicRooms: RoomSummary[];
  savedSession: SavedReconnectSession | null;
  error: string | null;
  onConnect: () => Promise<void>;
  onReconnectSaved: () => Promise<void>;
  onDiscardSavedSession: () => void;
  onCreateRoom: (isPublic: boolean, maxPlayers: number) => void;
  onJoinRoom: (code: string) => void;
  onRefreshRooms: () => void;
  onFillBots: (difficulty: BotDifficulty) => void;
  onRemoveBots: () => void;
  onStartGame: () => void;
  onLeaveRoom: () => void;
  onBack: () => void;
}

export function OnlineLobbyView({
  playerName,
  serverUrl,
  onChangeServerUrl,
  connected,
  room,
  myPlayerId,
  publicRooms,
  savedSession,
  error,
  onConnect,
  onReconnectSaved,
  onDiscardSavedSession,
  onCreateRoom,
  onJoinRoom,
  onRefreshRooms,
  onFillBots,
  onRemoveBots,
  onStartGame,
  onLeaveRoom,
  onBack,
}: OnlineLobbyViewProps) {
  const [joinCode, setJoinCode] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [maxPlayers, setMaxPlayers] = useState(4);
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>("normal");
  const [copied, setCopied] = useState(false);

  const isHost =
    room !== null &&
    myPlayerId !== null &&
    room.players.some((p) => p.id === myPlayerId && p.is_host);

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 py-6 sm:py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={room ? onLeaveRoom : onBack}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-300 hover:bg-slate-800"
        >
          <ArrowLeft className="h-4 w-4" />
          {room ? "Salir de la sala" : "Volver al Hub"}
        </button>

        <div className="flex items-center gap-2 rounded-2xl border border-slate-800 bg-slate-900/90 px-3 py-1.5 text-xs">
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              connected ? "bg-emerald-400" : "bg-rose-500"
            }`}
          />
          <span className="font-semibold text-slate-300">
            {connected ? "Conectado vía WebSocket" : "Desconectado"}
          </span>
        </div>
      </div>

      {/* Server URL Bar */}
      {!room && (
        <div className="flex flex-col gap-2 rounded-3xl border border-slate-800 bg-slate-900/80 p-4 sm:flex-row sm:items-center">
          <label className="text-xs font-bold text-slate-400">Servidor:</label>
          <input
            type="text"
            value={serverUrl}
            onChange={(e) => onChangeServerUrl(e.target.value)}
            placeholder="http://localhost:3000"
            className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-medium text-white outline-none focus:border-rose-500"
          />
          <button
            type="button"
            onClick={() => void onConnect()}
            className="rounded-xl bg-slate-800 px-4 py-2 text-xs font-bold text-white hover:bg-slate-700"
          >
            {connected ? "Reconectar" : "Conectar"}
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs font-medium text-rose-200">
          {error}
        </div>
      )}

      {room ? (
        /* Waiting Room */
        <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-6 shadow-2xl">
          <div className="flex flex-col justify-between gap-4 border-b border-slate-800 pb-5 sm:flex-row sm:items-center">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                {room.is_public ? (
                  <>
                    <Globe className="h-4 w-4 text-emerald-400" /> Sala Pública
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4 text-amber-400" /> Sala Privada
                  </>
                )}
              </div>
              <div className="mt-1 flex items-center gap-3">
                <span className="font-mono text-3xl font-black tracking-[0.2em] text-white">
                  {room.code}
                </span>
                <button
                  type="button"
                  onClick={() => void copyCode(room.code)}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-slate-700"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" /> Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Copiar
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="text-right">
              <p className="text-xs text-slate-400">Capacidad</p>
              <p className="text-lg font-black text-white">
                {room.player_count} / {room.max_players} jugadores
              </p>
            </div>
          </div>

          {/* Seats list */}
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {room.players.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-2xl border border-slate-700/80 bg-slate-950/70 px-4 py-3"
              >
                <div className="truncate">
                  <p className="truncate text-sm font-bold text-white">
                    {p.name} {p.id === myPlayerId ? "(Tú)" : ""}
                  </p>
                  <p
                    className={`text-[11px] font-medium ${
                      p.kind.type === "bot"
                        ? "text-slate-400"
                        : p.connected
                          ? "text-emerald-400"
                          : "text-amber-400"
                    }`}
                  >
                    {p.kind.type === "bot"
                      ? `Bot (${p.kind.difficulty})`
                      : `${p.is_host ? "Anfitrión · " : ""}${
                          p.connected ? "Conectado" : "Desconectado"
                        }`}
                  </p>
                </div>
                {p.kind.type === "bot" && (
                  <Bot className="h-4 w-4 shrink-0 text-sky-400" />
                )}
              </div>
            ))}
          </div>

          {/* Host controls */}
          {isHost ? (
            <div className="mt-6 flex flex-col gap-3 border-t border-slate-800 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={botDifficulty}
                  onChange={(e) => setBotDifficulty(e.target.value as BotDifficulty)}
                  className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-bold text-white outline-none"
                >
                  <option value="easy">Bots: Fácil</option>
                  <option value="normal">Bots: Normal</option>
                  <option value="hard">Bots: No Mercy</option>
                </select>
                <button
                  type="button"
                  onClick={() => onFillBots(botDifficulty)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/10 px-3.5 py-2 text-xs font-bold text-sky-300 hover:bg-sky-500/20"
                >
                  <Bot className="h-4 w-4" />
                  Rellenar con Bots
                </button>
                <button
                  type="button"
                  onClick={onRemoveBots}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-300 hover:bg-slate-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Quitar Bots
                </button>
              </div>

              <button
                type="button"
                onClick={onStartGame}
                disabled={room.player_count < 2}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 to-amber-500 px-6 py-3 text-sm font-black text-white shadow-lg transition hover:brightness-110 disabled:opacity-50"
              >
                <Play className="h-4 w-4" />
                Iniciar Partida
              </button>
            </div>
          ) : (
            <p className="mt-6 text-center text-xs font-medium text-slate-400">
              Esperando a que el anfitrión inicie la partida...
            </p>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {savedSession && (
            <div className="flex flex-col justify-between gap-3 rounded-3xl border border-amber-400/50 bg-amber-950/35 px-5 py-4 sm:flex-row sm:items-center">
              <div>
                <p className="text-xs font-black uppercase tracking-wider text-amber-300">
                  Partida anterior detectada
                </p>
                <p className="mt-0.5 text-xs text-amber-100/90">
                  Sala <span className="font-mono font-bold">{savedSession.roomCode}</span> en{" "}
                  <span className="font-mono">{savedSession.serverUrl}</span>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void onReconnectSaved()}
                  className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-black text-slate-950 hover:bg-amber-400"
                >
                  Reconectar
                </button>
                <button
                  type="button"
                  onClick={onDiscardSavedSession}
                  className="rounded-xl border border-amber-400/40 px-3 py-2 text-xs font-bold text-amber-200 hover:bg-amber-900/40"
                >
                  Descartar
                </button>
              </div>
            </div>
          )}

          {/* Create / Join / Browse Public Rooms */}
          <div className="grid gap-5 lg:grid-cols-2">
          {/* Create Room */}
          <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-6">
            <h3 className="flex items-center gap-2 text-lg font-black text-white">
              <Plus className="h-5 w-5 text-rose-400" />
              Crear Sala
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Anfitrión: <strong className="text-slate-200">{playerName || "Jugador"}</strong>
            </p>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setIsPublic(true)}
                className={`flex-1 rounded-2xl border py-2.5 text-xs font-bold transition ${
                  isPublic
                    ? "border-emerald-400 bg-emerald-500/15 text-emerald-300"
                    : "border-slate-700 bg-slate-950 text-slate-400"
                }`}
              >
                🌐 Pública
              </button>
              <button
                type="button"
                onClick={() => setIsPublic(false)}
                className={`flex-1 rounded-2xl border py-2.5 text-xs font-bold transition ${
                  !isPublic
                    ? "border-amber-400 bg-amber-500/15 text-amber-300"
                    : "border-slate-700 bg-slate-950 text-slate-400"
                }`}
              >
                🔒 Privada (Código)
              </button>
            </div>

            <div className="mt-4">
              <label className="text-xs font-bold text-slate-400">
                Máximo de jugadores ({maxPlayers})
              </label>
              <div className="mt-2 grid grid-cols-5 gap-2">
                {[2, 3, 4, 5, 6].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setMaxPlayers(n)}
                    className={`rounded-xl border py-2 text-xs font-black ${
                      maxPlayers === n
                        ? "border-rose-400 bg-rose-500/20 text-rose-300"
                        : "border-slate-700 bg-slate-950 text-slate-300"
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onCreateRoom(isPublic, maxPlayers)}
              disabled={!connected}
              className="mt-5 w-full rounded-2xl bg-gradient-to-r from-rose-500 to-amber-500 py-3.5 text-sm font-black text-white shadow-lg transition hover:brightness-110 disabled:opacity-50"
            >
              Crear Sala
            </button>
          </div>

          {/* Join by Code + Public List */}
          <div className="flex flex-col gap-5">
            <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-6">
              <h3 className="text-lg font-black text-white">Unirse por Código</h3>
              <div className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  maxLength={6}
                  placeholder="Ej: K7M9PQ"
                  className="flex-1 rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 font-mono text-sm font-bold uppercase tracking-widest text-white outline-none focus:border-amber-400"
                />
                <button
                  type="button"
                  onClick={() => onJoinRoom(joinCode)}
                  disabled={!connected || joinCode.trim().length < 4}
                  className="rounded-2xl bg-amber-500 px-5 py-3 text-xs font-black text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                >
                  Entrar
                </button>
              </div>
            </div>

            <div className="flex-1 rounded-3xl border border-slate-800 bg-slate-900/90 p-6">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-black uppercase tracking-wider text-slate-200">
                  <Users className="h-4 w-4 text-emerald-400" />
                  Salas Públicas
                </h3>
                <button
                  type="button"
                  onClick={onRefreshRooms}
                  title="Actualizar salas públicas"
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                >
                  <RefreshCw className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-3 flex flex-col gap-2">
                {publicRooms.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No hay salas públicas abiertas ahora. ¡Crea una!
                  </p>
                ) : (
                  publicRooms.map((r) => (
                    <div
                      key={r.code}
                      className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-950/70 px-4 py-3"
                    >
                      <div>
                        <p className="font-mono text-sm font-black text-white">
                          {r.code}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {r.player_count}/{r.max_players} jugadores
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onJoinRoom(r.code)}
                        className="rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-black text-slate-950 hover:bg-emerald-400"
                      >
                        Unirse
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
          </div>
        </div>
      )}
    </div>
  );
}
