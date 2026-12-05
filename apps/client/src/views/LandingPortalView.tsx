import { useEffect, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Download,
  Flame,
  Monitor,
  Play,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { UnoCard } from "../components/UnoCard";
import type { Card } from "../types/game";
import {
  detectClientPlatform,
  fetchLatestReleaseInfo,
  getDefaultDirectInstallers,
  type ClientPlatform,
  type LatestReleaseInfo,
} from "../utils/installers";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

interface LandingPortalViewProps {
  onEnterWebApp: () => void;
  onOpenRules: () => void;
}

const PORTAL_CARDS: { card: Card; rotate: string; shift: string }[] = [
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

export function LandingPortalView({
  onEnterWebApp,
  onOpenRules,
}: LandingPortalViewProps) {
  const [platform] = useState<ClientPlatform>(() => detectClientPlatform());
  const [releaseInfo, setReleaseInfo] = useState<LatestReleaseInfo>(() =>
    getDefaultDirectInstallers()
  );
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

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
    }
  };

  return (
    <div className="tabletop-felt safe-area-shell min-h-screen w-full">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 sm:px-6 lg:py-10">
        {/* Top Navigation Bar */}
        <header className="arcade-panel flex items-center justify-between gap-3 rounded-3xl px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-uno-red/60 bg-[#261016] text-uno-red">
              <Flame className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-black tracking-tight text-arcade-ink sm:text-base">
                UNO Show &apos;Em No Mercy
              </p>
              <p className="truncate text-[11px] font-semibold text-arcade-inkMuted">
                Portal Oficial de Descarga y Juego Web
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenRules}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-2xl border border-arcade-bevel bg-arcade-panelRaised px-3.5 py-2 text-xs font-extrabold text-arcade-ink shadow-[0_3px_0_#090D11] transition hover:border-arcade-bevelStrong active:translate-y-[1px]"
          >
            <BookOpen className="h-4 w-4 text-uno-yellow" />
            Reglas
          </button>
        </header>

        {/* Hero Presentation */}
        <section className="arcade-panel rounded-3xl border-uno-red/60 p-6 sm:p-8">
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-lg bg-uno-red px-3 py-1 font-display text-[11px] font-black uppercase tracking-wider text-[#F6F4EC]">
                  Open Source · Edición Completa
                </span>
                <span className="num-tabular text-xs font-bold text-arcade-inkMuted">
                  168 Cartas · Mercy Rule 25 · 2–6 Jugadores
                </span>
              </div>

              <h1 className="mt-4 font-display text-2xl font-black leading-tight tracking-tight text-arcade-ink sm:text-4xl">
                El UNO más despiadado, en tu PC, móvil o navegador
              </h1>
              <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-arcade-inkMuted">
                Apilamiento extremo (+2, +4, +6, +10), regla del 7 y 0, Skip Everyone,
                Discard All y Ruleta de Color. Juega en línea desde aquí o descarga el
                instalador nativo con bots locales sin internet.
              </p>

              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={onEnterWebApp}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-uno-green px-5 py-3.5 font-display text-sm font-black uppercase tracking-wide text-[#F6F4EC] shadow-[0_4px_0_#125E32] transition hover:brightness-110 active:translate-y-[2px] sm:flex-initial"
                >
                  <Play className="h-4 w-4" />
                  Jugar Ahora en la Web
                  <ArrowRight className="h-4 w-4" />
                </button>

                {installPrompt && (
                  <button
                    type="button"
                    onClick={() => void handleInstallPwa()}
                    className="inline-flex items-center justify-center gap-2 rounded-2xl border border-uno-yellow bg-[#252010] px-4 py-3.5 font-display text-xs font-black uppercase tracking-wide text-uno-yellow shadow-[0_3px_0_#090D11] transition hover:brightness-110 active:translate-y-[1px]"
                  >
                    <Download className="h-4 w-4" />
                    Instalar App Web (PWA)
                  </button>
                )}
              </div>
            </div>

            <div
              className="hidden shrink-0 items-center justify-center pr-2 md:flex"
              aria-hidden="true"
            >
              {PORTAL_CARDS.map((item, idx) => (
                <div
                  key={idx}
                  className={[
                    idx > 0 ? "-ml-5" : "",
                    item.rotate,
                    item.shift,
                  ].join(" ")}
                >
                  <UnoCard card={item.card} size="md" />
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Direct Installers Section */}
        <section className="arcade-panel rounded-3xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div>
              <h2 className="font-display text-base font-black text-arcade-ink sm:text-lg">
                Descargar Aplicativo Nativo
              </h2>
              <p className="mt-0.5 text-xs text-arcade-inkMuted">
                Descarga directa del instalador para jugar Offline contra bots y Multijugador Online.
              </p>
            </div>

            {releaseInfo.status === "ready" && releaseInfo.tagName && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-uno-blue/60 bg-[#102235] px-2.5 py-1 text-[11px] font-extrabold text-uno-blue">
                <ShieldCheck className="h-3.5 w-3.5" />
                Versión {releaseInfo.tagName}
              </span>
            )}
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
                    <h3 className="font-display text-sm font-black text-arcade-ink">
                      PC (Windows)
                    </h3>
                    {platform === "windows" && (
                      <span className="rounded bg-[#102235] px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-uno-blue">
                        Tu equipo
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-arcade-inkMuted">
                    Instalador de escritorio (.exe / .msi) con motor Rust Offline y Online.
                  </p>
                </div>
              </div>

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
                <a
                  href={releaseInfo.windowsMsi.url}
                  download={releaseInfo.windowsMsi.fileName}
                  className="inline-flex items-center justify-center gap-1 rounded-xl border border-arcade-bevel bg-arcade-panel px-2.5 py-2.5 font-display text-[11px] font-black uppercase text-arcade-ink transition hover:border-arcade-bevelStrong"
                >
                  .msi
                </a>
              </div>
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
                    <h3 className="font-display text-sm font-black text-arcade-ink">
                      Android
                    </h3>
                    {platform === "android" && (
                      <span className="rounded bg-[#10261A] px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-uno-green">
                        Tu dispositivo
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-arcade-inkMuted">
                    Instalador directo APK adaptado a pantalla móvil con Offline + Online.
                  </p>
                </div>
              </div>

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
            </div>

            {/* iOS — Próximamente */}
            <div
              className={[
                "flex flex-col justify-between gap-3 rounded-2xl border bg-arcade-panelInset p-4 opacity-80",
                platform === "ios"
                  ? "border-uno-yellow/60"
                  : "border-arcade-bevel",
              ].join(" ")}
            >
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-arcade-bevel bg-arcade-panel text-arcade-inkMuted">
                  <Smartphone className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <h3 className="font-display text-sm font-black text-arcade-ink">
                      iOS (iPhone / iPad)
                    </h3>
                    <span className="rounded-lg border border-arcade-bevel bg-arcade-panel px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-arcade-inkMuted">
                      Próximamente
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-arcade-inkMuted">
                    App nativa para iPhone y iPad en preparación. Mientras tanto puedes
                    entrar desde el botón &quot;Jugar Ahora en la Web&quot;.
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled
                className="inline-flex cursor-not-allowed items-center justify-center gap-1.5 rounded-xl border border-arcade-bevel bg-arcade-panel px-3 py-2.5 font-display text-xs font-black uppercase tracking-wide text-arcade-inkMuted"
              >
                Próximamente
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
