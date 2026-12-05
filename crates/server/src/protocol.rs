use engine_core::{BotDifficulty, PlayerId, PlayerKind};
use serde::{Deserialize, Serialize};
use serde_json::Value;

/// Public seat information inside a lobby room.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct RoomPlayerInfo {
    pub id: PlayerId,
    pub name: String,
    pub kind: PlayerKind,
    pub is_host: bool,
    pub connected: bool,
}

/// Summary of a room returned in lobby listings and room state updates.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct RoomSummary {
    pub code: String,
    pub game_id: String,
    pub is_public: bool,
    pub started: bool,
    pub player_count: usize,
    pub max_players: usize,
    pub players: Vec<RoomPlayerInfo>,
}

/// Messages sent from a client over WebSocket (`/ws`).
#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum ClientMessage {
    CreateRoom {
        player_name: String,
        game_id: String,
        is_public: bool,
        max_players: usize,
    },
    JoinRoom {
        code: String,
        player_name: String,
    },
    ReconnectRoom {
        code: String,
        reconnect_token: String,
    },
    ListPublicRooms,
    FillWithBots {
        difficulty: BotDifficulty,
    },
    RemoveBots,
    StartGame,
    Rematch,
    GameAction {
        action: Value,
    },
    LeaveRoom,
    Ping,
}

/// Messages pushed from the server to clients over WebSocket (`/ws`).
#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum ServerMessage {
    Connected {
        connection_id: String,
    },
    RoomCreated {
        room: RoomSummary,
        your_player_id: PlayerId,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        reconnect_token: Option<String>,
    },
    RoomJoined {
        room: RoomSummary,
        your_player_id: PlayerId,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        reconnect_token: Option<String>,
    },
    RoomUpdated {
        room: RoomSummary,
    },
    PublicRooms {
        rooms: Vec<RoomSummary>,
    },
    GameStarted {
        game_id: String,
        your_player_id: PlayerId,
    },
    GameState {
        view: Value,
        valid_actions: Vec<Value>,
    },
    GameEvents {
        events: Vec<Value>,
    },
    GameFinished {
        winner: PlayerId,
        winner_name: String,
        reason: String,
    },
    Error {
        code: String,
        message: String,
    },
    Pong,
}
