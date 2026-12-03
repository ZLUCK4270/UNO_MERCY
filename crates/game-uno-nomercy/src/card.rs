use std::fmt;

use serde::{Deserialize, Serialize};

/// The four standard UNO colors.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Color {
    Red,
    Yellow,
    Green,
    Blue,
}

impl Color {
    pub const ALL: [Color; 4] = [Color::Red, Color::Yellow, Color::Green, Color::Blue];

    pub fn name_es(self) -> &'static str {
        match self {
            Color::Red => "Rojo",
            Color::Yellow => "Amarillo",
            Color::Green => "Verde",
            Color::Blue => "Azul",
        }
    }

    pub fn short_code(self) -> &'static str {
        match self {
            Color::Red => "R",
            Color::Yellow => "Y",
            Color::Green => "G",
            Color::Blue => "B",
        }
    }
}

impl fmt::Display for Color {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.name_es())
    }
}

/// All card kinds in the official 168-card UNO Show 'Em No Mercy deck.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(tag = "kind", content = "value", rename_all = "snake_case")]
pub enum CardKind {
    Number(u8),
    Skip,
    Reverse,
    DrawTwo,
    DiscardAll,
    SkipEveryone,
    /// Colored +4 (in No Mercy, +4 is color-specific, not wild).
    DrawFour,
    /// Wild Reverse +4 (reverses direction, chooses color, adds +4; bounces in 2P).
    WildReverseDrawFour,
    /// Wild Color Roulette (next player chooses a color and draws until finding it).
    WildColorRoulette,
    /// Wild +6 (chooses color, adds +6 to draw stack).
    WildDrawSix,
    /// Wild +10 (chooses color, adds +10 to draw stack).
    WildDrawTen,
}

/// A single card in UNO Show 'Em No Mercy.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct Card {
    pub color: Option<Color>,
    pub kind: CardKind,
}

impl Card {
    pub const fn colored(color: Color, kind: CardKind) -> Self {
        Self {
            color: Some(color),
            kind,
        }
    }

    pub const fn wild(kind: CardKind) -> Self {
        Self { color: None, kind }
    }

    pub const fn is_wild(&self) -> bool {
        self.color.is_none()
    }

    /// Penalty draw amount contributed by stackable draw cards, or 0 otherwise.
    pub const fn draw_value(&self) -> u8 {
        match self.kind {
            CardKind::DrawTwo => 2,
            CardKind::DrawFour | CardKind::WildReverseDrawFour => 4,
            CardKind::WildDrawSix => 6,
            CardKind::WildDrawTen => 10,
            _ => 0,
        }
    }

    /// Whether this card can start or extend a draw stack (+2, +4, +6, +10).
    pub const fn is_stackable_draw(&self) -> bool {
        self.draw_value() > 0
    }

    /// Whether playing this card requires the player to choose the next active color.
    ///
    /// Note: `WildColorRoulette` does NOT require choosing a color when played;
    /// the *victim* chooses the color on the following step.
    pub const fn requires_chosen_color(&self) -> bool {
        matches!(
            self.kind,
            CardKind::WildReverseDrawFour | CardKind::WildDrawSix | CardKind::WildDrawTen
        )
    }

    /// Checks whether this card is legal to play given the top discard, active color,
    /// and current draw stack state.
    pub fn can_play_on(
        &self,
        top: &Card,
        active_color: Color,
        pending_draw: u32,
        min_stack_value: u8,
    ) -> bool {
        if pending_draw > 0 {
            return self.is_stackable_draw() && self.draw_value() >= min_stack_value;
        }

        match self.color {
            None => true, // Wild cards are always playable when not under a draw stack.
            Some(c) => c == active_color || self.kind == top.kind,
        }
    }
}

impl fmt::Display for Card {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let label = match self.kind {
            CardKind::Number(n) => format!("{n}"),
            CardKind::Skip => "Salta".to_string(),
            CardKind::Reverse => "Reversa".to_string(),
            CardKind::DrawTwo => "+2".to_string(),
            CardKind::DiscardAll => "Descarta Todo".to_string(),
            CardKind::SkipEveryone => "Salta a Todos".to_string(),
            CardKind::DrawFour => "+4".to_string(),
            CardKind::WildReverseDrawFour => "Comodín Reversa +4".to_string(),
            CardKind::WildColorRoulette => "Comodín Ruleta de Color".to_string(),
            CardKind::WildDrawSix => "Comodín +6".to_string(),
            CardKind::WildDrawTen => "Comodín +10".to_string(),
        };

        match self.color {
            Some(color) => write!(f, "[{} {}]", color.name_es(), label),
            None => write!(f, "[{label}]"),
        }
    }
}

/// Builds the official 168-card **UNO Show 'Em No Mercy** deck.
///
/// Distribution:
/// - Per color (4 colors × 36 = 144 cards):
///   - Numbers 0..=9 × 2 = 20
///   - Skip × 3, Reverse × 3, DrawTwo (+2) × 3, DiscardAll × 3
///   - SkipEveryone × 2, DrawFour (+4) × 2
/// - Wild cards (24 cards):
///   - WildReverseDrawFour × 8
///   - WildColorRoulette × 8
///   - WildDrawSix (+6) × 4
///   - WildDrawTen (+10) × 4
pub fn build_no_mercy_deck() -> Vec<Card> {
    let mut deck = Vec::with_capacity(168);

    for color in Color::ALL {
        for number in 0..=9 {
            for _ in 0..2 {
                deck.push(Card::colored(color, CardKind::Number(number)));
            }
        }
        for _ in 0..3 {
            deck.push(Card::colored(color, CardKind::Skip));
            deck.push(Card::colored(color, CardKind::Reverse));
            deck.push(Card::colored(color, CardKind::DrawTwo));
            deck.push(Card::colored(color, CardKind::DiscardAll));
        }
        for _ in 0..2 {
            deck.push(Card::colored(color, CardKind::SkipEveryone));
            deck.push(Card::colored(color, CardKind::DrawFour));
        }
    }

    for _ in 0..8 {
        deck.push(Card::wild(CardKind::WildReverseDrawFour));
        deck.push(Card::wild(CardKind::WildColorRoulette));
    }
    for _ in 0..4 {
        deck.push(Card::wild(CardKind::WildDrawSix));
        deck.push(Card::wild(CardKind::WildDrawTen));
    }

    debug_assert_eq!(deck.len(), 168);
    deck
}
