pub mod bot;
pub mod dyn_game;
pub mod game;
pub mod types;

pub use bot::BotStrategy;
pub use dyn_game::{into_dyn_game, DynBoardGame, DynGameAdapter};
pub use game::BoardGame;
pub use types::{
    BotDifficulty, GameError, GameMeta, GameStatus, PlayerConfig, PlayerId, PlayerKind,
};
