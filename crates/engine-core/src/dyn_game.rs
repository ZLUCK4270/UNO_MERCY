use serde_json::Value;

use crate::game::BoardGame;
use crate::types::{GameError, GameStatus, PlayerId};

/// Object-safe wrapper around [`BoardGame`] using JSON serialization at the boundary.
///
/// This allows the future WebSocket server and Tauri host to manage heterogeneous games
/// behind `Box<dyn DynBoardGame>` without duplicating lobby or transport logic.
pub trait DynBoardGame: Send + Sync {
    fn game_id(&self) -> &'static str;
    fn status(&self) -> GameStatus;
    fn current_turn(&self) -> Option<PlayerId>;
    fn active_players(&self) -> Vec<PlayerId>;
    fn apply_action_json(
        &mut self,
        player: PlayerId,
        action: Value,
    ) -> Result<Vec<Value>, GameError>;
    fn view_for_json(&self, player: PlayerId) -> Result<Value, GameError>;
    fn valid_actions_json(&self, player: PlayerId) -> Result<Vec<Value>, GameError>;
}

/// Explicit newtype adapter implementing [`DynBoardGame`] for any [`BoardGame`].
///
/// Using an explicit adapter avoids method-name ambiguity (`status`, `current_turn`,
/// `active_players`) when callers have both [`BoardGame`] and [`DynBoardGame`] in scope.
pub struct DynGameAdapter<G>(pub G);

pub fn into_dyn_game<G: BoardGame + 'static>(game: G) -> Box<dyn DynBoardGame> {
    Box::new(DynGameAdapter(game))
}

impl<G: BoardGame> DynBoardGame for DynGameAdapter<G> {
    fn game_id(&self) -> &'static str {
        G::meta().id
    }

    fn status(&self) -> GameStatus {
        self.0.status()
    }

    fn current_turn(&self) -> Option<PlayerId> {
        self.0.current_turn()
    }

    fn active_players(&self) -> Vec<PlayerId> {
        self.0.active_players()
    }

    fn apply_action_json(
        &mut self,
        player: PlayerId,
        action: Value,
    ) -> Result<Vec<Value>, GameError> {
        let parsed: G::Action = serde_json::from_value(action)
            .map_err(|err| GameError::SerializationError(err.to_string()))?;
        let events = self.0.apply_action(player, parsed)?;
        events
            .into_iter()
            .map(|ev| {
                serde_json::to_value(ev)
                    .map_err(|err| GameError::SerializationError(err.to_string()))
            })
            .collect()
    }

    fn view_for_json(&self, player: PlayerId) -> Result<Value, GameError> {
        let view = self.0.view_for(player)?;
        serde_json::to_value(view).map_err(|err| GameError::SerializationError(err.to_string()))
    }

    fn valid_actions_json(&self, player: PlayerId) -> Result<Vec<Value>, GameError> {
        self.0
            .valid_actions(player)
            .into_iter()
            .map(|act| {
                serde_json::to_value(act)
                    .map_err(|err| GameError::SerializationError(err.to_string()))
            })
            .collect()
    }
}
