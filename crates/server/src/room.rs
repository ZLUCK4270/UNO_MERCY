use std::collections::HashMap;
use std::sync::Arc;
use std::time::Duration;

use engine_core::{
    BoardGame, BotDifficulty, BotStrategy, GameStatus, PlayerConfig, PlayerId, PlayerKind,
};
use game_uno_nomercy::{UnoBot, UnoConfig, UnoNoMercyGame};
use rand::rngs::StdRng;
use rand::{Rng, SeedableRng};
use serde_json::Value;
use tokio::sync::{mpsc, Mutex, RwLock};
use tracing::warn;
use uuid::Uuid;

use crate::db::Database;
use crate::protocol::{ClientMessage, RoomPlayerInfo, RoomSummary, ServerMessage};

const CODE_ALPHABET: &[u8] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

#[derive(Clone)]
pub struct ConnectionHandle {
    pub sender: mpsc::UnboundedSender<ServerMessage>,
    pub room_code: Option<String>,
    pub player_id: Option<PlayerId>,
}

struct RoomSeat {
    id: PlayerId,
    name: String,
    kind: PlayerKind,
    connection_id: Option<String>,
    sender: Option<mpsc::UnboundedSender<ServerMessage>>,
    reconnect_token: Option<String>,
}

enum ActiveGame {
    UnoNoMercy {
        game: UnoNoMercyGame,
        bots: HashMap<PlayerId, UnoBot>,
    },
}

impl ActiveGame {
    fn game_id(&self) -> &'static str {
        match self {
            ActiveGame::UnoNoMercy { .. } => UnoNoMercyGame::meta().id,
        }
    }

    fn status(&self) -> GameStatus {
        match self {
            ActiveGame::UnoNoMercy { game, .. } => game.status(),
        }
    }

    fn current_turn(&self) -> Option<PlayerId> {
        match self {
            ActiveGame::UnoNoMercy { game, .. } => game.current_turn(),
        }
    }

    fn is_bot_turn(&self) -> Option<(PlayerId, (u64, u64))> {
        let turn = self.current_turn()?;
        match self {
            ActiveGame::UnoNoMercy { bots, .. } => {
                bots.get(&turn).map(|b| (turn, b.think_delay_ms()))
            }
        }
    }

    fn is_bot_controlled(&self, player: PlayerId) -> bool {
        match self {
            ActiveGame::UnoNoMercy { bots, .. } => bots.contains_key(&player),
        }
    }

    fn set_bot_takeover(&mut self, player: PlayerId, difficulty: BotDifficulty) {
        match self {
            ActiveGame::UnoNoMercy { bots, .. } => {
                bots.insert(player, UnoBot::new(difficulty));
            }
        }
    }

    fn clear_bot_takeover(&mut self, player: PlayerId) {
        match self {
            ActiveGame::UnoNoMercy { bots, .. } => {
                bots.remove(&player);
            }
        }
    }

    fn view_and_actions_json(&self, player: PlayerId) -> Result<(Value, Vec<Value>), String> {
        match self {
            ActiveGame::UnoNoMercy { game, .. } => {
                let view = game.view_for(player).map_err(|e| e.to_string())?;
                let view_json = serde_json::to_value(view).map_err(|e| e.to_string())?;
                let actions_json = game
                    .valid_actions(player)
                    .into_iter()
                    .map(serde_json::to_value)
                    .collect::<Result<Vec<_>, _>>()
                    .map_err(|e| e.to_string())?;
                Ok((view_json, actions_json))
            }
        }
    }

    fn apply_action_json(&mut self, player: PlayerId, action: Value) -> Result<Vec<Value>, String> {
        match self {
            ActiveGame::UnoNoMercy { game, .. } => {
                let parsed = serde_json::from_value(action).map_err(|e| e.to_string())?;
                let events = game
                    .apply_action(player, parsed)
                    .map_err(|e| e.to_string())?;
                events
                    .into_iter()
                    .map(serde_json::to_value)
                    .collect::<Result<Vec<_>, _>>()
                    .map_err(|e| e.to_string())
            }
        }
    }

    fn choose_and_apply_bot_turn(&mut self, bot_id: PlayerId) -> Result<Vec<Value>, String> {
        match self {
            ActiveGame::UnoNoMercy { game, bots } => {
                let bot = bots
                    .get(&bot_id)
                    .ok_or_else(|| format!("bot {bot_id} not found"))?;
                let view = game.view_for(bot_id).map_err(|e| e.to_string())?;
                let valid = game.valid_actions(bot_id);
                let mut rng = StdRng::from_entropy();
                let action = bot
                    .choose_action(&view, &valid, &mut rng)
                    .ok_or_else(|| format!("bot {bot_id} had no valid action"))?;
                let events = game
                    .apply_action(bot_id, action)
                    .map_err(|e| e.to_string())?;
                events
                    .into_iter()
                    .map(serde_json::to_value)
                    .collect::<Result<Vec<_>, _>>()
                    .map_err(|e| e.to_string())
            }
        }
    }
}

pub struct Room {
    code: String,
    game_id: String,
    is_public: bool,
    host_id: PlayerId,
    max_players: usize,
    next_player_id: usize,
    seats: Vec<RoomSeat>,
    active_game: Option<ActiveGame>,
    match_recorded: bool,
    active_bot_driver_id: Option<u64>,
    next_bot_driver_id: u64,
    game_generation: u64,
}

impl Room {
    fn summary(&self) -> RoomSummary {
        RoomSummary {
            code: self.code.clone(),
            game_id: self.game_id.clone(),
            is_public: self.is_public,
            started: self.active_game.is_some(),
            player_count: self.seats.len(),
            max_players: self.max_players,
            players: self
                .seats
                .iter()
                .map(|s| RoomPlayerInfo {
                    id: s.id,
                    name: s.name.clone(),
                    kind: s.kind,
                    is_host: s.id == self.host_id,
                    connected: match s.kind {
                        PlayerKind::Bot(_) => true,
                        PlayerKind::Human => s.sender.is_some(),
                    },
                })
                .collect(),
        }
    }

    fn has_connected_human(&self) -> bool {
        self.seats
            .iter()
            .any(|s| matches!(s.kind, PlayerKind::Human) && s.sender.is_some())
    }

    fn release_bot_driver(&mut self, driver_id: u64) {
        if self.active_bot_driver_id == Some(driver_id) {
            self.active_bot_driver_id = None;
        }
    }

    fn human_senders(&self) -> Vec<(PlayerId, mpsc::UnboundedSender<ServerMessage>)> {
        self.seats
            .iter()
            .filter_map(|s| match s.kind {
                PlayerKind::Human => s.sender.as_ref().map(|tx| (s.id, tx.clone())),
                PlayerKind::Bot(_) => None,
            })
            .collect()
    }

    fn player_name(&self, id: PlayerId) -> String {
        self.seats
            .iter()
            .find(|s| s.id == id)
            .map(|s| s.name.clone())
            .unwrap_or_else(|| id.to_string())
    }

    fn participant_names(&self) -> Vec<String> {
        self.seats.iter().map(|s| s.name.clone()).collect()
    }
}

struct FinishRecordPayload {
    room_code: String,
    game_id: String,
    winner_name: String,
    reason: String,
    participants: Vec<String>,
}

/// Shared application state used by HTTP and WebSocket handlers.
pub struct AppState {
    pub rooms: RwLock<HashMap<String, Arc<Mutex<Room>>>>,
    pub connections: RwLock<HashMap<String, ConnectionHandle>>,
    pub db: Database,
    pub bot_delay_scale: f64,
    pub disconnect_grace_secs: u64,
}

impl AppState {
    pub fn new(db: Database) -> Self {
        Self {
            rooms: RwLock::new(HashMap::new()),
            connections: RwLock::new(HashMap::new()),
            db,
            bot_delay_scale: 1.0,
            disconnect_grace_secs: 120,
        }
    }

    pub fn with_bot_delay_scale(mut self, scale: f64) -> Self {
        self.bot_delay_scale = scale.max(0.0);
        self
    }

    pub fn with_disconnect_grace_secs(mut self, secs: u64) -> Self {
        self.disconnect_grace_secs = secs;
        self
    }

    pub async fn register_connection(
        &self,
        conn_id: String,
        sender: mpsc::UnboundedSender<ServerMessage>,
    ) {
        self.connections.write().await.insert(
            conn_id,
            ConnectionHandle {
                sender,
                room_code: None,
                player_id: None,
            },
        );
    }

    pub async fn unregister_connection(self: &Arc<Self>, conn_id: &str) {
        let removed = self.connections.write().await.remove(conn_id);
        if let Some(handle) = removed {
            if let Some(code) = handle.room_code {
                self.detach_from_room(conn_id, &code, false).await;
            }
        }
    }

    pub async fn list_public_rooms(&self) -> Vec<RoomSummary> {
        let room_arcs: Vec<Arc<Mutex<Room>>> = {
            let guard = self.rooms.read().await;
            guard.values().cloned().collect()
        };

        let mut list = Vec::new();
        for room_arc in room_arcs {
            let room = room_arc.lock().await;
            if room.is_public && room.active_game.is_none() && room.seats.len() < room.max_players {
                list.push(room.summary());
            }
        }
        list.sort_by(|a, b| a.code.cmp(&b.code));
        list
    }

    async fn send_to_conn(&self, conn_id: &str, msg: ServerMessage) {
        if let Some(conn) = self.connections.read().await.get(conn_id) {
            let _ = conn.sender.send(msg);
        }
    }

    async fn send_error(&self, conn_id: &str, code: &str, message: impl Into<String>) {
        self.send_to_conn(
            conn_id,
            ServerMessage::Error {
                code: code.to_string(),
                message: message.into(),
            },
        )
        .await;
    }

    fn generate_room_code(existing: &HashMap<String, Arc<Mutex<Room>>>) -> String {
        let mut rng = StdRng::from_entropy();
        loop {
            let code: String = (0..6)
                .map(|_| {
                    let idx = rng.gen_range(0..CODE_ALPHABET.len());
                    CODE_ALPHABET[idx] as char
                })
                .collect();
            if !existing.contains_key(&code) {
                return code;
            }
        }
    }

    fn sanitize_name(raw: &str, fallback: &str) -> String {
        let trimmed = raw.trim();
        if trimmed.is_empty() {
            fallback.to_string()
        } else {
            trimmed.chars().take(24).collect()
        }
    }

    pub async fn create_room(
        self: &Arc<Self>,
        conn_id: &str,
        player_name: String,
        game_id: String,
        is_public: bool,
        max_players: usize,
    ) {
        if game_id != UnoNoMercyGame::meta().id {
            self.send_error(
                conn_id,
                "unsupported_game",
                format!("Juego no soportado: {game_id}"),
            )
            .await;
            return;
        }

        let meta = UnoNoMercyGame::meta();
        if max_players < meta.min_players || max_players > meta.max_players {
            self.send_error(
                conn_id,
                "invalid_max_players",
                format!(
                    "max_players debe estar entre {} y {}",
                    meta.min_players, meta.max_players
                ),
            )
            .await;
            return;
        }

        // Leave previous room if any.
        let prev_room = self
            .connections
            .read()
            .await
            .get(conn_id)
            .and_then(|c| c.room_code.clone());
        if let Some(prev) = prev_room {
            self.detach_from_room(conn_id, &prev, true).await;
        }

        let sender = match self.connections.read().await.get(conn_id) {
            Some(c) => c.sender.clone(),
            None => return,
        };

        let host_id = PlayerId(0);
        let clean_name = Self::sanitize_name(&player_name, "Anfitrión");
        let reconnect_token = Uuid::new_v4().to_string();
        let (code, summary) = {
            let mut rooms = self.rooms.write().await;
            let code = Self::generate_room_code(&rooms);
            let room = Room {
                code: code.clone(),
                game_id,
                is_public,
                host_id,
                max_players,
                next_player_id: 1,
                seats: vec![RoomSeat {
                    id: host_id,
                    name: clean_name,
                    kind: PlayerKind::Human,
                    connection_id: Some(conn_id.to_string()),
                    sender: Some(sender.clone()),
                    reconnect_token: Some(reconnect_token.clone()),
                }],
                active_game: None,
                match_recorded: false,
                active_bot_driver_id: None,
                next_bot_driver_id: 0,
                game_generation: 0,
            };
            let summary = room.summary();
            rooms.insert(code.clone(), Arc::new(Mutex::new(room)));
            (code, summary)
        };

        if let Some(conn) = self.connections.write().await.get_mut(conn_id) {
            conn.room_code = Some(code);
            conn.player_id = Some(host_id);
        }

        let _ = sender.send(ServerMessage::RoomCreated {
            room: summary,
            your_player_id: host_id,
            reconnect_token: Some(reconnect_token),
        });
    }

    pub async fn join_room(self: &Arc<Self>, conn_id: &str, raw_code: String, player_name: String) {
        let code = raw_code.trim().to_uppercase();
        let prev_room = self
            .connections
            .read()
            .await
            .get(conn_id)
            .and_then(|c| c.room_code.clone());
        if let Some(prev) = prev_room {
            self.detach_from_room(conn_id, &prev, true).await;
        }

        let sender = match self.connections.read().await.get(conn_id) {
            Some(c) => c.sender.clone(),
            None => return,
        };

        let room_arc = {
            let rooms = self.rooms.read().await;
            rooms.get(&code).cloned()
        };

        let Some(room_arc) = room_arc else {
            self.send_error(
                conn_id,
                "room_not_found",
                format!("No existe la sala {code}"),
            )
            .await;
            return;
        };

        let join_result = {
            let mut room = room_arc.lock().await;
            if room.active_game.is_some() {
                Err(("game_already_started", "La partida ya comenzó"))
            } else if room.seats.len() >= room.max_players {
                Err(("room_full", "La sala está llena"))
            } else {
                let pid = PlayerId(room.next_player_id);
                room.next_player_id += 1;
                let clean_name =
                    Self::sanitize_name(&player_name, &format!("Jugador {}", pid.0 + 1));
                let token = Uuid::new_v4().to_string();

                room.seats.push(RoomSeat {
                    id: pid,
                    name: clean_name,
                    kind: PlayerKind::Human,
                    connection_id: Some(conn_id.to_string()),
                    sender: Some(sender.clone()),
                    reconnect_token: Some(token.clone()),
                });

                let summary = room.summary();
                let recipients = room.human_senders();
                Ok((pid, token, summary, recipients))
            }
        };

        let (player_id, reconnect_token, summary, recipients) = match join_result {
            Ok(data) => data,
            Err((err_code, msg)) => {
                self.send_error(conn_id, err_code, msg).await;
                return;
            }
        };

        if let Some(conn) = self.connections.write().await.get_mut(conn_id) {
            conn.room_code = Some(code);
            conn.player_id = Some(player_id);
        }

        for (id, tx) in recipients {
            if id == player_id {
                let _ = tx.send(ServerMessage::RoomJoined {
                    room: summary.clone(),
                    your_player_id: player_id,
                    reconnect_token: Some(reconnect_token.clone()),
                });
            } else {
                let _ = tx.send(ServerMessage::RoomUpdated {
                    room: summary.clone(),
                });
            }
        }
    }

    pub async fn reconnect_room(
        self: &Arc<Self>,
        conn_id: &str,
        raw_code: String,
        reconnect_token: String,
    ) {
        let code = raw_code.trim().to_uppercase();
        let token = reconnect_token.trim().to_string();
        if code.is_empty() || token.is_empty() {
            self.send_error(
                conn_id,
                "invalid_reconnect_token",
                "Código o token de reconexión inválido",
            )
            .await;
            return;
        }

        let prev_room = self
            .connections
            .read()
            .await
            .get(conn_id)
            .and_then(|c| c.room_code.clone());
        if let Some(prev) = prev_room {
            if prev != code {
                self.detach_from_room(conn_id, &prev, true).await;
            }
        }

        let sender = match self.connections.read().await.get(conn_id) {
            Some(c) => c.sender.clone(),
            None => return,
        };

        let room_arc = {
            let rooms = self.rooms.read().await;
            rooms.get(&code).cloned()
        };

        let Some(room_arc) = room_arc else {
            self.send_error(
                conn_id,
                "room_not_found",
                format!("La sala {code} ya no existe"),
            )
            .await;
            return;
        };

        enum ReconnectOutcome {
            InvalidToken,
            Attached {
                seat_id: PlayerId,
                old_conn_id: Option<String>,
                outbound: Vec<(mpsc::UnboundedSender<ServerMessage>, ServerMessage)>,
                resume_bots: bool,
            },
        }

        let outcome = {
            let mut room = room_arc.lock().await;
            if let Some(idx) = room.seats.iter().position(|s| {
                matches!(s.kind, PlayerKind::Human)
                    && s.reconnect_token.as_deref() == Some(token.as_str())
            }) {
                let seat_id = room.seats[idx].id;
                let old_conn_id = room.seats[idx].connection_id.take();
                room.seats[idx].connection_id = Some(conn_id.to_string());
                room.seats[idx].sender = Some(sender.clone());

                if let Some(active) = room.active_game.as_mut() {
                    active.clear_bot_takeover(seat_id);
                }

                let summary = room.summary();
                let mut outbound = Vec::new();
                outbound.push((
                    sender.clone(),
                    ServerMessage::RoomJoined {
                        room: summary.clone(),
                        your_player_id: seat_id,
                        reconnect_token: Some(token),
                    },
                ));

                for (other_id, tx) in room.human_senders() {
                    if other_id != seat_id {
                        outbound.push((
                            tx,
                            ServerMessage::RoomUpdated {
                                room: summary.clone(),
                            },
                        ));
                    }
                }

                let mut resume_bots = false;
                if let Some(active) = room.active_game.as_ref() {
                    let game_id = active.game_id().to_string();
                    outbound.push((
                        sender.clone(),
                        ServerMessage::GameStarted {
                            game_id,
                            your_player_id: seat_id,
                        },
                    ));
                    if let Ok((view, valid_actions)) = active.view_and_actions_json(seat_id) {
                        outbound.push((
                            sender.clone(),
                            ServerMessage::GameState {
                                view,
                                valid_actions,
                            },
                        ));
                    }
                    match active.status() {
                        GameStatus::Finished { winner, reason } => {
                            let winner_name = room.player_name(winner);
                            outbound.push((
                                sender,
                                ServerMessage::GameFinished {
                                    winner,
                                    winner_name,
                                    reason,
                                },
                            ));
                        }
                        GameStatus::InProgress => {
                            resume_bots = true;
                        }
                    }
                }

                ReconnectOutcome::Attached {
                    seat_id,
                    old_conn_id,
                    outbound,
                    resume_bots,
                }
            } else {
                ReconnectOutcome::InvalidToken
            }
        };

        match outcome {
            ReconnectOutcome::InvalidToken => {
                self.send_error(
                    conn_id,
                    "invalid_reconnect_token",
                    "Tu sesión en esa sala expiró o es inválida",
                )
                .await;
            }
            ReconnectOutcome::Attached {
                seat_id,
                old_conn_id,
                outbound,
                resume_bots,
            } => {
                {
                    let mut conns = self.connections.write().await;
                    if let Some(old_id) = old_conn_id {
                        if old_id != conn_id {
                            if let Some(old_handle) = conns.get_mut(&old_id) {
                                old_handle.room_code = None;
                                old_handle.player_id = None;
                            }
                        }
                    }
                    if let Some(conn) = conns.get_mut(conn_id) {
                        conn.room_code = Some(code);
                        conn.player_id = Some(seat_id);
                    }
                }

                for (tx, msg) in outbound {
                    let _ = tx.send(msg);
                }

                if resume_bots {
                    self.spawn_bot_driver(Arc::clone(&room_arc));
                }
            }
        }
    }

    async fn get_conn_room(&self, conn_id: &str) -> Option<(String, PlayerId, Arc<Mutex<Room>>)> {
        let (code, pid) = {
            let conns = self.connections.read().await;
            let conn = conns.get(conn_id)?;
            (conn.room_code.clone()?, conn.player_id?)
        };
        let room_arc = self.rooms.read().await.get(&code).cloned()?;
        Some((code, pid, room_arc))
    }

    pub async fn fill_with_bots(&self, conn_id: &str, difficulty: BotDifficulty) {
        let Some((_, pid, room_arc)) = self.get_conn_room(conn_id).await else {
            self.send_error(conn_id, "not_in_room", "No estás dentro de una sala")
                .await;
            return;
        };

        let result = {
            let mut room = room_arc.lock().await;
            if room.host_id != pid {
                Err(("not_host", "Solo el anfitrión puede agregar bots"))
            } else if room.active_game.is_some() {
                Err(("game_already_started", "La partida ya comenzó"))
            } else {
                let mut bot_num = room
                    .seats
                    .iter()
                    .filter(|s| matches!(s.kind, PlayerKind::Bot(_)))
                    .count()
                    + 1;
                while room.seats.len() < room.max_players {
                    let bot_id = PlayerId(room.next_player_id);
                    room.next_player_id += 1;
                    room.seats.push(RoomSeat {
                        id: bot_id,
                        name: format!("Bot-{bot_num}"),
                        kind: PlayerKind::Bot(difficulty),
                        connection_id: None,
                        sender: None,
                        reconnect_token: None,
                    });
                    bot_num += 1;
                }
                Ok((room.summary(), room.human_senders()))
            }
        };

        let (summary, recipients) = match result {
            Ok(data) => data,
            Err((code, msg)) => {
                self.send_error(conn_id, code, msg).await;
                return;
            }
        };

        for (_, tx) in recipients {
            let _ = tx.send(ServerMessage::RoomUpdated {
                room: summary.clone(),
            });
        }
    }

    pub async fn remove_bots(&self, conn_id: &str) {
        let Some((_, pid, room_arc)) = self.get_conn_room(conn_id).await else {
            self.send_error(conn_id, "not_in_room", "No estás dentro de una sala")
                .await;
            return;
        };

        let result = {
            let mut room = room_arc.lock().await;
            if room.host_id != pid {
                Err(("not_host", "Solo el anfitrión puede quitar bots"))
            } else if room.active_game.is_some() {
                Err(("game_already_started", "La partida ya comenzó"))
            } else {
                room.seats.retain(|s| !matches!(s.kind, PlayerKind::Bot(_)));
                Ok((room.summary(), room.human_senders()))
            }
        };

        let (summary, recipients) = match result {
            Ok(data) => data,
            Err((code, msg)) => {
                self.send_error(conn_id, code, msg).await;
                return;
            }
        };

        for (_, tx) in recipients {
            let _ = tx.send(ServerMessage::RoomUpdated {
                room: summary.clone(),
            });
        }
    }

    pub async fn start_game(self: &Arc<Self>, conn_id: &str) {
        let Some((_, pid, room_arc)) = self.get_conn_room(conn_id).await else {
            self.send_error(conn_id, "not_in_room", "No estás dentro de una sala")
                .await;
            return;
        };

        let start_result = {
            let mut room = room_arc.lock().await;
            let meta = UnoNoMercyGame::meta();
            if room.host_id != pid {
                Err((
                    "not_host",
                    "Solo el anfitrión puede iniciar la partida".to_string(),
                ))
            } else if room.active_game.is_some() {
                Err((
                    "game_already_started",
                    "La partida ya está en curso".to_string(),
                ))
            } else if room.seats.len() < meta.min_players {
                Err((
                    "not_enough_players",
                    format!(
                        "Se necesitan al menos {} jugadores (o rellena con bots)",
                        meta.min_players
                    ),
                ))
            } else {
                let player_configs: Vec<PlayerConfig> = room
                    .seats
                    .iter()
                    .map(|s| PlayerConfig {
                        id: s.id,
                        name: s.name.clone(),
                        kind: s.kind,
                    })
                    .collect();

                let mut bots = HashMap::new();
                for s in &room.seats {
                    if let PlayerKind::Bot(diff) = s.kind {
                        bots.insert(s.id, UnoBot::new(diff));
                    }
                }

                let seed: u64 = StdRng::from_entropy().gen();
                match UnoNoMercyGame::new_game(player_configs, UnoConfig::default(), seed) {
                    Ok(game) => {
                        let active = ActiveGame::UnoNoMercy { game, bots };
                        let game_id = active.game_id().to_string();
                        room.game_generation += 1;
                        room.active_bot_driver_id = None;
                        room.match_recorded = false;
                        room.active_game = Some(active);

                        let mut msgs = Vec::new();
                        let summary = room.summary();
                        let active_ref = room.active_game.as_ref().expect("active_game just set");

                        for (human_id, tx) in room.human_senders() {
                            msgs.push((
                                tx.clone(),
                                ServerMessage::RoomUpdated {
                                    room: summary.clone(),
                                },
                            ));
                            msgs.push((
                                tx.clone(),
                                ServerMessage::GameStarted {
                                    game_id: game_id.clone(),
                                    your_player_id: human_id,
                                },
                            ));
                            if let Ok((view, valid_actions)) =
                                active_ref.view_and_actions_json(human_id)
                            {
                                msgs.push((
                                    tx,
                                    ServerMessage::GameState {
                                        view,
                                        valid_actions,
                                    },
                                ));
                            }
                        }

                        Ok(msgs)
                    }
                    Err(err) => Err(("start_failed", err.to_string())),
                }
            }
        };

        let outbound = match start_result {
            Ok(msgs) => msgs,
            Err((code, msg)) => {
                self.send_error(conn_id, code, msg).await;
                return;
            }
        };

        for (tx, msg) in outbound {
            let _ = tx.send(msg);
        }

        self.spawn_bot_driver(Arc::clone(&room_arc));
    }

    pub async fn rematch(self: &Arc<Self>, conn_id: &str) {
        let Some((_, pid, room_arc)) = self.get_conn_room(conn_id).await else {
            self.send_error(conn_id, "not_in_room", "No estás dentro de una sala")
                .await;
            return;
        };

        enum RematchOutcome {
            Error(&'static str, String),
            BackToLobby {
                outbound: Vec<(mpsc::UnboundedSender<ServerMessage>, ServerMessage)>,
            },
            Started {
                outbound: Vec<(mpsc::UnboundedSender<ServerMessage>, ServerMessage)>,
            },
        }

        let outcome = {
            let mut room = room_arc.lock().await;
            if room.host_id != pid {
                RematchOutcome::Error(
                    "not_host",
                    "Solo el anfitrión puede iniciar la revancha".to_string(),
                )
            } else {
                let is_finished = room
                    .active_game
                    .as_ref()
                    .is_some_and(|g| matches!(g.status(), GameStatus::Finished { .. }));
                if !is_finished {
                    RematchOutcome::Error(
                        "game_not_finished",
                        "La partida actual todavía no terminó".to_string(),
                    )
                } else {
                    // Prune disconnected human seats before restarting.
                    room.seats
                        .retain(|s| !matches!(s.kind, PlayerKind::Human) || s.sender.is_some());

                    let meta = UnoNoMercyGame::meta();
                    if room.seats.len() < meta.min_players {
                        room.active_game = None;
                        room.match_recorded = false;
                        room.game_generation += 1;
                        room.active_bot_driver_id = None;
                        let summary = room.summary();
                        let mut outbound = Vec::new();
                        for (human_id, tx) in room.human_senders() {
                            outbound.push((
                                tx.clone(),
                                ServerMessage::RoomUpdated {
                                    room: summary.clone(),
                                },
                            ));
                            if human_id == pid {
                                outbound.push((
                                    tx,
                                    ServerMessage::Error {
                                        code: "not_enough_players".to_string(),
                                        message: "Se necesitan al menos 2 jugadores conectados para la revancha; volviste al lobby".to_string(),
                                    },
                                ));
                            }
                        }
                        RematchOutcome::BackToLobby { outbound }
                    } else {
                        let player_configs: Vec<PlayerConfig> = room
                            .seats
                            .iter()
                            .map(|s| PlayerConfig {
                                id: s.id,
                                name: s.name.clone(),
                                kind: s.kind,
                            })
                            .collect();

                        let mut bots = HashMap::new();
                        for s in &room.seats {
                            if let PlayerKind::Bot(diff) = s.kind {
                                bots.insert(s.id, UnoBot::new(diff));
                            }
                        }

                        let seed: u64 = StdRng::from_entropy().gen();
                        match UnoNoMercyGame::new_game(player_configs, UnoConfig::default(), seed) {
                            Ok(game) => {
                                let active = ActiveGame::UnoNoMercy { game, bots };
                                let game_id = active.game_id().to_string();
                                room.game_generation += 1;
                                room.active_bot_driver_id = None;
                                room.match_recorded = false;
                                room.active_game = Some(active);

                                let summary = room.summary();
                                let active_ref =
                                    room.active_game.as_ref().expect("active_game just set");
                                let mut outbound = Vec::new();
                                for (human_id, tx) in room.human_senders() {
                                    outbound.push((
                                        tx.clone(),
                                        ServerMessage::RoomUpdated {
                                            room: summary.clone(),
                                        },
                                    ));
                                    outbound.push((
                                        tx.clone(),
                                        ServerMessage::GameStarted {
                                            game_id: game_id.clone(),
                                            your_player_id: human_id,
                                        },
                                    ));
                                    if let Ok((view, valid_actions)) =
                                        active_ref.view_and_actions_json(human_id)
                                    {
                                        outbound.push((
                                            tx,
                                            ServerMessage::GameState {
                                                view,
                                                valid_actions,
                                            },
                                        ));
                                    }
                                }
                                RematchOutcome::Started { outbound }
                            }
                            Err(err) => RematchOutcome::Error("start_failed", err.to_string()),
                        }
                    }
                }
            }
        };

        match outcome {
            RematchOutcome::Error(code, msg) => {
                self.send_error(conn_id, code, msg).await;
            }
            RematchOutcome::BackToLobby { outbound } => {
                for (tx, msg) in outbound {
                    let _ = tx.send(msg);
                }
            }
            RematchOutcome::Started { outbound } => {
                for (tx, msg) in outbound {
                    let _ = tx.send(msg);
                }
                self.spawn_bot_driver(Arc::clone(&room_arc));
            }
        }
    }

    pub async fn handle_game_action(self: &Arc<Self>, conn_id: &str, action: Value) {
        let Some((_, pid, room_arc)) = self.get_conn_room(conn_id).await else {
            self.send_error(conn_id, "not_in_room", "No estás dentro de una sala")
                .await;
            return;
        };

        let action_result = {
            let mut room = room_arc.lock().await;
            if let Some(active) = room.active_game.as_mut() {
                match active.apply_action_json(pid, action) {
                    Ok(evs) => Ok(Self::collect_turn_updates(&mut room, evs)),
                    Err(err) => Err(("invalid_action", err)),
                }
            } else {
                Err(("game_not_started", "La partida aún no comienza".to_string()))
            }
        };

        let (outbound, finished_payload) = match action_result {
            Ok(res) => res,
            Err((code, msg)) => {
                self.send_error(conn_id, code, msg).await;
                return;
            }
        };

        let finished = finished_payload.is_some();
        if let Some(payload) = finished_payload {
            self.persist_match(payload).await;
        }

        for (tx, msg) in outbound {
            let _ = tx.send(msg);
        }

        if finished {
            return;
        }

        self.spawn_bot_driver(Arc::clone(&room_arc));
    }

    fn collect_turn_updates(
        room: &mut Room,
        events: Vec<Value>,
    ) -> (
        Vec<(mpsc::UnboundedSender<ServerMessage>, ServerMessage)>,
        Option<FinishRecordPayload>,
    ) {
        let mut outbound = Vec::new();
        let senders = room.human_senders();

        for (_, tx) in &senders {
            outbound.push((
                tx.clone(),
                ServerMessage::GameEvents {
                    events: events.clone(),
                },
            ));
        }

        let status = {
            let Some(active) = room.active_game.as_ref() else {
                return (outbound, None);
            };
            for (human_id, tx) in &senders {
                if let Ok((view, valid_actions)) = active.view_and_actions_json(*human_id) {
                    outbound.push((
                        tx.clone(),
                        ServerMessage::GameState {
                            view,
                            valid_actions,
                        },
                    ));
                }
            }
            active.status()
        };

        let mut finish_payload = None;
        if let GameStatus::Finished { winner, reason } = status {
            let winner_name = room.player_name(winner);
            for (_, tx) in &senders {
                outbound.push((
                    tx.clone(),
                    ServerMessage::GameFinished {
                        winner,
                        winner_name: winner_name.clone(),
                        reason: reason.clone(),
                    },
                ));
            }
            if !room.match_recorded {
                room.match_recorded = true;
                let game_id = room
                    .active_game
                    .as_ref()
                    .map(|g| g.game_id().to_string())
                    .unwrap_or_else(|| room.game_id.clone());
                finish_payload = Some(FinishRecordPayload {
                    room_code: room.code.clone(),
                    game_id,
                    winner_name,
                    reason,
                    participants: room.participant_names(),
                });
            }
        }

        (outbound, finish_payload)
    }

    fn spawn_bot_driver(self: &Arc<Self>, room_arc: Arc<Mutex<Room>>) {
        let state = Arc::clone(self);
        tokio::spawn(async move {
            state.drive_bot_turns(&room_arc).await;
        });
    }

    async fn drive_bot_turns(&self, room_arc: &Arc<Mutex<Room>>) {
        let (driver_id, expected_gen) = {
            let mut room = room_arc.lock().await;
            if room.active_bot_driver_id.is_some() {
                return;
            }
            room.next_bot_driver_id += 1;
            let id = room.next_bot_driver_id;
            room.active_bot_driver_id = Some(id);
            (id, room.game_generation)
        };

        loop {
            let next_bot = {
                let mut room = room_arc.lock().await;
                if room.game_generation != expected_gen || !room.has_connected_human() {
                    room.release_bot_driver(driver_id);
                    return;
                }
                match room.active_game.as_ref().and_then(|g| g.is_bot_turn()) {
                    Some(info) => info,
                    None => {
                        room.release_bot_driver(driver_id);
                        return;
                    }
                }
            };

            let (bot_id, (min_ms, max_ms)) = next_bot;

            if self.bot_delay_scale > 0.0 {
                let raw_ms = StdRng::from_entropy().gen_range(min_ms..=max_ms);
                let scaled_ms = ((raw_ms as f64) * self.bot_delay_scale).round() as u64;
                if scaled_ms > 0 {
                    tokio::time::sleep(Duration::from_millis(scaled_ms)).await;
                }
            }

            let (outbound, finished_payload, keep_going) = {
                let mut room = room_arc.lock().await;
                if room.game_generation != expected_gen || !room.has_connected_human() {
                    room.release_bot_driver(driver_id);
                    return;
                }
                let events = match room.active_game.as_mut() {
                    Some(active)
                        if active.current_turn() == Some(bot_id)
                            && active.is_bot_controlled(bot_id) =>
                    {
                        match active.choose_and_apply_bot_turn(bot_id) {
                            Ok(evs) => evs,
                            Err(err) => {
                                warn!("bot turn error for {bot_id}: {err}");
                                room.release_bot_driver(driver_id);
                                return;
                            }
                        }
                    }
                    Some(_) => {
                        // Turn or bot takeover changed while sleeping; re-evaluate on next loop pass.
                        continue;
                    }
                    None => {
                        room.release_bot_driver(driver_id);
                        return;
                    }
                };

                let (outbound, finished_payload) = Self::collect_turn_updates(&mut room, events);
                let keep_going = finished_payload.is_none();
                if !keep_going {
                    room.release_bot_driver(driver_id);
                }
                (outbound, finished_payload, keep_going)
            };

            let finished = finished_payload.is_some();
            if let Some(payload) = finished_payload {
                self.persist_match(payload).await;
            }

            for (tx, msg) in outbound {
                let _ = tx.send(msg);
            }

            if finished || !keep_going {
                return;
            }
        }
    }

    async fn persist_match(&self, payload: FinishRecordPayload) {
        if let Err(err) = self
            .db
            .record_match(
                &payload.room_code,
                &payload.game_id,
                &payload.winner_name,
                &payload.reason,
                &payload.participants,
            )
            .await
        {
            warn!("failed to persist match record: {err}");
        }
    }

    pub async fn detach_from_room(
        self: &Arc<Self>,
        conn_id: &str,
        code: &str,
        explicit_leave: bool,
    ) {
        if explicit_leave {
            if let Some(conn) = self.connections.write().await.get_mut(conn_id) {
                conn.room_code = None;
                conn.player_id = None;
            }
        }

        let room_arc = {
            let rooms = self.rooms.read().await;
            rooms.get(code).cloned()
        };
        let Some(room_arc) = room_arc else {
            return;
        };

        enum DetachAction {
            RemoveNow,
            ScheduleGraceCleanup,
            BroadcastAndDriveBots {
                summary: RoomSummary,
                recipients: Vec<(PlayerId, mpsc::UnboundedSender<ServerMessage>)>,
                drive_bots: bool,
            },
        }

        let action = {
            let mut room = room_arc.lock().await;
            if room.active_game.is_none() {
                room.seats
                    .retain(|s| s.connection_id.as_deref() != Some(conn_id));
                let has_humans = room
                    .seats
                    .iter()
                    .any(|s| matches!(s.kind, PlayerKind::Human));
                if !has_humans {
                    DetachAction::RemoveNow
                } else {
                    if !room.seats.iter().any(|s| s.id == room.host_id) {
                        if let Some(new_host) = room
                            .seats
                            .iter()
                            .find(|s| matches!(s.kind, PlayerKind::Human))
                        {
                            room.host_id = new_host.id;
                        }
                    }
                    DetachAction::BroadcastAndDriveBots {
                        summary: room.summary(),
                        recipients: room.human_senders(),
                        drive_bots: false,
                    }
                }
            } else {
                let mut detached_seats = Vec::new();
                for seat in &mut room.seats {
                    if seat.connection_id.as_deref() == Some(conn_id) {
                        seat.sender = None;
                        seat.connection_id = None;
                        if explicit_leave {
                            seat.reconnect_token = None;
                        }
                        detached_seats.push(seat.id);
                    }
                }

                let game_in_progress = room
                    .active_game
                    .as_ref()
                    .is_some_and(|g| matches!(g.status(), GameStatus::InProgress));
                if game_in_progress {
                    if let Some(active) = room.active_game.as_mut() {
                        for pid in detached_seats {
                            active.set_bot_takeover(pid, BotDifficulty::Normal);
                        }
                    }
                }

                if !room.seats.iter().any(|s| {
                    s.id == room.host_id
                        && matches!(s.kind, PlayerKind::Human)
                        && s.sender.is_some()
                }) {
                    if let Some(new_host) = room
                        .seats
                        .iter()
                        .find(|s| matches!(s.kind, PlayerKind::Human) && s.sender.is_some())
                    {
                        room.host_id = new_host.id;
                    }
                }

                if !room.has_connected_human() {
                    if explicit_leave {
                        DetachAction::RemoveNow
                    } else {
                        DetachAction::ScheduleGraceCleanup
                    }
                } else {
                    DetachAction::BroadcastAndDriveBots {
                        summary: room.summary(),
                        recipients: room.human_senders(),
                        drive_bots: game_in_progress,
                    }
                }
            }
        };

        match action {
            DetachAction::RemoveNow => {
                self.rooms.write().await.remove(code);
            }
            DetachAction::ScheduleGraceCleanup => {
                let state = Arc::clone(self);
                let code_owned = code.to_string();
                let room_ref = Arc::clone(&room_arc);
                let grace_secs = self.disconnect_grace_secs;
                tokio::spawn(async move {
                    if grace_secs > 0 {
                        tokio::time::sleep(Duration::from_secs(grace_secs)).await;
                    }
                    let still_empty = !room_ref.lock().await.has_connected_human();
                    if still_empty {
                        let mut rooms = state.rooms.write().await;
                        if let Some(current) = rooms.get(&code_owned) {
                            if Arc::ptr_eq(current, &room_ref) {
                                rooms.remove(&code_owned);
                            }
                        }
                    }
                });
            }
            DetachAction::BroadcastAndDriveBots {
                summary,
                recipients,
                drive_bots,
            } => {
                for (_, tx) in recipients {
                    let _ = tx.send(ServerMessage::RoomUpdated {
                        room: summary.clone(),
                    });
                }
                if drive_bots {
                    self.spawn_bot_driver(Arc::clone(&room_arc));
                }
            }
        }
    }

    pub async fn handle_client_message(self: &Arc<Self>, conn_id: &str, msg: ClientMessage) {
        match msg {
            ClientMessage::CreateRoom {
                player_name,
                game_id,
                is_public,
                max_players,
            } => {
                self.create_room(conn_id, player_name, game_id, is_public, max_players)
                    .await;
            }
            ClientMessage::JoinRoom { code, player_name } => {
                self.join_room(conn_id, code, player_name).await;
            }
            ClientMessage::ReconnectRoom {
                code,
                reconnect_token,
            } => {
                self.reconnect_room(conn_id, code, reconnect_token).await;
            }
            ClientMessage::ListPublicRooms => {
                let rooms = self.list_public_rooms().await;
                self.send_to_conn(conn_id, ServerMessage::PublicRooms { rooms })
                    .await;
            }
            ClientMessage::FillWithBots { difficulty } => {
                self.fill_with_bots(conn_id, difficulty).await;
            }
            ClientMessage::RemoveBots => {
                self.remove_bots(conn_id).await;
            }
            ClientMessage::StartGame => {
                self.start_game(conn_id).await;
            }
            ClientMessage::Rematch => {
                self.rematch(conn_id).await;
            }
            ClientMessage::GameAction { action } => {
                self.handle_game_action(conn_id, action).await;
            }
            ClientMessage::LeaveRoom => {
                let prev = self
                    .connections
                    .read()
                    .await
                    .get(conn_id)
                    .and_then(|c| c.room_code.clone());
                if let Some(code) = prev {
                    self.detach_from_room(conn_id, &code, true).await;
                }
            }
            ClientMessage::Ping => {
                self.send_to_conn(conn_id, ServerMessage::Pong).await;
            }
        }
    }
}
