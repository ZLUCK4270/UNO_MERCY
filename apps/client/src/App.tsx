import { useEffect, useRef, useState } from "react";
import type { FeedItem } from "./components/EventFeed";
import { RulesModal } from "./components/RulesModal";
import { isTauriRuntime } from "./transport/GameTransport";
import {
  buildWebSoloCreateRoomMessage,
  buildWebSoloStartSequence,
  getSoloRuntimeMode,
} from "./transport/soloMatchFlow";
import { TauriOfflineTransport } from "./transport/TauriOfflineTransport";
import {
  WebSocketTransport,
  fetchPublicRooms,
} from "./transport/WebSocketTransport";
import {
  formatEventEs,
  type BotDifficulty,
  type Card,
  type RoomSummary,
  type ServerMessage,
  type UnoAction,
  type UnoEvent,
  type UnoPlayerView,
} from "./types/game";
import { isStandalonePwa, shouldStartOnDownloadPortal } from "./utils/appContext";
import {
  clearReconnectSession,
  loadPlayerName,
  loadReconnectSession,
  loadServerUrl,
  savePlayerName,
  saveReconnectSession,
  saveServerUrl,
  type SavedReconnectSession,
} from "./utils/storage";
import { GameHubView } from "./views/GameHubView";
import { GameTableView } from "./views/GameTableView";
import { LandingPortalView } from "./views/LandingPortalView";
import { OfflineSetupView } from "./views/OfflineSetupView";
import { OnlineLobbyView } from "./views/OnlineLobbyView";

type Screen = "portal" | "hub" | "offline-setup" | "online-lobby" | "table";

export default function App() {
  const showPortalByDefault = shouldStartOnDownloadPortal(
    isTauriRuntime(),
    isStandalonePwa()
  );
  const [screen, setScreen] = useState<Screen>(() =>
    showPortalByDefault ? "portal" : "hub"
  );
  const [mode, setMode] = useState<"offline" | "online">("offline");
  const [playerName, setPlayerName] = useState(() => loadPlayerName());
  const [serverUrl, setServerUrl] = useState(() => loadServerUrl());
  const [rulesOpen, setRulesOpen] = useState(false);

  // Shared game table state
  const [view, setView] = useState<UnoPlayerView | null>(null);
  const [validActions, setValidActions] = useState<UnoAction[]>([]);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [discardHistory, setDiscardHistory] = useState<{ card: Card; seq: number }[]>([]);
  const [mercyAlert, setMercyAlert] = useState<{
    id: number;
    playerName: string;
    handSize: number;
  } | null>(null);
  const [lastEventBatch, setLastEventBatch] = useState<{
    id: number;
    events: UnoEvent[];
  } | null>(null);
  const [winnerBanner, setWinnerBanner] = useState<{
    winnerName: string;
    reason: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastOfflineConfig, setLastOfflineConfig] = useState<{
    botCount: number;
    difficulty: BotDifficulty;
  } | null>(null);

  // Online lobby state
  const [wsConnected, setWsConnected] = useState(false);
  const [room, setRoom] = useState<RoomSummary | null>(null);
  const [myPlayerId, setMyPlayerId] = useState<number | null>(null);
  const [publicRooms, setPublicRooms] = useState<RoomSummary[]>([]);
  const [savedSession, setSavedSession] = useState<SavedReconnectSession | null>(
    () => loadReconnectSession()
  );

  const offlineRef = useRef<TauriOfflineTransport | null>(null);
  const wsRef = useRef<WebSocketTransport | null>(null);
  const pendingWebBotMatchRef = useRef<{
    difficulty: BotDifficulty;
    roomCreated: boolean;
    finish: () => void;
  } | null>(null);
  const isWebSoloMatchRef = useRef(false);
  const clearPendingWebBotMatch = () => {
    pendingWebBotMatchRef.current?.finish();
    pendingWebBotMatchRef.current = null;
  };
  const viewRef = useRef<UnoPlayerView | null>(null);
  const roomRef = useRef<RoomSummary | null>(null);
  const discardHistoryRef = useRef<{ card: Card; seq: number }[]>([]);
  const discardSeq = useRef(0);
  const screenRef = useRef<Screen>(screen);
  const modeRef = useRef<"offline" | "online">(mode);
  const serverUrlRef = useRef<string>(serverUrl);
  const eventCounter = useRef(1);

  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  useEffect(() => {
    discardHistoryRef.current = discardHistory;
  }, [discardHistory]);

  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  useEffect(() => {
    screenRef.current = screen;
  }, [screen]);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    savePlayerName(playerName);
  }, [playerName]);

  useEffect(() => {
    serverUrlRef.current = serverUrl;
    saveServerUrl(serverUrl);
  }, [serverUrl]);

  useEffect(() => {
    return () => {
      offlineRef.current?.disconnect();
      wsRef.current?.disconnect();
    };
  }, []);

  const handleServerMessage = (msg: ServerMessage) => {
    switch (msg.type) {
      case "connected":
        setError(null);
        break;
      case "room_created": {
        roomRef.current = msg.room;
        setRoom(msg.room);
        setMyPlayerId(msg.your_player_id);
        setError(null);
        if (msg.reconnect_token) {
          const nextSession: SavedReconnectSession = {
            roomCode: msg.room.code,
            playerId: msg.your_player_id,
            reconnectToken: msg.reconnect_token,
            serverUrl: serverUrlRef.current,
          };
          saveReconnectSession(nextSession);
          setSavedSession(nextSession);
        }
        const pending = pendingWebBotMatchRef.current;
        if (pending && !pending.roomCreated) {
          pending.roomCreated = true;
          for (const step of buildWebSoloStartSequence(pending.difficulty)) {
            wsRef.current?.sendMessage(step);
          }
        }
        break;
      }
      case "room_joined":
        roomRef.current = msg.room;
        setRoom(msg.room);
        setMyPlayerId(msg.your_player_id);
        setError(null);
        if (msg.reconnect_token) {
          const nextSession: SavedReconnectSession = {
            roomCode: msg.room.code,
            playerId: msg.your_player_id,
            reconnectToken: msg.reconnect_token,
            serverUrl: serverUrlRef.current,
          };
          saveReconnectSession(nextSession);
          setSavedSession(nextSession);
        }
        break;
      case "room_updated":
        roomRef.current = msg.room;
        setRoom(msg.room);
        if (
          modeRef.current === "online" &&
          screenRef.current === "table" &&
          !msg.room.started
        ) {
          viewRef.current = null;
          discardHistoryRef.current = [];
          setView(null);
          setValidActions([]);
          setFeed([]);
          setDiscardHistory([]);
          setMercyAlert(null);
          setWinnerBanner(null);
          const nextScreen: Screen = isWebSoloMatchRef.current
            ? "hub"
            : "online-lobby";
          isWebSoloMatchRef.current = false;
          screenRef.current = nextScreen;
          setScreen(nextScreen);
        }
        break;
      case "public_rooms":
        setPublicRooms(msg.rooms);
        break;
      case "game_started":
        clearPendingWebBotMatch();
        setError(null);
        setWinnerBanner(null);
        setFeed([]);
        discardHistoryRef.current = [];
        discardSeq.current = 0;
        setDiscardHistory([]);
        setMercyAlert(null);
        setLastEventBatch(null);
        screenRef.current = "table";
        setScreen("table");
        break;
      case "game_state":
        clearPendingWebBotMatch();
        viewRef.current = msg.view;
        setView(msg.view);
        setValidActions(msg.valid_actions);
        if (discardHistoryRef.current.length === 0) {
          const seeded = [{ card: msg.view.top_card, seq: ++discardSeq.current }];
          discardHistoryRef.current = seeded;
          setDiscardHistory(seeded);
        }
        screenRef.current = "table";
        setScreen("table");
        break;
      case "game_events": {
        const currentPlayers =
          viewRef.current?.players ?? roomRef.current?.players ?? [];
        const batchId = eventCounter.current++;
        const entries: FeedItem[] = msg.events.map((ev) => ({
          id: eventCounter.current++,
          text: formatEventEs(ev, currentPlayers),
          event: ev,
        }));
        setFeed((prev) => [...entries.reverse(), ...prev].slice(0, 20));
        setLastEventBatch({ id: batchId, events: msg.events });

        let nextHistory = [...discardHistoryRef.current];
        let historyChanged = false;
        for (const ev of msg.events) {
          if (ev.event === "game_started") {
            nextHistory = [{ card: ev.initial_card, seq: ++discardSeq.current }];
            historyChanged = true;
          } else if (ev.event === "card_played") {
            nextHistory.push({ card: ev.card, seq: ++discardSeq.current });
            nextHistory = nextHistory.slice(-5);
            historyChanged = true;
          } else if (ev.event === "deck_reshuffled" && nextHistory.length > 1) {
            nextHistory = nextHistory.slice(-1);
            historyChanged = true;
          } else if (ev.event === "player_eliminated") {
            const elimName =
              currentPlayers.find((p) => p.id === ev.player)?.name ??
              `J${ev.player + 1}`;
            setMercyAlert({
              id: eventCounter.current++,
              playerName: elimName,
              handSize: ev.hand_size,
            });
          }
        }
        if (historyChanged) {
          discardHistoryRef.current = nextHistory;
          setDiscardHistory(nextHistory);
        }
        break;
      }
      case "game_finished":
        setWinnerBanner({
          winnerName: msg.winner_name,
          reason: msg.reason,
        });
        break;
      case "error":
        clearPendingWebBotMatch();
        if (screenRef.current !== "table") {
          isWebSoloMatchRef.current = false;
        }
        setError(msg.message);
        if (
          msg.code === "room_not_found" ||
          msg.code === "invalid_reconnect_token"
        ) {
          clearReconnectSession();
          setSavedSession(null);
        }
        break;
      case "pong":
        break;
    }
  };

  const resetMatchState = () => {
    viewRef.current = null;
    discardHistoryRef.current = [];
    discardSeq.current = 0;
    setView(null);
    setValidActions([]);
    setFeed([]);
    setDiscardHistory([]);
    setMercyAlert(null);
    setLastEventBatch(null);
    setWinnerBanner(null);
    setError(null);
  };

  const clearSavedReconnect = () => {
    clearReconnectSession();
    setSavedSession(null);
  };

  const startOfflineMatch = async (
    botCount: number,
    difficulty: BotDifficulty
  ) => {
    clearPendingWebBotMatch();
    offlineRef.current?.disconnect();
    resetMatchState();
    setLastOfflineConfig({ botCount, difficulty });

    if (getSoloRuntimeMode(isTauriRuntime()) === "tauri-offline") {
      isWebSoloMatchRef.current = false;
      modeRef.current = "offline";
      setMode("offline");

      const transport = new TauriOfflineTransport();
      offlineRef.current = transport;
      transport.subscribe(handleServerMessage);

      try {
        await transport.startMatch(
          playerName.trim() || "Jugador",
          botCount,
          difficulty
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
      return;
    }

    isWebSoloMatchRef.current = true;
    modeRef.current = "online";
    setMode("online");
    wsRef.current?.disconnect();

    const ws = new WebSocketTransport();
    wsRef.current = ws;
    ws.subscribe(handleServerMessage);
    ws.subscribeConnection(setWsConnected);

    try {
      await ws.connect(serverUrlRef.current);
      await new Promise<void>((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          resolve();
        };
        const timer = window.setTimeout(() => {
          if (pendingWebBotMatchRef.current?.finish === finish) {
            pendingWebBotMatchRef.current = null;
          }
          finish();
        }, 15_000);

        pendingWebBotMatchRef.current = {
          difficulty,
          roomCreated: false,
          finish,
        };
        ws.sendMessage(buildWebSoloCreateRoomMessage(playerName, botCount));
      });
    } catch (err) {
      clearPendingWebBotMatch();
      isWebSoloMatchRef.current = false;
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const connectOnline = async (targetUrl?: string) => {
    const resolvedUrl = targetUrl ?? serverUrlRef.current;
    setError(null);
    wsRef.current?.disconnect();

    const ws = new WebSocketTransport();
    wsRef.current = ws;
    ws.subscribe(handleServerMessage);
    ws.subscribeConnection(setWsConnected);

    try {
      await ws.connect(resolvedUrl);
      ws.sendMessage({ type: "list_public_rooms" });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const reconnectToSavedRoom = async () => {
    const target = savedSession ?? loadReconnectSession();
    if (!target) return;
    const previousUrl = serverUrlRef.current;
    setError(null);
    setMode("online");
    setServerUrl(target.serverUrl);
    serverUrlRef.current = target.serverUrl;

    try {
      let ws = wsRef.current;
      if (!ws || !wsConnected || target.serverUrl !== previousUrl) {
        wsRef.current?.disconnect();
        ws = new WebSocketTransport();
        wsRef.current = ws;
        ws.subscribe(handleServerMessage);
        ws.subscribeConnection(setWsConnected);
        await ws.connect(target.serverUrl);
      }
      ws.reconnectRoom(target.roomCode, target.reconnectToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const enterOnlineLobby = () => {
    clearPendingWebBotMatch();
    isWebSoloMatchRef.current = false;
    modeRef.current = "online";
    setMode("online");
    setError(null);
    screenRef.current = "online-lobby";
    setScreen("online-lobby");
    if (!wsConnected) {
      void connectOnline();
    }
  };

  const handleAction = async (action: UnoAction) => {
    setError(null);
    if (mode === "offline") {
      await offlineRef.current?.sendAction(action);
    } else {
      await wsRef.current?.sendAction(action);
    }
  };

  const handleRematch = () => {
    setError(null);
    if (mode === "offline") {
      if (lastOfflineConfig) {
        void startOfflineMatch(
          lastOfflineConfig.botCount,
          lastOfflineConfig.difficulty
        );
      }
    } else {
      wsRef.current?.rematch();
    }
  };

  const exitTable = () => {
    if (mode === "offline") {
      offlineRef.current?.disconnect();
      resetMatchState();
      screenRef.current = "hub";
      setScreen("hub");
    } else if (isWebSoloMatchRef.current) {
      wsRef.current?.sendMessage({ type: "leave_room" });
      wsRef.current?.disconnect();
      wsRef.current = null;
      setWsConnected(false);
      roomRef.current = null;
      setRoom(null);
      setMyPlayerId(null);
      clearSavedReconnect();
      resetMatchState();
      clearPendingWebBotMatch();
      isWebSoloMatchRef.current = false;
      screenRef.current = "hub";
      setScreen("hub");
    } else {
      wsRef.current?.sendMessage({ type: "leave_room" });
      roomRef.current = null;
      setRoom(null);
      setMyPlayerId(null);
      clearSavedReconnect();
      resetMatchState();
      screenRef.current = "online-lobby";
      setScreen("online-lobby");
      wsRef.current?.sendMessage({ type: "list_public_rooms" });
    }
  };

  const isHost =
    mode === "offline" ||
    (room !== null &&
      myPlayerId !== null &&
      room.players.some((p) => p.id === myPlayerId && p.is_host));

  return (
    <div className="min-h-screen w-full">
      {screen === "portal" && (
        <LandingPortalView
          onEnterWebApp={() => {
            screenRef.current = "hub";
            setScreen("hub");
          }}
          onOpenRules={() => setRulesOpen(true)}
        />
      )}

      {screen === "hub" && (
        <GameHubView
          playerName={playerName}
          onChangePlayerName={setPlayerName}
          serverUrl={serverUrl}
          onSelectOffline={() => {
            setError(null);
            screenRef.current = "offline-setup";
            setScreen("offline-setup");
          }}
          onSelectOnline={enterOnlineLobby}
          onOpenRules={() => setRulesOpen(true)}
          onOpenDownloads={
            showPortalByDefault
              ? () => {
                  screenRef.current = "portal";
                  setScreen("portal");
                }
              : undefined
          }
        />
      )}

      {screen === "offline-setup" && (
        <OfflineSetupView
          playerName={playerName}
          onBack={() => {
            clearPendingWebBotMatch();
            isWebSoloMatchRef.current = false;
            setError(null);
            screenRef.current = "hub";
            setScreen("hub");
          }}
          onStartMatch={startOfflineMatch}
          error={error}
        />
      )}

      {screen === "online-lobby" && (
        <OnlineLobbyView
          playerName={playerName}
          serverUrl={serverUrl}
          onChangeServerUrl={setServerUrl}
          connected={wsConnected}
          room={room}
          myPlayerId={myPlayerId}
          publicRooms={publicRooms}
          savedSession={savedSession}
          error={error}
          onConnect={() => connectOnline()}
          onReconnectSaved={reconnectToSavedRoom}
          onDiscardSavedSession={clearSavedReconnect}
          onCreateRoom={(isPublic, maxPlayers) =>
            wsRef.current?.sendMessage({
              type: "create_room",
              player_name: playerName.trim() || "Jugador",
              game_id: "uno-no-mercy",
              is_public: isPublic,
              max_players: maxPlayers,
            })
          }
          onJoinRoom={(code) =>
            wsRef.current?.sendMessage({
              type: "join_room",
              code,
              player_name: playerName.trim() || "Jugador",
            })
          }
          onRefreshRooms={() => {
            setError(null);
            if (wsConnected) {
              wsRef.current?.sendMessage({ type: "list_public_rooms" });
            } else {
              void fetchPublicRooms(serverUrl)
                .then(setPublicRooms)
                .catch((err) =>
                  setError(err instanceof Error ? err.message : String(err))
                );
            }
          }}
          onFillBots={(difficulty) =>
            wsRef.current?.sendMessage({ type: "fill_with_bots", difficulty })
          }
          onRemoveBots={() =>
            wsRef.current?.sendMessage({ type: "remove_bots" })
          }
          onStartGame={() => wsRef.current?.sendMessage({ type: "start_game" })}
          onLeaveRoom={() => {
            wsRef.current?.sendMessage({ type: "leave_room" });
            roomRef.current = null;
            setRoom(null);
            setMyPlayerId(null);
            clearSavedReconnect();
          }}
          onBack={() => {
            wsRef.current?.disconnect();
            roomRef.current = null;
            setRoom(null);
            setScreen("hub");
          }}
        />
      )}

      {screen === "table" && view && (
        <GameTableView
          mode={mode}
          isHost={isHost}
          wsConnected={wsConnected}
          view={view}
          validActions={validActions}
          feed={feed}
          discardHistory={discardHistory}
          lastEventBatch={lastEventBatch}
          mercyAlert={mercyAlert}
          onDismissMercyAlert={() => setMercyAlert(null)}
          winnerBanner={winnerBanner}
          error={error}
          onAction={handleAction}
          onRematch={
            mode === "offline"
              ? lastOfflineConfig
                ? handleRematch
                : undefined
              : handleRematch
          }
          onReconnect={savedSession ? reconnectToSavedRoom : undefined}
          onOpenRules={() => setRulesOpen(true)}
          onExit={exitTable}
        />
      )}

      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </div>
  );
}
