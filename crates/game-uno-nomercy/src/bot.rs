use engine_core::{BotDifficulty, BotStrategy};
use rand::seq::SliceRandom;
use rand::RngCore;

use crate::card::{Card, CardKind, Color};
use crate::engine::UnoNoMercyGame;
use crate::state::{Direction, PublicPlayerInfo, TurnPhase, UnoAction, UnoPlayerView};

/// 4-tier AI bot for UNO Show 'Em No Mercy (`Easy`, `Normal`, `Hard`, `Ruthless`).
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

    fn active_order_from_viewer(view: &UnoPlayerView) -> Vec<&PublicPlayerInfo> {
        let len = view.players.len();
        let Some(viewer_idx) = view.players.iter().position(|p| p.id == view.viewer) else {
            return Vec::new();
        };

        let mut ordered = Vec::with_capacity(len.saturating_sub(1));
        for step in 1..len {
            let idx = match view.direction {
                Direction::Clockwise => (viewer_idx + step) % len,
                Direction::CounterClockwise => (viewer_idx + len - (step % len)) % len,
            };
            let seat = &view.players[idx];
            if !seat.eliminated && seat.id != view.viewer {
                ordered.push(seat);
            }
        }
        ordered
    }

    fn turns_away(view: &UnoPlayerView, target: engine_core::PlayerId) -> usize {
        Self::active_order_from_viewer(view)
            .iter()
            .position(|p| p.id == target)
            .map(|idx| idx + 1)
            .unwrap_or(usize::MAX)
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
            UnoAction::CallUno | UnoAction::CatchUno { .. } => 0,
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
            UnoAction::CallUno | UnoAction::CatchUno { .. } => 0,
            UnoAction::ChooseSwapTarget { .. } | UnoAction::ChooseRouletteColor { .. } => 0,
        }
    }

    fn score_action_ruthless(view: &UnoPlayerView, action: &UnoAction) -> i32 {
        match action {
            UnoAction::CatchUno { .. } => 90_000,
            UnoAction::CallUno => 85_000,
            UnoAction::PlayCard {
                card_index,
                chosen_color,
            } => {
                let card = view.my_hand[*card_index];
                let remaining_after_discard = view
                    .my_hand
                    .iter()
                    .enumerate()
                    .filter(|(i, c)| *i != *card_index && c.color != card.color)
                    .count();

                if view.my_hand.len() == 1
                    || (card.kind == CardKind::DiscardAll && remaining_after_discard == 0)
                {
                    return 100_000;
                }

                let ordered = Self::active_order_from_viewer(view);
                let active_count = ordered.len() + 1;
                let next_opp = ordered.first().copied();
                let prev_opp = ordered.last().copied();
                let min_opp_cards = ordered.iter().map(|p| p.card_count).min().unwrap_or(7);
                let next_cards = next_opp.map(|p| p.card_count).unwrap_or(7);
                let prev_cards = prev_opp.map(|p| p.card_count).unwrap_or(7);

                let mut score = 400;

                if let Some(c) = chosen_color {
                    let color_cards: Vec<_> = view
                        .my_hand
                        .iter()
                        .enumerate()
                        .filter(|(i, held)| *i != *card_index && held.color == Some(*c))
                        .map(|(_, held)| held)
                        .collect();
                    let has_discard_all = color_cards
                        .iter()
                        .any(|held| held.kind == CardKind::DiscardAll);
                    let has_action = color_cards.iter().any(|held| {
                        matches!(
                            held.kind,
                            CardKind::Skip
                                | CardKind::SkipEveryone
                                | CardKind::DrawTwo
                                | CardKind::DrawFour
                        )
                    });
                    score += (color_cards.len() as i32) * 24;
                    if has_discard_all {
                        score += 45;
                    }
                    if has_action {
                        score += 25;
                    }
                }

                let draw_val = card.draw_value() as usize;
                let projected_stack = view.pending_draw as usize + draw_val;

                // Evaluate positional Mercy KO kill-shots and aggressive combos.
                match card.kind {
                    CardKind::WildReverseDrawFour => {
                        if active_count == 2 {
                            let followup = view.my_hand.iter().enumerate().find(|(i, held)| {
                                *i != *card_index
                                    && held.is_stackable_draw()
                                    && held.draw_value() >= 4
                            });
                            if let Some((_, next_draw)) = followup {
                                let double_stack =
                                    projected_stack + next_draw.draw_value() as usize;
                                if next_cards + double_stack >= view.mercy_limit {
                                    score += 650;
                                } else {
                                    score += 120;
                                }
                            } else {
                                score -= 900;
                            }
                        } else if prev_cards + projected_stack >= view.mercy_limit {
                            score += 1_200;
                        } else if prev_cards <= 2 {
                            score += 450;
                        } else if view.pending_draw > 0 {
                            score += 250;
                        } else {
                            score += 40;
                        }
                    }
                    CardKind::WildDrawTen => {
                        if next_cards + projected_stack >= view.mercy_limit {
                            score += 1_200;
                        } else if view.pending_draw > 0 {
                            score += 320 - (draw_val as i32) * 18;
                        } else if next_cards <= 2 || min_opp_cards <= 2 {
                            score += 420;
                        } else {
                            score -= 55;
                        }
                    }
                    CardKind::WildDrawSix => {
                        if next_cards + projected_stack >= view.mercy_limit {
                            score += 1_200;
                        } else if view.pending_draw > 0 {
                            score += 320 - (draw_val as i32) * 18;
                        } else if next_cards <= 3 || min_opp_cards <= 2 {
                            score += 340;
                        } else {
                            score -= 35;
                        }
                    }
                    CardKind::DrawFour => {
                        if next_cards + projected_stack >= view.mercy_limit {
                            score += 1_150;
                        } else if view.pending_draw > 0 {
                            score += 320 - (draw_val as i32) * 18;
                        } else if next_cards <= 4 {
                            score += 210;
                        } else {
                            score += 80;
                        }
                    }
                    CardKind::DrawTwo => {
                        if next_cards + projected_stack >= view.mercy_limit {
                            score += 1_100;
                        } else if view.pending_draw > 0 {
                            score += 320 - (draw_val as i32) * 18;
                        } else if next_cards <= 4 {
                            score += 160;
                        } else {
                            score += 75;
                        }
                    }
                    CardKind::SkipEveryone => {
                        let can_chain = view.my_hand.iter().enumerate().any(|(i, held)| {
                            i != *card_index && (held.color == card.color || held.is_wild())
                        });
                        score += 180 + if can_chain { 140 } else { 0 };
                    }
                    CardKind::DiscardAll => {
                        let same_color = view
                            .my_hand
                            .iter()
                            .enumerate()
                            .filter(|(i, held)| *i != *card_index && held.color == card.color)
                            .count() as i32;
                        score += 90 + same_color * 65;
                    }
                    CardKind::WildColorRoulette => {
                        if next_cards <= 3 {
                            score += 280;
                        } else if next_cards + 5 >= view.mercy_limit {
                            score += 220;
                        } else {
                            score += 90;
                        }
                    }
                    CardKind::Skip => {
                        if next_cards <= 2 {
                            score += 240;
                        } else if next_cards <= 4 {
                            score += 130;
                        } else {
                            score += 45;
                        }
                    }
                    CardKind::Reverse => {
                        if active_count == 2 {
                            score += 190;
                        } else if next_cards <= 2 && prev_cards > 3 {
                            score += 230;
                        } else if prev_cards <= 2 && next_cards > 3 {
                            score -= 160;
                        } else {
                            score += 50;
                        }
                    }
                    CardKind::Number(7) => {
                        let my_after = view.my_hand.len().saturating_sub(1);
                        if my_after > min_opp_cards + 1 {
                            score += 320 + ((my_after - min_opp_cards) as i32) * 35;
                        } else if my_after <= min_opp_cards {
                            score -= 260;
                        }
                    }
                    CardKind::Number(0) => {
                        let outgoing = view.my_hand.len().saturating_sub(1);
                        let incoming = prev_cards;
                        if incoming + 1 < outgoing {
                            score += 280 + ((outgoing - incoming) as i32) * 30;
                        } else if incoming > outgoing + 2 {
                            score -= 280;
                        } else {
                            score += 25;
                        }
                    }
                    CardKind::Number(_) => {
                        score += 55;
                    }
                }

                score
            }
            UnoAction::DrawCard | UnoAction::AcceptPenalty => -500,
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
                BotDifficulty::Ruthless => valid_actions
                    .iter()
                    .min_by_key(|act| match act {
                        UnoAction::ChooseSwapTarget { target } => {
                            let cards = view
                                .players
                                .iter()
                                .find(|p| p.id == *target)
                                .map(|p| p.card_count)
                                .unwrap_or(usize::MAX);
                            (cards, Self::turns_away(view, *target))
                        }
                        _ => (usize::MAX, usize::MAX),
                    })
                    .cloned(),
            },
            TurnPhase::AwaitingRouletteColor { .. } => match self.difficulty {
                BotDifficulty::Easy | BotDifficulty::Normal => valid_actions.choose(rng).cloned(),
                BotDifficulty::Hard | BotDifficulty::Ruthless => {
                    let best_color = Self::rarest_color_in_hand(&view.my_hand);
                    Some(UnoAction::ChooseRouletteColor { color: best_color })
                }
            },
            TurnPhase::AwaitingPlay => {
                let catch_chance = match self.difficulty {
                    BotDifficulty::Easy => 35,
                    BotDifficulty::Normal => 75,
                    BotDifficulty::Hard | BotDifficulty::Ruthless => 100,
                };
                if let Some(catch_action) = valid_actions
                    .iter()
                    .find(|a| matches!(a, UnoAction::CatchUno { .. }))
                {
                    if (rng.next_u32() % 100) < catch_chance {
                        return Some(catch_action.clone());
                    }
                }

                let uno_chance = match self.difficulty {
                    BotDifficulty::Easy => 55,
                    BotDifficulty::Normal => 80,
                    BotDifficulty::Hard => 95,
                    BotDifficulty::Ruthless => 100,
                };
                if valid_actions.contains(&UnoAction::CallUno)
                    && (rng.next_u32() % 100) < uno_chance
                {
                    return Some(UnoAction::CallUno);
                }

                let tactical_actions: Vec<&UnoAction> = valid_actions
                    .iter()
                    .filter(|a| !matches!(a, UnoAction::CallUno | UnoAction::CatchUno { .. }))
                    .collect();
                let pool = if tactical_actions.is_empty() {
                    valid_actions.iter().collect::<Vec<_>>()
                } else {
                    tactical_actions
                };

                match self.difficulty {
                    BotDifficulty::Easy => {
                        let play_actions: Vec<_> = pool
                            .iter()
                            .copied()
                            .filter(|a| matches!(a, UnoAction::PlayCard { .. }))
                            .collect();
                        if !play_actions.is_empty() && (rng.next_u32() % 10) < 7 {
                            play_actions.choose(rng).map(|a| (*a).clone())
                        } else {
                            pool.choose(rng).map(|a| (*a).clone())
                        }
                    }
                    BotDifficulty::Normal => pool
                        .into_iter()
                        .max_by_key(|act| Self::score_action_normal(view, act))
                        .cloned(),
                    BotDifficulty::Hard => pool
                        .into_iter()
                        .max_by_key(|act| Self::score_action_no_mercy(view, act))
                        .cloned(),
                    BotDifficulty::Ruthless => pool
                        .into_iter()
                        .max_by_key(|act| Self::score_action_ruthless(view, act))
                        .cloned(),
                }
            }
        }
    }

    fn think_delay_ms(&self) -> (u64, u64) {
        match self.difficulty {
            BotDifficulty::Easy => (700, 1200),
            BotDifficulty::Normal => (450, 900),
            BotDifficulty::Hard => (250, 600),
            BotDifficulty::Ruthless => (180, 420),
        }
    }
}
