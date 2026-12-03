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
}

impl AppState {
    pub fn new(db: Database) -> Self {
        Self {
            rooms: RwLock::new(HashMap::new()),
            connections: RwLock::new(HashMap::new()),
            db,
            bot_delay_scale: 1.0,
        }
    }

    pub fn with_bot_delay_scale(mut self, scale: f64) -> Self {
        self.bot_delay_scale = scale.max(0.0);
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

    pub async fn unregister_connection(&self, conn_id: &str) {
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
        &self,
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
                }],
                active_game: None,
                match_recorded: false,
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
        });
    }

    pub async fn join_room(&self, conn_id: &str, raw_code: String, player_name: String) {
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

        let (player_id, summary, recipients) = {
            let mut room = room_arc.lock().await;
            if room.active_game.is_some() {
                self.send_error(conn_id, "game_already_started", "La partida ya comenzó")
                    .await;
                return;
            }
            if room.seats.len() >= room.max_players {
                self.send_error(conn_id, "room_full", "La sala está llena")
                    .await;
                return;
            }

            let pid = PlayerId(room.next_player_id);
            room.next_player_id += 1;
            let clean_name = Self::sanitize_name(&player_name, &format!("Jugador {}", pid.0 + 1));

            room.seats.push(RoomSeat {
                id: pid,
                name: clean_name,
                kind: PlayerKind::Human,
                connection_id: Some(conn_id.to_string()),
                sender: Some(sender.clone()),
            });

            let summary = room.summary();
            let recipients = room.human_senders();
            (pid, summary, recipients)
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
                });
            } else {
                let _ = tx.send(ServerMessage::RoomUpdated {
                    room: summary.clone(),
                });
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

        let (summary, recipients) = {
            let mut room = room_arc.lock().await;
            if room.host_id != pid {
                self.send_error(conn_id, "not_host", "Solo el anfitrión puede agregar bots")
                    .await;
                return;
            }
            if room.active_game.is_some() {
                self.send_error(conn_id, "game_already_started", "La partida ya comenzó")
                    .await;
                return;
            }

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
                });
                bot_num += 1;
            }
            (room.summary(), room.human_senders())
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

        let (summary, recipients) = {
            let mut room = room_arc.lock().await;
            if room.host_id != pid {
                self.send_error(conn_id, "not_host", "Solo el anfitrión puede quitar bots")
                    .await;
                return;
            }
            if room.active_game.is_some() {
                self.send_error(conn_id, "game_already_started", "La partida ya comenzó")
                    .await;
                return;
            }

            room.seats.retain(|s| !matches!(s.kind, PlayerKind::Bot(_)));
            (room.summary(), room.human_senders())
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

        let outbound: Vec<(mpsc::UnboundedSender<ServerMessage>, ServerMessage)> = {
            let mut room = room_arc.lock().await;
            if room.host_id != pid {
                self.send_error(
                    conn_id,
                    "not_host",
                    "Solo el anfitrión puede iniciar la partida",
                )
                .await;
                return;
            }
            if room.active_game.is_some() {
                self.send_error(
                    conn_id,
                    "game_already_started",
                    "La partida ya está en curso",
                )
                .await;
                return;
            }

            let meta = UnoNoMercyGame::meta();
            if room.seats.len() < meta.min_players {
                self.send_error(
                    conn_id,
                    "not_enough_players",
                    format!(
                        "Se necesitan al menos {} jugadores (o rellena con bots)",
                        meta.min_players
                    ),
                )
                .await;
                return;
            }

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
            let game = match UnoNoMercyGame::new_game(player_configs, UnoConfig::default(), seed) {
                Ok(g) => g,
                Err(err) => {
                    self.send_error(conn_id, "start_failed", err.to_string())
                        .await;
                    return;
                }
            };

            let active = ActiveGame::UnoNoMercy { game, bots };
            let game_id = active.game_id().to_string();
            let mut msgs = Vec::new();
            let summary = room.summary();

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
                if let Ok((view, valid_actions)) = active.view_and_actions_json(human_id) {
                    msgs.push((
                        tx,
                        ServerMessage::GameState {
                            view,
                            valid_actions,
                        },
                    ));
                }
            }

            room.active_game = Some(active);
            msgs
        };

        for (tx, msg) in outbound {
            let _ = tx.send(msg);
        }

        self.drive_bot_turns(&room_arc).await;
    }

    pub async fn handle_game_action(self: &Arc<Self>, conn_id: &str, action: Value) {
        let Some((_, pid, room_arc)) = self.get_conn_room(conn_id).await else {
            self.send_error(conn_id, "not_in_room", "No estás dentro de una sala")
                .await;
            return;
        };

        let (outbound, finished_payload) = {
            let mut room = room_arc.lock().await;
            let Some(active) = room.active_game.as_mut() else {
                self.send_error(conn_id, "game_not_started", "La partida aún no comienza")
                    .await;
                return;
            };

            let events = match active.apply_action_json(pid, action) {
                Ok(evs) => evs,
                Err(err) => {
                    self.send_error(conn_id, "invalid_action", err).await;
                    return;
                }
            };

            Self::collect_turn_updates(&mut room, events)
        };

        for (tx, msg) in outbound {
            let _ = tx.send(msg);
        }

        if let Some(payload) = finished_payload {
            self.persist_match(payload).await;
            return;
        }

        self.drive_bot_turns(&room_arc).await;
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

    async fn drive_bot_turns(&self, room_arc: &Arc<Mutex<Room>>) {
        loop {
            let next_bot = {
                let room = room_arc.lock().await;
                room.active_game.as_ref().and_then(|g| g.is_bot_turn())
            };

            let Some((bot_id, (min_ms, max_ms))) = next_bot else {
                break;
            };

            if self.bot_delay_scale > 0.0 {
                let raw_ms = StdRng::from_entropy().gen_range(min_ms..=max_ms);
                let scaled_ms = ((raw_ms as f64) * self.bot_delay_scale).round() as u64;
                if scaled_ms > 0 {
                    tokio::time::sleep(Duration::from_millis(scaled_ms)).await;
                }
            }

            let (outbound, finished_payload, keep_going) = {
                let mut room = room_arc.lock().await;
                let events = match room.active_game.as_mut() {
                    Some(active) if active.current_turn() == Some(bot_id) => {
                        match active.choose_and_apply_bot_turn(bot_id) {
                            Ok(evs) => evs,
                            Err(err) => {
                                warn!("bot turn error for {bot_id}: {err}");
                                break;
                            }
                        }
                    }
                    _ => break,
                };

                let (outbound, finished_payload) = Self::collect_turn_updates(&mut room, events);
                let keep_going = finished_payload.is_none();
                (outbound, finished_payload, keep_going)
            };

            for (tx, msg) in outbound {
                let _ = tx.send(msg);
            }

            if let Some(payload) = finished_payload {
                self.persist_match(payload).await;
                break;
            }

            if !keep_going {
                break;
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

    pub async fn detach_from_room(&self, conn_id: &str, code: &str, clear_conn: bool) {
        if clear_conn {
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

        let (should_remove_room, summary_and_recipients) = {
            let mut room = room_arc.lock().await;
            if room.active_game.is_none() {
                room.seats
                    .retain(|s| s.connection_id.as_deref() != Some(conn_id));
                let has_humans = room
                    .seats
                    .iter()
                    .any(|s| matches!(s.kind, PlayerKind::Human));
                if !has_humans {
                    (true, None)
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
                    (false, Some((room.summary(), room.human_senders())))
                }
            } else {
                for seat in &mut room.seats {
                    if seat.connection_id.as_deref() == Some(conn_id) {
                        seat.sender = None;
                        seat.connection_id = None;
                    }
                }
                let any_connected_human = room
                    .seats
                    .iter()
                    .any(|s| matches!(s.kind, PlayerKind::Human) && s.sender.is_some());
                if !any_connected_human {
                    (true, None)
                } else {
                    (false, Some((room.summary(), room.human_senders())))
                }
            }
        };

        if should_remove_room {
            self.rooms.write().await.remove(code);
        } else if let Some((summary, recipients)) = summary_and_recipients {
            for (_, tx) in recipients {
                let _ = tx.send(ServerMessage::RoomUpdated {
                    room: summary.clone(),
                });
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
