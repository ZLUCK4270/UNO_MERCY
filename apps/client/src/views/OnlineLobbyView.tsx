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
  Settings,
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
  const [showServerConfig, setShowServerConfig] = useState(false);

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
    <div className="tabletop-felt safe-area-shell min-h-screen w-full">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-3.5 py-4 sm:gap-5 sm:px-4 sm:py-8">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={room ? onLeaveRoom : onBack}
            className="arcade-panel inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-extrabold text-arcade-ink transition hover:border-arcade-bevelStrong"
          >
            <ArrowLeft className="h-4 w-4" />
            {room ? "Salir de la sala" : "Volver al Hub"}
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {!room && (
              <button
                type="button"
                onClick={() => setShowServerConfig((v) => !v)}
                className="arcade-panel inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-arcade-inkMuted transition hover:border-arcade-bevelStrong hover:text-arcade-ink"
              >
                <Settings className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Servidor / LAN</span>
              </button>
            )}
            <div className="arcade-panel flex items-center gap-2 rounded-2xl px-3 py-1.5 text-xs">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  connected ? "bg-uno-green" : "bg-uno-red"
                }`}
              />
              <span className="font-bold text-arcade-ink">
                {connected ? "Conectado" : "Desconectado"}
              </span>
            </div>
          </div>
        </div>

        {/* Collapsible Server URL Bar (advanced / LAN override) */}
        {!room && showServerConfig && (
          <div className="arcade-panel flex flex-col gap-2 rounded-3xl p-4 sm:flex-row sm:items-center">
            <label className="text-xs font-extrabold uppercase tracking-wider text-arcade-inkMuted">
              Servidor:
            </label>
            <input
              type="text"
              value={serverUrl}
              onChange={(e) => onChangeServerUrl(e.target.value)}
              placeholder="http://localhost:3000"
              className="flex-1 rounded-xl border border-arcade-bevel bg-arcade-panelInset px-3 py-2 text-xs font-semibold text-arcade-ink outline-none focus:border-uno-yellow"
            />
            <button
              type="button"
              onClick={() => void onConnect()}
              className="rounded-xl border border-arcade-bevel bg-arcade-panelRaised px-4 py-2 text-xs font-extrabold text-arcade-ink shadow-[0_3px_0_#090D11] transition hover:border-arcade-bevelStrong active:translate-y-[1px]"
            >
              {connected ? "Reconectar" : "Conectar"}
            </button>
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-uno-red bg-[#281016] px-4 py-3 text-xs font-semibold text-[#F6F4EC]">
            {error}
          </div>
        )}

        {room ? (
          /* Waiting Room */
          <div className="arcade-panel rounded-3xl p-6">
            <div className="flex flex-col justify-between gap-4 border-b border-arcade-bevel pb-5 sm:flex-row sm:items-center">
              <div>
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-arcade-inkMuted">
                  {room.is_public ? (
                    <>
                      <Globe className="h-4 w-4 text-uno-green" /> Sala Pública
                    </>
                  ) : (
                    <>
                      <Lock className="h-4 w-4 text-uno-yellow" /> Sala Privada
                    </>
                  )}
                </div>
                <div className="mt-1 flex items-center gap-3">
                  <span className="font-display text-3xl font-black tracking-[0.18em] text-arcade-ink">
                    {room.code}
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyCode(room.code)}
                    className="inline-flex items-center gap-1 rounded-xl border border-arcade-bevel bg-arcade-panelInset px-3 py-1.5 text-xs font-bold text-arcade-ink hover:border-arcade-bevelStrong"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-uno-green" /> Copiado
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
                <p className="text-xs font-bold uppercase tracking-wider text-arcade-inkMuted">
                  Capacidad
                </p>
                <p className="num-tabular font-display text-lg font-black text-arcade-ink">
                  {room.player_count} / {room.max_players} jugadores
                </p>
              </div>
            </div>

            {/* Seats list */}
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {room.players.map((p) => (
                <div
                  key={p.id}
                  className="flex min-w-0 items-center justify-between rounded-2xl border border-arcade-bevel bg-arcade-panelInset px-4 py-3"
                >
                  <div className="min-w-0 flex-1 pr-2">
                    <p className="truncate text-sm font-extrabold text-arcade-ink">
                      {p.name} {p.id === myPlayerId ? "(Tú)" : ""}
                    </p>
                    <p
                      className={`text-[11px] font-bold ${
                        p.kind.type === "bot"
                          ? "text-arcade-inkMuted"
                          : p.connected
                            ? "text-uno-green"
                            : "text-uno-yellow"
                      }`}
                    >
                      {p.kind.type === "bot"
                        ? `Bot (${
                            p.kind.difficulty === "easy"
                              ? "Fácil"
                              : p.kind.difficulty === "normal"
                                ? "Normal"
                                : p.kind.difficulty === "hard"
                                  ? "No Mercy"
                                  : "Despiadado"
                          })`
                        : `${p.is_host ? "Anfitrión · " : ""}${
                            p.connected ? "Conectado" : "Desconectado"
                          }`}
                    </p>
                  </div>
                  {p.kind.type === "bot" && (
                    <Bot className="h-4 w-4 shrink-0 text-uno-blue" />
                  )}
                </div>
              ))}
            </div>

            {/* Host controls */}
            {isHost ? (
              <div className="mt-6 flex flex-col gap-3 border-t border-arcade-bevel pt-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={botDifficulty}
                    onChange={(e) => setBotDifficulty(e.target.value as BotDifficulty)}
                    className="rounded-xl border border-arcade-bevel bg-arcade-panelInset px-3 py-2 text-xs font-bold text-arcade-ink outline-none"
                  >
                    <option value="easy">Bots: Fácil</option>
                    <option value="normal">Bots: Normal</option>
                    <option value="hard">Bots: No Mercy</option>
                    <option value="ruthless">Bots: Despiadado</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => onFillBots(botDifficulty)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-uno-blue bg-[#102235] px-3.5 py-2 text-xs font-extrabold text-arcade-ink hover:brightness-110"
                  >
                    <Bot className="h-4 w-4 text-uno-blue" />
                    Rellenar con Bots
                  </button>
                  <button
                    type="button"
                    onClick={onRemoveBots}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-arcade-bevel bg-arcade-panelInset px-3 py-2 text-xs font-bold text-arcade-inkMuted hover:border-arcade-bevelStrong hover:text-arcade-ink"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Quitar Bots
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onStartGame}
                  disabled={room.player_count < 2}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-uno-red px-6 py-3 font-display text-sm font-black uppercase tracking-wide text-[#F6F4EC] shadow-[0_4px_0_#8F1120] transition hover:brightness-110 active:translate-y-[2px] disabled:opacity-50"
                >
                  <Play className="h-4 w-4" />
                  Iniciar Partida
                </button>
              </div>
            ) : (
              <p className="mt-6 text-center text-xs font-semibold text-arcade-inkMuted">
                Esperando a que el anfitrión inicie la partida...
              </p>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {savedSession && (
              <div className="arcade-panel flex flex-col justify-between gap-3 rounded-3xl border-uno-yellow bg-[#251E09] px-5 py-4 sm:flex-row sm:items-center">
                <div>
                  <p className="font-display text-xs font-black uppercase tracking-wider text-uno-yellow">
                    Partida anterior detectada
                  </p>
                  <p className="mt-0.5 text-xs text-arcade-ink">
                    Sala <span className="font-mono font-bold">{savedSession.roomCode}</span> en{" "}
                    <span className="font-mono">{savedSession.serverUrl}</span>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void onReconnectSaved()}
                    className="rounded-xl bg-uno-yellow px-4 py-2 text-xs font-black text-[#1C1606] shadow-[0_3px_0_#B37D00] active:translate-y-[1px]"
                  >
                    Reconectar
                  </button>
                  <button
                    type="button"
                    onClick={onDiscardSavedSession}
                    className="rounded-xl border border-uno-yellow/50 px-3 py-2 text-xs font-bold text-arcade-ink hover:bg-arcade-panelInset"
                  >
                    Descartar
                  </button>
                </div>
              </div>
            )}

            {/* Create / Join / Browse Public Rooms */}
            <div className="grid gap-5 lg:grid-cols-2">
              {/* Create Room */}
              <div className="arcade-panel min-w-0 rounded-3xl p-6">
                <h3 className="flex items-center gap-2 font-display text-lg font-black text-arcade-ink">
                  <Plus className="h-5 w-5 text-uno-red" />
                  Crear Sala
                </h3>
                <p className="mt-1 text-xs text-arcade-inkMuted">
                  Anfitrión: <strong className="text-arcade-ink">{playerName || "Jugador"}</strong>
                </p>

                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setIsPublic(true)}
                    className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl border py-2.5 text-xs font-extrabold transition ${
                      isPublic
                        ? "border-uno-green bg-[#10261A] text-uno-green"
                        : "border-arcade-bevel bg-arcade-panelInset text-arcade-inkMuted"
                    }`}
                  >
                    <Globe className="h-3.5 w-3.5" />
                    Pública
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPublic(false)}
                    className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl border py-2.5 text-xs font-extrabold transition ${
                      !isPublic
                        ? "border-uno-yellow bg-[#251E09] text-uno-yellow"
                        : "border-arcade-bevel bg-arcade-panelInset text-arcade-inkMuted"
                    }`}
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Privada (Código)
                  </button>
                </div>

                <div className="mt-4">
                  <label className="text-xs font-extrabold uppercase tracking-wider text-arcade-inkMuted">
                    Máximo de jugadores (<span className="num-tabular">{maxPlayers}</span>)
                  </label>
                  <div className="mt-2 grid grid-cols-5 gap-2">
                    {[2, 3, 4, 5, 6].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setMaxPlayers(n)}
                        className={`num-tabular rounded-xl border py-2 font-display text-xs font-black ${
                          maxPlayers === n
                            ? "border-uno-red bg-[#281016] text-uno-red"
                            : "border-arcade-bevel bg-arcade-panelInset text-arcade-inkMuted"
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
                  className="mt-5 w-full rounded-2xl bg-uno-red py-3.5 font-display text-sm font-black uppercase tracking-wide text-[#F6F4EC] shadow-[0_4px_0_#8F1120] transition hover:brightness-110 active:translate-y-[2px] disabled:opacity-50"
                >
                  Crear Sala
                </button>
              </div>

              {/* Join by Code + Public List */}
              <div className="flex min-w-0 flex-col gap-5">
                <div className="arcade-panel min-w-0 rounded-3xl p-6">
                  <h3 className="font-display text-lg font-black text-arcade-ink">
                    Unirse por Código
                  </h3>
                  <div className="mt-3 flex gap-2">
                    <input
                      type="text"
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      maxLength={6}
                      placeholder="Ej: K7M9PQ"
                      className="min-w-0 flex-1 rounded-2xl border border-arcade-bevel bg-arcade-panelInset px-4 py-3 font-mono text-sm font-bold uppercase tracking-widest text-arcade-ink outline-none focus:border-uno-yellow"
                    />
                    <button
                      type="button"
                      onClick={() => onJoinRoom(joinCode)}
                      disabled={!connected || joinCode.trim().length < 4}
                      className="rounded-2xl bg-uno-yellow px-5 py-3 font-display text-xs font-black uppercase text-[#1C1606] shadow-[0_3px_0_#B37D00] hover:brightness-110 active:translate-y-[1px] disabled:opacity-50"
                    >
                      Entrar
                    </button>
                  </div>
                </div>

                <div className="arcade-panel flex-1 rounded-3xl p-6">
                  <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-2 font-display text-sm font-black uppercase tracking-wider text-arcade-ink">
                      <Users className="h-4 w-4 text-uno-green" />
                      Salas Públicas
                    </h3>
                    <button
                      type="button"
                      onClick={onRefreshRooms}
                      title="Actualizar salas públicas"
                      className="rounded-xl border border-arcade-bevel bg-arcade-panelInset p-1.5 text-arcade-inkMuted hover:border-arcade-bevelStrong hover:text-arcade-ink"
                    >
                      <RefreshCw className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-3 flex flex-col gap-2">
                    {publicRooms.length === 0 ? (
                      <p className="text-xs text-arcade-inkMuted">
                        No hay salas públicas abiertas ahora. ¡Crea una!
                      </p>
                    ) : (
                      publicRooms.map((r) => (
                        <div
                          key={r.code}
                          className="flex items-center justify-between rounded-2xl border border-arcade-bevel bg-arcade-panelInset px-4 py-3"
                        >
                          <div>
                            <p className="font-mono text-sm font-black text-arcade-ink">
                              {r.code}
                            </p>
                            <p className="num-tabular text-[11px] text-arcade-inkMuted">
                              {r.player_count}/{r.max_players} jugadores
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onJoinRoom(r.code)}
                            className="rounded-xl bg-uno-green px-3.5 py-2 font-display text-xs font-black uppercase text-[#F6F4EC] shadow-[0_3px_0_#125E32] hover:brightness-110 active:translate-y-[1px]"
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
    </div>
  );
}
