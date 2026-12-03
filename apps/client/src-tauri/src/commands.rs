use std::collections::HashMap;
use std::sync::Mutex;

use engine_core::{
    BoardGame, BotDifficulty, BotStrategy, GameMeta, GameStatus, PlayerConfig, PlayerId, PlayerKind,
};
use game_uno_nomercy::{UnoAction, UnoBot, UnoConfig, UnoEvent, UnoNoMercyGame, UnoPlayerView};
use rand::rngs::StdRng;
use rand::{Rng, SeedableRng};
use serde::Serialize;
use tauri::State;

pub struct OfflineMatch {
    game: UnoNoMercyGame,
    players: Vec<PlayerConfig>,
    bots: HashMap<PlayerId, UnoBot>,
    rng: StdRng,
}

#[derive(Default)]
pub struct OfflineSessionState(pub Mutex<Option<OfflineMatch>>);

#[derive(Debug, Clone, Serialize)]
pub struct OfflineMatchUpdate {
    pub view: UnoPlayerView,
    pub valid_actions: Vec<UnoAction>,
    pub events: Vec<UnoEvent>,
    pub next_bot_delay_ms: Option<u64>,
    pub winner_name: Option<String>,
    pub finish_reason: Option<String>,
}

impl OfflineMatch {
    pub fn start(
        player_name: String,
        bot_count: usize,
        difficulty: BotDifficulty,
        seed: u64,
    ) -> Result<Self, String> {
        if !(1..=5).contains(&bot_count) {
            return Err("bot_count debe estar entre 1 y 5".to_string());
        }

        let clean_name = if player_name.trim().is_empty() {
            "Jugador".to_string()
        } else {
            player_name.trim().chars().take(24).collect()
        };

        let mut players = vec![PlayerConfig {
            id: PlayerId(0),
            name: clean_name,
            kind: PlayerKind::Human,
        }];
        let mut bots = HashMap::new();
        for i in 1..=bot_count {
            let pid = PlayerId(i);
            players.push(PlayerConfig {
                id: pid,
                name: format!("Bot-{i}"),
                kind: PlayerKind::Bot(difficulty),
            });
            bots.insert(pid, UnoBot::new(difficulty));
        }

        let game = UnoNoMercyGame::new_game(players.clone(), UnoConfig::default(), seed)
            .map_err(|e| e.to_string())?;

        Ok(Self {
            game,
            players,
            bots,
            rng: StdRng::from_entropy(),
        })
    }

    fn player_name(&self, id: PlayerId) -> String {
        self.players
            .iter()
            .find(|p| p.id == id)
            .map(|p| p.name.clone())
            .unwrap_or_else(|| id.to_string())
    }

    pub fn build_update(&mut self, events: Vec<UnoEvent>) -> Result<OfflineMatchUpdate, String> {
        let view = self.game.view_for(PlayerId(0)).map_err(|e| e.to_string())?;
        let valid_actions = self.game.valid_actions(PlayerId(0));

        let (winner_name, finish_reason, next_bot_delay_ms) = match self.game.status() {
            GameStatus::Finished { winner, reason } => {
                (Some(self.player_name(winner)), Some(reason), None)
            }
            GameStatus::InProgress => {
                let delay = self.game.current_turn().and_then(|turn| {
                    self.bots.get(&turn).map(|bot| {
                        let (min_ms, max_ms) = bot.think_delay_ms();
                        self.rng.gen_range(min_ms..=max_ms)
                    })
                });
                (None, None, delay)
            }
        };

        Ok(OfflineMatchUpdate {
            view,
            valid_actions,
            events,
            next_bot_delay_ms,
            winner_name,
            finish_reason,
        })
    }

    pub fn apply_human_action(&mut self, action: UnoAction) -> Result<OfflineMatchUpdate, String> {
        let events = self
            .game
            .apply_action(PlayerId(0), action)
            .map_err(|e| e.to_string())?;
        self.build_update(events)
    }

    pub fn step_bot(&mut self) -> Result<OfflineMatchUpdate, String> {
        if self.game.is_finished() {
            return self.build_update(Vec::new());
        }
        let turn = self
            .game
            .current_turn()
            .ok_or_else(|| "la partida ya terminó".to_string())?;
        let bot = self
            .bots
            .get(&turn)
            .copied()
            .ok_or_else(|| "el turno actual pertenece al jugador humano".to_string())?;

        let bot_view = self.game.view_for(turn).map_err(|e| e.to_string())?;
        let valid = self.game.valid_actions(turn);
        let action = bot
            .choose_action(&bot_view, &valid, &mut self.rng)
            .ok_or_else(|| "el bot no encontró una acción válida".to_string())?;
        let events = self
            .game
            .apply_action(turn, action)
            .map_err(|e| e.to_string())?;
        self.build_update(events)
    }
}

#[tauri::command]
pub fn list_games() -> Vec<GameMeta> {
    vec![UnoNoMercyGame::meta()]
}

#[tauri::command]
pub fn start_offline_match(
    state: State<'_, OfflineSessionState>,
    player_name: String,
    bot_count: usize,
    difficulty: BotDifficulty,
) -> Result<OfflineMatchUpdate, String> {
    let seed: u64 = StdRng::from_entropy().gen();
    let mut session = OfflineMatch::start(player_name, bot_count, difficulty, seed)?;
    let update = session.build_update(Vec::new())?;

    let mut guard = state.0.lock().map_err(|e| e.to_string())?;
    *guard = Some(session);
    Ok(update)
}

#[tauri::command]
pub fn submit_offline_action(
    state: State<'_, OfflineSessionState>,
    action: UnoAction,
) -> Result<OfflineMatchUpdate, String> {
    let mut guard = state.0.lock().map_err(|e| e.to_string())?;
    let session = guard
        .as_mut()
        .ok_or_else(|| "no hay partida offline activa".to_string())?;
    session.apply_human_action(action)
}

#[tauri::command]
pub fn step_offline_bot(
    state: State<'_, OfflineSessionState>,
) -> Result<OfflineMatchUpdate, String> {
    let mut guard = state.0.lock().map_err(|e| e.to_string())?;
    let session = guard
        .as_mut()
        .ok_or_else(|| "no hay partida offline activa".to_string())?;
    session.step_bot()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn offline_match_session_plays_to_completion() {
        let mut session =
            OfflineMatch::start("Luciano".to_string(), 3, BotDifficulty::Hard, 2026).unwrap();
        let mut update = session.build_update(Vec::new()).unwrap();
        assert_eq!(update.view.players.len(), 4);
        assert_eq!(update.view.my_hand.len(), 7);

        for _ in 0..2000 {
            if update.winner_name.is_some() {
                break;
            }
            if update.view.current_turn == Some(PlayerId(0)) {
                let act = update.valid_actions[0].clone();
                update = session.apply_human_action(act).unwrap();
            } else {
                update = session.step_bot().unwrap();
            }
        }

        assert!(update.winner_name.is_some());
    }
}
