import { useEffect, useState } from "react";
import {
  BookOpen,
  Bot,
  CheckCircle2,
  Crown,
  Dices,
  Download,
  ExternalLink,
  Flame,
  Globe,
  Monitor,
  RefreshCw,
  Share2,
  Smartphone,
  Trophy,
  User,
} from "lucide-react";
import { UnoCard } from "../components/UnoCard";
import { isTauriRuntime } from "../transport/GameTransport";
import {
  fetchHealth,
  fetchRecentMatches,
  fetchStats,
} from "../transport/WebSocketTransport";
import type { Card, MatchRecord, PlayerStat } from "../types/game";
import {
  IOS_PROFILE_URL,
  RELEASES_PAGE_URL,
  detectClientPlatform,
  fetchLatestReleaseInfo,
  type ClientPlatform,
  type LatestReleaseInfo,
} from "../utils/installers";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

interface GameHubViewProps {
  playerName: string;
  onChangePlayerName: (name: string) => void;
  serverUrl: string;
  onSelectOffline: () => void;
  onSelectOnline: () => void;
  onOpenRules: () => void;
}

const SHOWCASE_CARDS: { card: Card; rotate: string; shift: string }[] = [
  {
    card: { color: "red", kind: { kind: "skip_everyone" } },
    rotate: "-rotate-12",
    shift: "translate-y-2",
  },
  {
    card: { color: null, kind: { kind: "wild_draw_ten" } },
    rotate: "rotate-0",
    shift: "-translate-y-1 z-10",
  },
  {
    card: { color: "yellow", kind: { kind: "number", value: 7 } },
    rotate: "rotate-12",
    shift: "translate-y-2",
  },
];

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
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [pwaInstalled, setPwaInstalled] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [platform] = useState<ClientPlatform>(() => detectClientPlatform());
  const [releaseInfo, setReleaseInfo] = useState<LatestReleaseInfo | null>(null);

  const inTauri = isTauriRuntime();

  useEffect(() => {
    let active = true;
    void fetchLatestReleaseInfo().then((info) => {
      if (active) setReleaseInfo(info);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onBeforeInstall = (ev: Event) => {
      ev.preventDefault();
      setInstallPrompt(ev as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstallPrompt(null);
      setPwaInstalled(true);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setInstallPrompt(null);
      setPwaInstalled(true);
    }
  };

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
    <div className="tabletop-felt min-h-screen w-full">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 lg:py-8">
        {/* Header */}
        <header className="arcade-panel flex flex-col gap-4 rounded-3xl p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-lg border border-uno-red/50 bg-[#261016] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-uno-red">
              <Flame className="h-3.5 w-3.5" />
              Game Hub · Open Source
            </div>
            <h1 className="mt-2 font-display text-2xl font-black tracking-tight text-arcade-ink sm:text-3xl">
              UNO Show &apos;Em No Mercy
            </h1>
            <p className="text-xs text-arcade-inkMuted sm:text-sm">
              Juega al instante en la web o instala la app en PC, Android e iOS (2 a 6 jugadores).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex min-w-0 flex-1 items-center gap-2 rounded-2xl border border-arcade-bevel bg-arcade-panelInset px-3 py-2 sm:flex-initial">
              <User className="h-4 w-4 shrink-0 text-uno-green" />
              <input
                type="text"
                value={playerName}
                maxLength={24}
                onChange={(e) => onChangePlayerName(e.target.value)}
                placeholder="Tu nombre"
                className="w-full min-w-0 bg-transparent text-sm font-bold text-arcade-ink outline-none placeholder:text-arcade-inkMuted sm:w-32"
              />
            </div>

            <button
              type="button"
              onClick={onOpenRules}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-arcade-bevel bg-arcade-panelRaised px-4 py-2 text-xs font-extrabold text-arcade-ink shadow-[0_3px_0_#090D11] transition hover:border-arcade-bevelStrong active:translate-y-[1px]"
            >
              <BookOpen className="h-4 w-4 text-uno-yellow" />
              Reglas
            </button>
          </div>
        </header>

        {/* Main grid */}
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Game catalog */}
          <section className="flex min-w-0 flex-col gap-4 lg:col-span-2">
            <div className="arcade-panel relative overflow-hidden rounded-3xl border-uno-red/60 p-6">
              <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="rounded-lg bg-uno-red px-3 py-1 font-display text-[11px] font-black uppercase tracking-wider text-[#F6F4EC]">
                      Disponible Ahora
                    </span>
                    <span className="num-tabular text-xs font-bold text-arcade-inkMuted">
                      168 Cartas · Mercy Rule 25 · 2–6 Jugadores
                    </span>
                  </div>

                  <h2 className="mt-4 font-display text-2xl font-black text-arcade-ink">
                    UNO Show &apos;Em No Mercy
                  </h2>
                  <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-arcade-inkMuted">
                    Apilamiento extremo (+2, +4, +6, +10), regla del 7 y 0, Skip Everyone, Discard All,
                    Wild Reverse +4 con rebote en 2 jugadores y Ruleta de Color.
                  </p>
                </div>

                {/* Fanned tactile card showcase */}
                <div
                  className="hidden shrink-0 items-center justify-center pr-2 md:flex"
                  aria-hidden="true"
                >
                  {SHOWCASE_CARDS.map((item, idx) => (
                    <div
                      key={idx}
                      className={[
                        idx > 0 ? "-ml-5" : "",
                        item.rotate,
                        item.shift,
                      ].join(" ")}
                    >
                      <UnoCard card={item.card} size="sm" />
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={onSelectOffline}
                  className="flex items-center justify-center gap-2.5 rounded-2xl bg-uno-green px-5 py-4 font-display text-sm font-black uppercase tracking-wide text-[#F6F4EC] shadow-[0_4px_0_#125E32] transition hover:brightness-110 active:translate-y-[2px]"
                >
                  <Bot className="h-5 w-5" />
                  {inTauri ? "Jugar Offline vs Bots" : "Jugar vs Bots (Solo)"}
                </button>

                <button
                  type="button"
                  onClick={onSelectOnline}
                  className="flex items-center justify-center gap-2.5 rounded-2xl bg-uno-red px-5 py-4 font-display text-sm font-black uppercase tracking-wide text-[#F6F4EC] shadow-[0_4px_0_#8F1120] transition hover:brightness-110 active:translate-y-[2px]"
                >
                  <Globe className="h-5 w-5" />
                  Multijugador Online
                </button>
              </div>
            </div>

            {/* Install app hub: PC, Android & iOS */}
            <div className="arcade-panel rounded-3xl p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div>
                  <h3 className="font-display text-base font-black text-arcade-ink">
                    Instalar en tu Dispositivo (PC, Android e iOS)
                  </h3>
                  <p className="mt-0.5 text-xs text-arcade-inkMuted">
                    Juega ahora mismo desde la web (Solo vs Bots y Multijugador Online) o instala la app en tu equipo.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(inTauri || pwaInstalled) && (
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-uno-green/60 bg-[#10261A] px-2.5 py-1 text-[11px] font-extrabold text-uno-green">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {inTauri ? "App Nativa Activa" : "App Instalada"}
                    </span>
                  )}

                  {releaseInfo?.status === "ready" && releaseInfo.tagName ? (
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-uno-blue/60 bg-[#102235] px-2.5 py-1 text-[11px] font-extrabold text-uno-blue">
                      {releaseInfo.tagName} disponible
                    </span>
                  ) : releaseInfo?.status === "empty" ? (
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-uno-yellow/50 bg-[#252010] px-2.5 py-1 text-[11px] font-extrabold text-uno-yellow">
                      Sin release publicada aún
                    </span>
                  ) : null}

                  {installPrompt && (
                    <button
                      type="button"
                      onClick={() => void handleInstallPwa()}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-uno-yellow px-3 py-1.5 font-display text-xs font-black uppercase tracking-wide text-[#090D11] shadow-[0_3px_0_#A67C00] transition hover:brightness-105 active:translate-y-[1px]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Instalar App Web (PWA)
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-4 grid gap-3 md:grid-cols-3">
                {/* PC (Windows) */}
                <div
                  className={[
                    "flex flex-col justify-between gap-3 rounded-2xl border bg-arcade-panelInset p-4",
                    platform === "windows"
                      ? "border-uno-blue/70"
                      : "border-arcade-bevel",
                  ].join(" ")}
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-uno-blue/60 bg-[#102235] text-uno-blue">
                      <Monitor className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h4 className="font-display text-sm font-black text-arcade-ink">
                          PC (Windows)
                        </h4>
                        {platform === "windows" && (
                          <span className="rounded bg-[#102235] px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-uno-blue">
                            Tu dispositivo
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-arcade-inkMuted">
                        Instalador nativo Tauri (.exe / .msi) con motor Rust Offline y Online.
                      </p>
                    </div>
                  </div>

                  {releaseInfo?.windowsExe ? (
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={releaseInfo.windowsExe.url}
                        download={releaseInfo.windowsExe.fileName}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-uno-blue px-3 py-2.5 font-display text-xs font-black uppercase tracking-wide text-[#F6F4EC] shadow-[0_3px_0_#0D3E73] transition hover:brightness-110 active:translate-y-[1px]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Descargar .exe
                        {releaseInfo.windowsExe.sizeLabel && (
                          <span className="num-tabular text-[10px] opacity-85">
                            ({releaseInfo.windowsExe.sizeLabel})
                          </span>
                        )}
                      </a>
                      {releaseInfo.windowsMsi && (
                        <a
                          href={releaseInfo.windowsMsi.url}
                          download={releaseInfo.windowsMsi.fileName}
                          className="inline-flex items-center justify-center gap-1 rounded-xl border border-arcade-bevel bg-arcade-panel px-2.5 py-2.5 font-display text-[11px] font-black uppercase text-arcade-ink transition hover:border-arcade-bevelStrong"
                        >
                          .msi
                        </a>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2">
                      <p className="text-[11px] font-semibold text-arcade-inkMuted">
                        Instalador .exe pendiente de publicar en Releases.
                      </p>
                      <a
                        href={releaseInfo?.releasePageUrl ?? RELEASES_PAGE_URL}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-uno-blue/60 bg-[#102235] px-3 py-2 font-display text-xs font-black uppercase tracking-wide text-arcade-ink transition hover:brightness-110"
                      >
                        Abrir Releases
                        <ExternalLink className="h-3 w-3 opacity-80" />
                      </a>
                    </div>
                  )}
                </div>

                {/* Android */}
                <div
                  className={[
                    "flex flex-col justify-between gap-3 rounded-2xl border bg-arcade-panelInset p-4",
                    platform === "android"
                      ? "border-uno-green/70"
                      : "border-arcade-bevel",
                  ].join(" ")}
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-uno-green/60 bg-[#10261A] text-uno-green">
                      <Smartphone className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h4 className="font-display text-sm font-black text-arcade-ink">
                          Android
                        </h4>
                        {platform === "android" && (
                          <span className="rounded bg-[#10261A] px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-uno-green">
                            Tu dispositivo
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-arcade-inkMuted">
                        Instalador directo APK con motor Rust Offline y Multijugador Online.
                      </p>
                    </div>
                  </div>

                  {releaseInfo?.androidApk ? (
                    <a
                      href={releaseInfo.androidApk.url}
                      download={releaseInfo.androidApk.fileName}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-uno-green px-3 py-2.5 font-display text-xs font-black uppercase tracking-wide text-[#F6F4EC] shadow-[0_3px_0_#125E32] transition hover:brightness-110 active:translate-y-[1px]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Descargar .apk
                      {releaseInfo.androidApk.sizeLabel && (
                        <span className="num-tabular text-[10px] opacity-85">
                          ({releaseInfo.androidApk.sizeLabel})
                        </span>
                      )}
                    </a>
                  ) : (
                    <div className="flex flex-col gap-2">
                      <p className="text-[11px] font-semibold text-arcade-inkMuted">
                        APK pendiente de publicar en Releases.
                      </p>
                      <a
                        href={releaseInfo?.releasePageUrl ?? RELEASES_PAGE_URL}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-uno-green/60 bg-[#10261A] px-3 py-2 font-display text-xs font-black uppercase tracking-wide text-arcade-ink transition hover:brightness-110"
                      >
                        Abrir Releases
                        <ExternalLink className="h-3 w-3 opacity-80" />
                      </a>
                    </div>
                  )}
                </div>

                {/* iOS (iPhone / iPad) */}
                <div
                  className={[
                    "flex flex-col justify-between gap-3 rounded-2xl border bg-arcade-panelInset p-4",
                    platform === "ios"
                      ? "border-uno-yellow/70"
                      : "border-arcade-bevel",
                  ].join(" ")}
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-uno-yellow/60 bg-[#252010] text-uno-yellow">
                      <Globe className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h4 className="font-display text-sm font-black text-arcade-ink">
                          iOS (iPhone / iPad)
                        </h4>
                        {platform === "ios" && (
                          <span className="rounded bg-[#252010] px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-uno-yellow">
                            Tu dispositivo
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-arcade-inkMuted">
                        Instalador directo Web Clip (.mobileconfig) en pantalla completa para Safari.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <a
                      href={releaseInfo?.iosProfileUrl ?? IOS_PROFILE_URL}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-uno-yellow px-3 py-2.5 font-display text-xs font-black uppercase tracking-wide text-[#090D11] shadow-[0_3px_0_#A67C00] transition hover:brightness-105 active:translate-y-[1px]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Descargar Perfil iOS
                    </a>
                    <button
                      type="button"
                      onClick={() => setShowIosGuide((v) => !v)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-arcade-bevel bg-arcade-panel px-3 py-2.5 font-display text-xs font-black uppercase text-arcade-ink transition hover:border-arcade-bevelStrong"
                    >
                      <Share2 className="h-3.5 w-3.5 text-uno-yellow" />
                      Guía Safari
                    </button>
                  </div>
                </div>
              </div>

              {showIosGuide && (
                <div className="mt-3 rounded-2xl border border-uno-yellow/60 bg-[#252010] px-4 py-3 text-xs text-arcade-ink">
                  <p className="font-display font-black uppercase tracking-wide text-uno-yellow">
                    Opciones de instalación en iPhone / iPad
                  </p>
                  <p className="mt-1.5 leading-relaxed text-arcade-inkMuted">
                    <strong className="text-arcade-ink">Con perfil (.mobileconfig):</strong> toca{" "}
                    <strong className="text-arcade-ink">Descargar Perfil iOS</strong> → pulsa{" "}
                    <strong className="text-arcade-ink">Permitir</strong> → abre{" "}
                    <strong className="text-arcade-ink">Ajustes → Perfil descargado → Instalar</strong>.
                  </p>
                  <p className="mt-1 leading-relaxed text-arcade-inkMuted">
                    <strong className="text-arcade-ink">Directo en Safari (PWA):</strong> abre esta URL en Safari → toca{" "}
                    <strong className="text-arcade-ink">Compartir</strong> → elige{" "}
                    <strong className="text-arcade-ink">Agregar a pantalla de inicio</strong> (sin pasar por Ajustes).
                  </p>
                </div>
              )}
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
                  className="arcade-panel flex flex-col justify-between rounded-3xl p-5 opacity-80"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-arcade-ink">
                      <Dices className="h-5 w-5 text-uno-blue" />
                      <h3 className="font-display font-bold">{upcoming.name}</h3>
                    </div>
                    <span className="rounded-lg border border-arcade-bevel bg-arcade-panelInset px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-arcade-inkMuted">
                      Próximamente
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-arcade-inkMuted">{upcoming.desc}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Server status + Leaderboard */}
          <aside className="arcade-panel flex min-w-0 flex-col gap-4 rounded-3xl p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span
                  className={[
                    "h-2.5 w-2.5 rounded-full",
                    serverOnline === true
                      ? "bg-uno-green"
                      : serverOnline === false
                        ? "bg-uno-red"
                        : "bg-uno-yellow",
                  ].join(" ")}
                />
                <span className="text-xs font-extrabold text-arcade-ink">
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
                className="rounded-xl border border-arcade-bevel bg-arcade-panelInset p-1.5 text-arcade-inkMuted hover:border-arcade-bevelStrong hover:text-arcade-ink"
                title="Actualizar"
              >
                <RefreshCw
                  className={`h-4 w-4 ${loadingStats ? "animate-spin" : ""}`}
                />
              </button>
            </div>

            <div className="rounded-2xl border border-arcade-bevel bg-arcade-panelInset p-3.5">
              <div className="mb-2 flex items-center gap-2 font-display text-xs font-black uppercase tracking-wider text-uno-yellow">
                <Trophy className="h-4 w-4" />
                Top Ganadores
              </div>
              {stats.length === 0 ? (
                <p className="text-xs text-arcade-inkMuted">
                  Sin partidas registradas aún en el servidor.
                </p>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {stats.map((s, idx) => (
                    <li
                      key={s.player_name}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="flex min-w-0 items-center gap-1.5 font-bold text-arcade-ink">
                        {idx === 0 && <Crown className="h-3.5 w-3.5 shrink-0 text-uno-yellow" />}
                        <span className="num-tabular shrink-0">{idx + 1}.</span>
                        <span className="truncate">{s.player_name}</span>
                      </span>
                      <span className="num-tabular shrink-0 font-semibold text-arcade-inkMuted">
                        {s.wins}V / {s.games_played}J
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-2xl border border-arcade-bevel bg-arcade-panelInset p-3.5">
              <p className="mb-2 font-display text-xs font-black uppercase tracking-wider text-arcade-inkMuted">
                Últimas Partidas Online
              </p>
              {recent.length === 0 ? (
                <p className="text-xs text-arcade-inkMuted">Ninguna partida reciente.</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {recent.map((m) => (
                    <li
                      key={m.id}
                      className="rounded-xl border border-arcade-bevel bg-arcade-panel px-2.5 py-2 text-[11px]"
                    >
                      <div className="flex items-center justify-between gap-2 font-bold text-arcade-ink">
                        <span className="inline-flex min-w-0 items-center gap-1.5">
                          <Trophy className="h-3 w-3 shrink-0 text-uno-yellow" />
                          <span className="truncate">{m.winner_name}</span>
                        </span>
                        <span className="num-tabular shrink-0 font-mono text-arcade-inkMuted">
                          #{m.room_code}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-arcade-inkMuted">
                        {m.reason} · <span className="num-tabular">{m.player_count}</span> jugadores
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
