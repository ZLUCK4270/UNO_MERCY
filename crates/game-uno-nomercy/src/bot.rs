use engine_core::{BotDifficulty, BotStrategy};
use rand::seq::SliceRandom;
use rand::RngCore;

use crate::card::{Card, CardKind, Color};
use crate::engine::UnoNoMercyGame;
use crate::state::{TurnPhase, UnoAction, UnoPlayerView};

/// 3-tier AI bot for UNO Show 'Em No Mercy (`Easy`, `Normal`, `Hard` = No Mercy).
#[derive(Debug, Clone, Copy)]
pub struct UnoBot {
    pub difficulty: BotDifficulty,
}

impl UnoBot {
    pub const fn new(difficulty: BotDifficulty) -> Self {
        Self { difficulty }
    }

    fn count_colors(hand: &[Card], skip_index: Option<usize>) -> [usize; 4] {
        let mut counts = [0usize; 4];
        for (idx, card) in hand.iter().enumerate() {
            if Some(idx) == skip_index {
                continue;
            }
            if let Some(color) = card.color {
                let pos = match color {
                    Color::Red => 0,
                    Color::Yellow => 1,
                    Color::Green => 2,
                    Color::Blue => 3,
                };
                counts[pos] += 1;
            }
        }
        counts
    }

    fn best_color_in_hand(hand: &[Card], skip_index: Option<usize>) -> Color {
        let counts = Self::count_colors(hand, skip_index);
        let mut best_idx = 0;
        for i in 1..4 {
            if counts[i] > counts[best_idx] {
                best_idx = i;
            }
        }
        Color::ALL[best_idx]
    }

    /// For Wild Color Roulette, the victim wants to pick the color most likely
    /// to still be in the draw pile (i.e., the color least represented in their own hand).
    fn rarest_color_in_hand(hand: &[Card]) -> Color {
        let counts = Self::count_colors(hand, None);
        let mut min_idx = 0;
        for i in 1..4 {
            if counts[i] < counts[min_idx] {
                min_idx = i;
            }
        }
        Color::ALL[min_idx]
    }

    fn score_action_normal(view: &UnoPlayerView, action: &UnoAction) -> i32 {
        match action {
            UnoAction::PlayCard {
                card_index,
                chosen_color,
            } => {
                let card = view.my_hand[*card_index];
                let mut score = 100;

                if view.my_hand.len() == 1 {
                    return 10_000;
                }

                let min_opp_cards = view
                    .players
                    .iter()
                    .filter(|p| p.id != view.viewer && !p.eliminated)
                    .map(|p| p.card_count)
                    .min()
                    .unwrap_or(7);

                if let Some(c) = chosen_color {
                    if *c == Self::best_color_in_hand(&view.my_hand, Some(*card_index)) {
                        score += 20;
                    }
                }

                match card.kind {
                    CardKind::DiscardAll => {
                        let same_color = view
                            .my_hand
                            .iter()
                            .filter(|c| c.color == card.color)
                            .count() as i32;
                        score += same_color * 18;
                    }
                    CardKind::DrawTwo
                    | CardKind::DrawFour
                    | CardKind::WildDrawSix
                    | CardKind::WildDrawTen => {
                        score += if min_opp_cards <= 3 { 45 } else { 15 };
                    }
                    CardKind::Skip | CardKind::SkipEveryone | CardKind::Reverse => {
                        score += if min_opp_cards <= 3 { 35 } else { 10 };
                    }
                    CardKind::WildColorRoulette => score += 25,
                    CardKind::WildReverseDrawFour => score += 12,
                    CardKind::Number(_) => score += 5,
                }

                score
            }
            UnoAction::DrawCard | UnoAction::AcceptPenalty => 0,
            UnoAction::ChooseSwapTarget { .. } | UnoAction::ChooseRouletteColor { .. } => 0,
        }
    }

    fn score_action_no_mercy(view: &UnoPlayerView, action: &UnoAction) -> i32 {
        match action {
            UnoAction::PlayCard {
                card_index,
                chosen_color,
            } => {
                let card = view.my_hand[*card_index];
                if view.my_hand.len() == 1 {
                    return 50_000;
                }

                let active_opponents: Vec<_> = view
                    .players
                    .iter()
                    .filter(|p| p.id != view.viewer && !p.eliminated)
                    .collect();
                let active_count = active_opponents.len() + 1;
                let min_opp_cards = active_opponents
                    .iter()
                    .map(|p| p.card_count)
                    .min()
                    .unwrap_or(7);
                let max_opp_cards = active_opponents
                    .iter()
                    .map(|p| p.card_count)
                    .max()
                    .unwrap_or(0);

                let mut score = 200;

                if let Some(c) = chosen_color {
                    let counts = Self::count_colors(&view.my_hand, Some(*card_index));
                    let idx = match c {
                        Color::Red => 0,
                        Color::Yellow => 1,
                        Color::Green => 2,
                        Color::Blue => 3,
                    };
                    score += (counts[idx] as i32) * 15;
                }

                // Avoid bouncing Wild Reverse +4 back to ourselves in 2-player mode
                // unless we hold another >= +4 card to re-bounce it.
                if active_count == 2 && card.kind == CardKind::WildReverseDrawFour {
                    let has_followup_stack = view.my_hand.iter().enumerate().any(|(i, c)| {
                        i != *card_index && c.is_stackable_draw() && c.draw_value() >= 4
                    });
                    if !has_followup_stack {
                        score -= 400;
                    } else {
                        score += 30;
                    }
                }

                match card.kind {
                    CardKind::DiscardAll => {
                        let same_color = view
                            .my_hand
                            .iter()
                            .filter(|c| c.color == card.color)
                            .count() as i32;
                        score += same_color * 40;
                    }
                    CardKind::SkipEveryone => {
                        // Free extra turn is always great.
                        score += 75;
                    }
                    CardKind::WildDrawTen => {
                        score += if max_opp_cards + 10 >= view.mercy_limit || min_opp_cards <= 3 {
                            120
                        } else {
                            40
                        };
                    }
                    CardKind::WildDrawSix => {
                        score += if max_opp_cards + 6 >= view.mercy_limit || min_opp_cards <= 3 {
                            95
                        } else {
                            35
                        };
                    }
                    CardKind::WildColorRoulette => {
                        score += if min_opp_cards <= 4 { 80 } else { 45 };
                    }
                    CardKind::DrawFour => {
                        score += if view.pending_draw > 0 || min_opp_cards <= 4 {
                            70
                        } else {
                            30
                        };
                    }
                    CardKind::DrawTwo => {
                        score += if view.pending_draw > 0 { 85 } else { 35 };
                    }
                    CardKind::Skip | CardKind::Reverse => {
                        score += if min_opp_cards <= 3 { 65 } else { 20 };
                    }
                    CardKind::Number(7) => {
                        if view.my_hand.len() > min_opp_cards + 2 {
                            score += 110;
                        } else if view.my_hand.len() <= 3 {
                            score -= 90;
                        }
                    }
                    CardKind::Number(0) => {
                        if view.my_hand.len() <= 3 && min_opp_cards >= 5 {
                            score -= 80;
                        } else if view.my_hand.len() >= 10 {
                            score += 60;
                        }
                    }
                    CardKind::Number(_) => {
                        // Prefer saving wilds when colored numbers can be played cleanly.
                        score += 25;
                    }
                    CardKind::WildReverseDrawFour => {}
                }

                score
            }
            UnoAction::DrawCard | UnoAction::AcceptPenalty => 0,
            UnoAction::ChooseSwapTarget { .. } | UnoAction::ChooseRouletteColor { .. } => 0,
        }
    }
}

impl BotStrategy<UnoNoMercyGame> for UnoBot {
    fn choose_action(
        &self,
        view: &UnoPlayerView,
        valid_actions: &[UnoAction],
        rng: &mut dyn RngCore,
    ) -> Option<UnoAction> {
        if valid_actions.is_empty() {
            return None;
        }

        match view.phase {
            TurnPhase::GameOver { .. } => None,
            TurnPhase::AwaitingSwapTarget { .. } => match self.difficulty {
                BotDifficulty::Easy => valid_actions.choose(rng).cloned(),
                BotDifficulty::Normal | BotDifficulty::Hard => valid_actions
                    .iter()
                    .min_by_key(|act| match act {
                        UnoAction::ChooseSwapTarget { target } => view
                            .players
                            .iter()
                            .find(|p| p.id == *target)
                            .map(|p| p.card_count)
                            .unwrap_or(usize::MAX),
                        _ => usize::MAX,
                    })
                    .cloned(),
            },
            TurnPhase::AwaitingRouletteColor { .. } => match self.difficulty {
                BotDifficulty::Easy | BotDifficulty::Normal => valid_actions.choose(rng).cloned(),
                BotDifficulty::Hard => {
                    let best_color = Self::rarest_color_in_hand(&view.my_hand);
                    Some(UnoAction::ChooseRouletteColor { color: best_color })
                }
            },
            TurnPhase::AwaitingPlay => match self.difficulty {
                BotDifficulty::Easy => {
                    let play_actions: Vec<_> = valid_actions
                        .iter()
                        .filter(|a| matches!(a, UnoAction::PlayCard { .. }))
                        .collect();
                    if !play_actions.is_empty() && (rng.next_u32() % 10) < 7 {
                        play_actions.choose(rng).map(|a| (*a).clone())
                    } else {
                        valid_actions.choose(rng).cloned()
                    }
                }
                BotDifficulty::Normal => valid_actions
                    .iter()
                    .max_by_key(|act| Self::score_action_normal(view, act))
                    .cloned(),
                BotDifficulty::Hard => valid_actions
                    .iter()
                    .max_by_key(|act| Self::score_action_no_mercy(view, act))
                    .cloned(),
            },
        }
    }

    fn think_delay_ms(&self) -> (u64, u64) {
        match self.difficulty {
            BotDifficulty::Easy => (700, 1200),
            BotDifficulty::Normal => (450, 900),
            BotDifficulty::Hard => (250, 600),
        }
    }
}
