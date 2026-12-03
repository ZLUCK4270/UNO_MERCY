use std::fmt;

use serde::{de::DeserializeOwned, Serialize};

use crate::types::{GameError, GameMeta, GameStatus, PlayerConfig, PlayerId};

/// Core abstraction implemented by every game in the Game Hub.
///
/// Implementations are authoritative state machines:
/// - All rules and turn ordering are enforced inside [`BoardGame::apply_action`].
/// - Hidden information (such as opponents' hands) MUST be redacted by [`BoardGame::view_for`].
pub trait BoardGame: Send + Sync {
    type Config: Clone + Send + Sync;
    type Action: Clone + fmt::Debug + Serialize + DeserializeOwned + Send + Sync;
    type PlayerView: Clone + fmt::Debug + Serialize + Send + Sync;
    type Event: Clone + fmt::Debug + Serialize + Send + Sync;

    /// Returns static metadata for this game (identifier, display name, player limits).
    fn meta() -> GameMeta
    where
        Self: Sized;

    /// Creates a new deterministic match from player configs, game rules config, and an RNG seed.
    fn new_game(
        players: Vec<PlayerConfig>,
        config: Self::Config,
        seed: u64,
    ) -> Result<Self, GameError>
    where
        Self: Sized;

    /// Returns whether the match is still running or who won and why.
    fn status(&self) -> GameStatus;

    /// Returns the player expected to act next, or `None` if the match is finished.
    fn current_turn(&self) -> Option<PlayerId>;

    /// Returns the list of players still participating in the match.
    fn active_players(&self) -> Vec<PlayerId>;

    /// Validates and applies a player's action, returning the emitted state events.
    fn apply_action(
        &mut self,
        player: PlayerId,
        action: Self::Action,
    ) -> Result<Vec<Self::Event>, GameError>;

    /// Produces a player-specific view with all secret state from other players redacted.
    fn view_for(&self, player: PlayerId) -> Result<Self::PlayerView, GameError>;

    /// Lists all legal actions currently available to `player` (empty if not their turn).
    fn valid_actions(&self, player: PlayerId) -> Vec<Self::Action>;

    /// Convenience helper indicating whether the match has concluded.
    fn is_finished(&self) -> bool {
        matches!(self.status(), GameStatus::Finished { .. })
    }
}
