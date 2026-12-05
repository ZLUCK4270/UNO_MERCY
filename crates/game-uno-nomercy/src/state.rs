use engine_core::{PlayerId, PlayerKind};
use serde::{Deserialize, Serialize};

use crate::card::{Card, Color};

/// Play direction around the table.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Direction {
    Clockwise,
    CounterClockwise,
}

impl Direction {
    pub const fn flip(self) -> Self {
        match self {
            Direction::Clockwise => Direction::CounterClockwise,
            Direction::CounterClockwise => Direction::Clockwise,
        }
    }
}

/// How the match ended.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum WinReason {
    EmptiedHand,
    LastPlayerStanding,
}

impl WinReason {
    pub fn description_es(self) -> &'static str {
        match self {
            WinReason::EmptiedHand => "Se quedó sin cartas",
            WinReason::LastPlayerStanding => "Último jugador en pie (Mercy Rule)",
        }
    }
}

/// Strict finite-state machine phases for a turn.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "phase", rename_all = "snake_case")]
pub enum TurnPhase {
    /// Normal turn: current player may play a card, draw (if no stack), or accept a draw penalty.
    AwaitingPlay,
    /// A 7 was played: the player must choose an active opponent to swap hands with.
    AwaitingSwapTarget { player: PlayerId },
    /// A Wild Color Roulette was played: the victim must pick a color and draw until matching it.
    AwaitingRouletteColor { victim: PlayerId },
    /// Match finished.
    GameOver { winner: PlayerId, reason: WinReason },
}

/// Rules configuration for UNO Show 'Em No Mercy.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct UnoConfig {
    /// Players reaching `mercy_limit` or more cards are immediately eliminated (default: 25).
    pub mercy_limit: usize,
    /// Starting hand size dealt to each player (default: 7).
    pub initial_hand_size: usize,
}

impl Default for UnoConfig {
    fn default() -> Self {
        Self {
            mercy_limit: 25,
            initial_hand_size: 7,
        }
    }
}

/// All player-submitted actions validated by the engine.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum UnoAction {
    /// Play the card at `card_index` in the player's hand.
    /// `chosen_color` is required for Wild +4 Reverse, Wild +6, and Wild +10.
    PlayCard {
        card_index: usize,
        chosen_color: Option<Color>,
    },
    /// Draw cards until finding a playable card when `pending_draw == 0`
    /// (also passes turn if deck runs out, or eliminates via Mercy Rule).
    DrawCard,
    /// Accept and draw all `pending_draw` cards from an active draw stack.
    AcceptPenalty,
    /// Declare "UNO!" right before playing down to 1 card (2 cards in hand) or while still unguarded at 1 card.
    CallUno,
    /// Catch an opponent who dropped to 1 card without calling UNO (+2 penalty to target).
    CatchUno { target: PlayerId },
    /// Choose the target player for a hand swap after playing a 7.
    ChooseSwapTarget { target: PlayerId },
    /// Choose the target color when hit by a Wild Color Roulette.
    ChooseRouletteColor { color: Color },
}

/// Domain events emitted by `UnoNoMercyGame::apply_action`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "event", rename_all = "snake_case")]
pub enum UnoEvent {
    GameStarted {
        first_player: PlayerId,
        initial_card: Card,
    },
    CardPlayed {
        player: PlayerId,
        card: Card,
        new_active_color: Color,
    },
    CardsDiscardedAll {
        player: PlayerId,
        color: Color,
        extra_discarded: usize,
    },
    CardsDrawn {
        player: PlayerId,
        count: usize,
    },
    PenaltyAccepted {
        player: PlayerId,
        drawn: usize,
    },
    PlayerSkipped {
        player: PlayerId,
    },
    EveryoneSkipped {
        player: PlayerId,
    },
    DirectionReversed {
        direction: Direction,
    },
    HandsRotated {
        direction: Direction,
    },
    HandsSwapped {
        player_a: PlayerId,
        player_b: PlayerId,
    },
    RouletteTriggered {
        by: PlayerId,
        victim: PlayerId,
    },
    RouletteResolved {
        victim: PlayerId,
        chosen_color: Color,
        drawn_count: usize,
        matched_card: Option<Card>,
    },
    PlayerEliminated {
        player: PlayerId,
        hand_size: usize,
    },
    DeckReshuffled {
        cards_returned: usize,
    },
    UnoCalled {
        player: PlayerId,
    },
    UnoCaught {
        catcher: PlayerId,
        target: PlayerId,
        drawn: usize,
    },
    GameWon {
        winner: PlayerId,
        reason: WinReason,
    },
}

/// Publicly visible seat state (never contains the player's actual cards).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PublicPlayerInfo {
    pub id: PlayerId,
    pub name: String,
    pub kind: PlayerKind,
    pub card_count: usize,
    pub eliminated: bool,
    pub called_uno: bool,
    pub uno_vulnerable: bool,
}

/// Redacted view of the table for a single player (`BoardGame::view_for`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct UnoPlayerView {
    pub viewer: PlayerId,
    pub my_hand: Vec<Card>,
    pub players: Vec<PublicPlayerInfo>,
    pub current_turn: Option<PlayerId>,
    pub direction: Direction,
    pub top_card: Card,
    pub active_color: Color,
    pub pending_draw: u32,
    pub min_stack_value: u8,
    pub phase: TurnPhase,
    pub draw_pile_count: usize,
    pub discard_pile_count: usize,
    pub mercy_limit: usize,
}
