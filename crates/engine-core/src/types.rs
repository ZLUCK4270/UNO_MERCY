use std::fmt;

use serde::{Deserialize, Serialize};
use thiserror::Error;

/// Unique identifier for a player within a game session.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(transparent)]
pub struct PlayerId(pub usize);

impl fmt::Display for PlayerId {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "P{}", self.0)
    }
}

/// Static metadata describing a board/card game implementation.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct GameMeta {
    pub id: &'static str,
    pub name: &'static str,
    pub min_players: usize,
    pub max_players: usize,
}

/// Lifecycle status of a running or completed match.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "status", rename_all = "snake_case")]
pub enum GameStatus {
    InProgress,
    Finished { winner: PlayerId, reason: String },
}

/// Difficulty levels supported by local/server bots.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum BotDifficulty {
    Easy,
    Normal,
    Hard,
    Ruthless,
}

/// Whether a seat is controlled by a human player or a bot.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(tag = "type", content = "difficulty", rename_all = "snake_case")]
pub enum PlayerKind {
    Human,
    Bot(BotDifficulty),
}

/// Initial seat configuration passed when creating a new game instance.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PlayerConfig {
    pub id: PlayerId,
    pub name: String,
    pub kind: PlayerKind,
}

/// Standard error type returned by any [`crate::BoardGame`] implementation.
#[derive(Debug, Clone, PartialEq, Eq, Error, Serialize, Deserialize)]
#[serde(tag = "error", content = "detail", rename_all = "snake_case")]
pub enum GameError {
    #[error("invalid player count: expected between {min} and {max}, got {got}")]
    InvalidPlayerCount { min: usize, max: usize, got: usize },
    #[error("not your turn: expected {expected}, got {got}")]
    NotYourTurn { expected: PlayerId, got: PlayerId },
    #[error("game already finished")]
    GameAlreadyFinished,
    #[error("invalid action: {0}")]
    InvalidAction(String),
    #[error("invalid player: {0}")]
    InvalidPlayer(PlayerId),
    #[error("serialization error: {0}")]
    SerializationError(String),
}
