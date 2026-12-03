use rand::RngCore;

use crate::game::BoardGame;

/// Decision policy for AI bots playing a [`BoardGame`].
///
/// Bots receive only the redacted `PlayerView` and legal actions, ensuring fair play
/// without access to opponents' hidden hands or the future deck order.
pub trait BotStrategy<G: BoardGame>: Send + Sync {
    /// Selects an action from `valid_actions` given the bot's visible `view`.
    fn choose_action(
        &self,
        view: &G::PlayerView,
        valid_actions: &[G::Action],
        rng: &mut dyn RngCore,
    ) -> Option<G::Action>;

    /// Simulated thinking delay range `(min_ms, max_ms)` for natural pacing.
    fn think_delay_ms(&self) -> (u64, u64) {
        (450, 1000)
    }
}
