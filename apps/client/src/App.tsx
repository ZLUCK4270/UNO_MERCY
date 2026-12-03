import { useEffect, useRef, useState } from "react";
import { RulesModal } from "./components/RulesModal";
import { TauriOfflineTransport } from "./transport/TauriOfflineTransport";
import {
  WebSocketTransport,
  fetchPublicRooms,
} from "./transport/WebSocketTransport";
import {
  formatEventEs,
  type BotDifficulty,
  type RoomSummary,
  type ServerMessage,
  type UnoAction,
  type UnoPlayerView,
} from "./types/game";
import { GameHubView } from "./views/GameHubView";
import { GameTableView } from "./views/GameTableView";
import { OfflineSetupView } from "./views/OfflineSetupView";
import { OnlineLobbyView } from "./views/OnlineLobbyView";

type Screen = "hub" | "offline-setup" | "online-lobby" | "table";

export default function App() {
  const [screen, setScreen] = useState<Screen>("hub");
  const [mode, setMode] = useState<"offline" | "online">("offline");
  const [playerName, setPlayerName] = useState("Jugador");
  const [serverUrl, setServerUrl] = useState("http://localhost:3000");
  const [rulesOpen, setRulesOpen] = useState(false);

  // Shared game table state
  const [view, setView] = useState<UnoPlayerView | null>(null);
  const [validActions, setValidActions] = useState<UnoAction[]>([]);
  const [feed, setFeed] = useState<{ id: number; text: string }[]>([]);
  const [winnerBanner, setWinnerBanner] = useState<{
    winnerName: string;
    reason: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Online lobby state
  const [wsConnected, setWsConnected] = useState(false);
  const [room, setRoom] = useState<RoomSummary | null>(null);
  const [myPlayerId, setMyPlayerId] = useState<number | null>(null);
  const [publicRooms, setPublicRooms] = useState<RoomSummary[]>([]);

  const offlineRef = useRef<TauriOfflineTransport | null>(null);
  const wsRef = useRef<WebSocketTransport | null>(null);
  const viewRef = useRef<UnoPlayerView | null>(null);
  const eventCounter = useRef(1);

  useEffect(() => {
    viewRef.current = view;
  }, [view]);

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
      case "room_created":
        setRoom(msg.room);
        setMyPlayerId(msg.your_player_id);
        setError(null);
        break;
      case "room_joined":
        setRoom(msg.room);
        setMyPlayerId(msg.your_player_id);
        setError(null);
        break;
      case "room_updated":
        setRoom(msg.room);
        break;
      case "public_rooms":
        setPublicRooms(msg.rooms);
        break;
      case "game_started":
        setError(null);
        setWinnerBanner(null);
        setFeed([]);
        setScreen("table");
        break;
      case "game_state":
        setView(msg.view);
        setValidActions(msg.valid_actions);
        setScreen("table");
        break;
      case "game_events": {
        const currentPlayers = viewRef.current?.players ?? [];
        const entries = msg.events.map((ev) => ({
          id: eventCounter.current++,
          text: formatEventEs(ev, currentPlayers),
        }));
        setFeed((prev) => [...entries.reverse(), ...prev].slice(0, 20));
        break;
      }
      case "game_finished":
        setWinnerBanner({
          winnerName: msg.winner_name,
          reason: msg.reason,
        });
        break;
      case "error":
        setError(msg.message);
        break;
      case "pong":
        break;
    }
  };

  const resetMatchState = () => {
    setView(null);
    setValidActions([]);
    setFeed([]);
    setWinnerBanner(null);
    setError(null);
  };

  const startOfflineMatch = async (
    botCount: number,
    difficulty: BotDifficulty
  ) => {
    offlineRef.current?.disconnect();
    resetMatchState();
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
  };

  const connectOnline = async () => {
    setError(null);
    wsRef.current?.disconnect();

    const ws = new WebSocketTransport();
    wsRef.current = ws;
    ws.subscribe(handleServerMessage);
    ws.subscribeConnection(setWsConnected);

    try {
      await ws.connect(serverUrl);
      ws.sendMessage({ type: "list_public_rooms" });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const enterOnlineLobby = () => {
    setMode("online");
    setError(null);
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

  const exitTable = () => {
    if (mode === "offline") {
      offlineRef.current?.disconnect();
      resetMatchState();
      setScreen("hub");
    } else {
      wsRef.current?.sendMessage({ type: "leave_room" });
      setRoom(null);
      setMyPlayerId(null);
      resetMatchState();
      setScreen("online-lobby");
      wsRef.current?.sendMessage({ type: "list_public_rooms" });
    }
  };

  return (
    <div className="min-h-screen w-full">
      {screen === "hub" && (
        <GameHubView
          playerName={playerName}
          onChangePlayerName={setPlayerName}
          serverUrl={serverUrl}
          onSelectOffline={() => {
            setError(null);
            setScreen("offline-setup");
          }}
          onSelectOnline={enterOnlineLobby}
          onOpenRules={() => setRulesOpen(true)}
        />
      )}

      {screen === "offline-setup" && (
        <OfflineSetupView
          playerName={playerName}
          onBack={() => {
            setError(null);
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
          error={error}
          onConnect={connectOnline}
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
            if (wsConnected) {
              wsRef.current?.sendMessage({ type: "list_public_rooms" });
            } else {
              void fetchPublicRooms(serverUrl)
                .then(setPublicRooms)
                .catch(() => {});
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
            setRoom(null);
            setMyPlayerId(null);
          }}
          onBack={() => {
            wsRef.current?.disconnect();
            setRoom(null);
            setScreen("hub");
          }}
        />
      )}

      {screen === "table" && view && (
        <GameTableView
          mode={mode}
          view={view}
          validActions={validActions}
          feed={feed}
          winnerBanner={winnerBanner}
          error={error}
          onAction={handleAction}
          onExit={exitTable}
        />
      )}

      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </div>
  );
}
