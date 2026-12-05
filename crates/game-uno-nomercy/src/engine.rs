use std::collections::HashSet;

use engine_core::{BoardGame, GameError, GameMeta, GameStatus, PlayerConfig, PlayerId, PlayerKind};
use rand::seq::SliceRandom;
use rand::SeedableRng;
use rand_chacha::ChaCha8Rng;

use crate::card::{build_no_mercy_deck, Card, CardKind, Color};
use crate::state::{
    Direction, PublicPlayerInfo, TurnPhase, UnoAction, UnoConfig, UnoEvent, UnoPlayerView,
    WinReason,
};

#[derive(Debug, Clone)]
pub(crate) struct PlayerSeat {
    pub id: PlayerId,
    pub name: String,
    pub kind: PlayerKind,
    pub hand: Vec<Card>,
    pub eliminated: bool,
    pub uno_called: bool,
    pub uno_vulnerable: bool,
}

/// Authoritative state machine for **UNO Show 'Em No Mercy** (168-card deck).
#[derive(Debug, Clone)]
pub struct UnoNoMercyGame {
    pub(crate) players: Vec<PlayerSeat>,
    pub(crate) current_idx: usize,
    pub(crate) direction: Direction,
    pub(crate) draw_pile: Vec<Card>,
    pub(crate) discard_pile: Vec<Card>,
    pub(crate) active_color: Color,
    pub(crate) pending_draw: u32,
    pub(crate) min_stack_value: u8,
    pub(crate) phase: TurnPhase,
    pub(crate) config: UnoConfig,
    pub(crate) rng: ChaCha8Rng,
}

impl UnoNoMercyGame {
    fn seat_index(&self, player: PlayerId) -> Result<usize, GameError> {
        self.players
            .iter()
            .position(|p| p.id == player)
            .ok_or(GameError::InvalidPlayer(player))
    }

    fn active_count(&self) -> usize {
        self.players.iter().filter(|p| !p.eliminated).count()
    }

    fn next_active_idx(&self, from: usize, steps: usize) -> usize {
        let len = self.players.len();
        if len == 0 || self.active_count() <= 1 {
            return from;
        }

        let mut idx = from;
        let mut remaining = steps;
        while remaining > 0 {
            idx = match self.direction {
                Direction::Clockwise => (idx + 1) % len,
                Direction::CounterClockwise => (idx + len - 1) % len,
            };
            if !self.players[idx].eliminated {
                remaining -= 1;
            }
        }
        idx
    }

    fn advance_turn(&mut self, steps: usize) {
        self.current_idx = self.next_active_idx(self.current_idx, steps);
    }

    fn clear_catch_windows(&mut self) {
        for seat in &mut self.players {
            seat.uno_vulnerable = false;
        }
    }

    fn clear_all_uno_flags(&mut self) {
        for seat in &mut self.players {
            seat.uno_called = false;
            seat.uno_vulnerable = false;
        }
    }

    fn has_playable_card(&self, seat_idx: usize) -> bool {
        let Some(top) = self.discard_pile.last() else {
            return false;
        };
        self.players[seat_idx].hand.iter().any(|card| {
            card.can_play_on(
                top,
                self.active_color,
                self.pending_draw,
                self.min_stack_value,
            )
        })
    }

    fn draw_one_card(&mut self, events: &mut Vec<UnoEvent>) -> Option<Card> {
        if self.draw_pile.is_empty() && self.discard_pile.len() > 1 {
            let top = self.discard_pile.pop().expect("discard pile has > 1 card");
            let cards_returned = self.discard_pile.len();
            self.draw_pile.append(&mut self.discard_pile);
            self.discard_pile.push(top);
            self.draw_pile.shuffle(&mut self.rng);
            events.push(UnoEvent::DeckReshuffled { cards_returned });
        }
        self.draw_pile.pop()
    }

    fn return_cards_under_top_discard(&mut self, cards: Vec<Card>) {
        if cards.is_empty() {
            return;
        }
        let top = self.discard_pile.pop();
        self.discard_pile.extend(cards);
        if let Some(top_card) = top {
            self.discard_pile.push(top_card);
        }
    }

    /// Eliminates `seat_idx` if their hand reached `config.mercy_limit` (25+).
    /// Returns `true` if eliminated.
    fn check_mercy_rule(&mut self, seat_idx: usize, events: &mut Vec<UnoEvent>) -> bool {
        if self.players[seat_idx].eliminated {
            return false;
        }
        let hand_size = self.players[seat_idx].hand.len();
        if hand_size < self.config.mercy_limit {
            return false;
        }

        let player = self.players[seat_idx].id;
        self.players[seat_idx].eliminated = true;
        self.players[seat_idx].uno_called = false;
        self.players[seat_idx].uno_vulnerable = false;
        let dropped_hand: Vec<Card> = std::mem::take(&mut self.players[seat_idx].hand);
        self.return_cards_under_top_discard(dropped_hand);

        events.push(UnoEvent::PlayerEliminated { player, hand_size });

        if self.active_count() == 1 {
            if let Some(survivor) = self.players.iter().find(|p| !p.eliminated) {
                let winner = survivor.id;
                let reason = WinReason::LastPlayerStanding;
                self.phase = TurnPhase::GameOver { winner, reason };
                events.push(UnoEvent::GameWon { winner, reason });
            }
        }
        true
    }

    fn check_win_empty(&mut self, seat_idx: usize, events: &mut Vec<UnoEvent>) -> bool {
        if self.players[seat_idx].hand.is_empty() {
            let winner = self.players[seat_idx].id;
            let reason = WinReason::EmptiedHand;
            self.phase = TurnPhase::GameOver { winner, reason };
            events.push(UnoEvent::GameWon { winner, reason });
            return true;
        }
        false
    }

    fn rotate_active_hands(&mut self) {
        let active_indices: Vec<usize> = self
            .players
            .iter()
            .enumerate()
            .filter(|(_, p)| !p.eliminated)
            .map(|(idx, _)| idx)
            .collect();

        if active_indices.len() <= 1 {
            return;
        }

        let mut hands: Vec<Vec<Card>> = active_indices
            .iter()
            .map(|&idx| std::mem::take(&mut self.players[idx].hand))
            .collect();

        match self.direction {
            Direction::Clockwise => hands.rotate_right(1),
            Direction::CounterClockwise => hands.rotate_left(1),
        }

        for (idx, hand) in active_indices.into_iter().zip(hands) {
            self.players[idx].hand = hand;
        }
    }

    fn handle_play_card(
        &mut self,
        seat_idx: usize,
        card_index: usize,
        chosen_color: Option<Color>,
    ) -> Result<Vec<UnoEvent>, GameError> {
        let player = self.players[seat_idx].id;
        if card_index >= self.players[seat_idx].hand.len() {
            return Err(GameError::InvalidAction(format!(
                "card_index {card_index} out of bounds"
            )));
        }

        let card = self.players[seat_idx].hand[card_index];
        let top = *self
            .discard_pile
            .last()
            .expect("discard pile always has at least one card");

        if !card.can_play_on(
            &top,
            self.active_color,
            self.pending_draw,
            self.min_stack_value,
        ) {
            return Err(GameError::InvalidAction(format!(
                "card {card} cannot be played on {top} (active_color={}, pending_draw={}, min_stack={})",
                self.active_color, self.pending_draw, self.min_stack_value
            )));
        }

        if card.requires_chosen_color() && chosen_color.is_none() {
            return Err(GameError::InvalidAction(format!(
                "card {card} requires choosing a color"
            )));
        }
        if !card.requires_chosen_color() && chosen_color.is_some() {
            return Err(GameError::InvalidAction(format!(
                "card {card} does not accept chosen_color"
            )));
        }

        // Any subsequent play closes open catch windows from prior turns.
        self.clear_catch_windows();

        let card = self.players[seat_idx].hand.remove(card_index);
        let new_active_color = card.color.or(chosen_color).unwrap_or(self.active_color);

        self.discard_pile.push(card);
        self.active_color = new_active_color;

        let mut events = vec![UnoEvent::CardPlayed {
            player,
            card,
            new_active_color,
        }];

        // Discard All: remove every other card in hand matching that color.
        if card.kind == CardKind::DiscardAll {
            let discard_color = card.color.expect("DiscardAll always has a color");
            let mut matching = Vec::new();
            let mut kept = Vec::new();
            for c in self.players[seat_idx].hand.drain(..) {
                if c.color == Some(discard_color) {
                    matching.push(c);
                } else {
                    kept.push(c);
                }
            }
            self.players[seat_idx].hand = kept;
            let extra_discarded = matching.len();
            self.return_cards_under_top_discard(matching);
            events.push(UnoEvent::CardsDiscardedAll {
                player,
                color: discard_color,
                extra_discarded,
            });
        }

        // Winning on the last card ends the match immediately.
        if self.check_win_empty(seat_idx, &mut events) {
            return Ok(events);
        }

        if self.players[seat_idx].hand.len() == 1 {
            if !self.players[seat_idx].uno_called {
                self.players[seat_idx].uno_vulnerable = true;
            }
        } else {
            self.players[seat_idx].uno_called = false;
            self.players[seat_idx].uno_vulnerable = false;
        }

        match card.kind {
            CardKind::Number(7) => {
                self.phase = TurnPhase::AwaitingSwapTarget { player };
            }
            CardKind::Number(0) => {
                self.rotate_active_hands();
                self.clear_all_uno_flags();
                events.push(UnoEvent::HandsRotated {
                    direction: self.direction,
                });
                self.advance_turn(1);
            }
            CardKind::Number(_) | CardKind::DiscardAll => {
                self.advance_turn(1);
            }
            CardKind::Skip => {
                let skipped_idx = self.next_active_idx(seat_idx, 1);
                events.push(UnoEvent::PlayerSkipped {
                    player: self.players[skipped_idx].id,
                });
                self.advance_turn(2);
            }
            CardKind::SkipEveryone => {
                events.push(UnoEvent::EveryoneSkipped { player });
                // Turn stays on the same player.
            }
            CardKind::Reverse => {
                self.direction = self.direction.flip();
                events.push(UnoEvent::DirectionReversed {
                    direction: self.direction,
                });
                if self.active_count() == 2 {
                    let skipped_idx = self.next_active_idx(seat_idx, 1);
                    events.push(UnoEvent::PlayerSkipped {
                        player: self.players[skipped_idx].id,
                    });
                    // In 2-player mode, Reverse acts as Skip: current player goes again.
                } else {
                    self.advance_turn(1);
                }
            }
            CardKind::DrawTwo => {
                self.pending_draw += 2;
                self.min_stack_value = self.min_stack_value.max(2);
                self.advance_turn(1);
            }
            CardKind::DrawFour => {
                self.pending_draw += 4;
                self.min_stack_value = self.min_stack_value.max(4);
                self.advance_turn(1);
            }
            CardKind::WildReverseDrawFour => {
                self.direction = self.direction.flip();
                events.push(UnoEvent::DirectionReversed {
                    direction: self.direction,
                });
                self.pending_draw += 4;
                self.min_stack_value = self.min_stack_value.max(4);

                // Official 2-player rule: reversing puts the +4 penalty back onto the
                // player who played it, unless they stack another >= +4 card.
                if self.active_count() > 2 {
                    self.advance_turn(1);
                }
            }
            CardKind::WildDrawSix => {
                self.pending_draw += 6;
                self.min_stack_value = self.min_stack_value.max(6);
                self.advance_turn(1);
            }
            CardKind::WildDrawTen => {
                self.pending_draw += 10;
                self.min_stack_value = self.min_stack_value.max(10);
                self.advance_turn(1);
            }
            CardKind::WildColorRoulette => {
                self.advance_turn(1);
                let victim = self.players[self.current_idx].id;
                self.phase = TurnPhase::AwaitingRouletteColor { victim };
                events.push(UnoEvent::RouletteTriggered { by: player, victim });
            }
        }

        Ok(events)
    }

    fn handle_draw_card(&mut self, seat_idx: usize) -> Result<Vec<UnoEvent>, GameError> {
        if self.pending_draw > 0 {
            return Err(GameError::InvalidAction(
                "cannot draw while a draw penalty is active; stack or accept penalty".to_string(),
            ));
        }
        if self.has_playable_card(seat_idx) {
            return Err(GameError::InvalidAction(
                "you already have a playable card in hand".to_string(),
            ));
        }

        self.clear_catch_windows();
        self.players[seat_idx].uno_called = false;
        self.players[seat_idx].uno_vulnerable = false;

        let top = *self
            .discard_pile
            .last()
            .expect("discard pile always has at least one card");
        let player = self.players[seat_idx].id;
        let mut events = Vec::new();
        let mut drawn = 0usize;
        let mut found_playable = false;

        loop {
            if self.players[seat_idx].hand.len() >= self.config.mercy_limit {
                break;
            }
            let Some(card) = self.draw_one_card(&mut events) else {
                break;
            };
            let can_play = card.can_play_on(&top, self.active_color, 0, 0);
            self.players[seat_idx].hand.push(card);
            drawn += 1;

            if self.players[seat_idx].hand.len() >= self.config.mercy_limit {
                break;
            }
            if can_play {
                found_playable = true;
                break;
            }
        }

        events.push(UnoEvent::CardsDrawn {
            player,
            count: drawn,
        });

        let eliminated = self.check_mercy_rule(seat_idx, &mut events);
        if !self.is_finished() && (eliminated || !found_playable) {
            self.advance_turn(1);
        }

        Ok(events)
    }

    fn handle_accept_penalty(&mut self, seat_idx: usize) -> Result<Vec<UnoEvent>, GameError> {
        if self.pending_draw == 0 {
            return Err(GameError::InvalidAction(
                "no active draw penalty to accept".to_string(),
            ));
        }

        self.clear_catch_windows();
        self.players[seat_idx].uno_called = false;
        self.players[seat_idx].uno_vulnerable = false;

        let player = self.players[seat_idx].id;
        let to_draw = self.pending_draw as usize;
        let mut events = Vec::new();
        let mut drawn = 0;

        for _ in 0..to_draw {
            if let Some(card) = self.draw_one_card(&mut events) {
                self.players[seat_idx].hand.push(card);
                drawn += 1;
            } else {
                break;
            }
        }

        self.pending_draw = 0;
        self.min_stack_value = 0;
        events.push(UnoEvent::PenaltyAccepted { player, drawn });

        self.check_mercy_rule(seat_idx, &mut events);
        if !self.is_finished() {
            self.advance_turn(1);
        }

        Ok(events)
    }

    fn handle_choose_swap_target(
        &mut self,
        seat_idx: usize,
        target: PlayerId,
    ) -> Result<Vec<UnoEvent>, GameError> {
        let player = self.players[seat_idx].id;
        if target == player {
            return Err(GameError::InvalidAction(
                "cannot swap hands with yourself".to_string(),
            ));
        }

        let target_idx = self.seat_index(target)?;
        if self.players[target_idx].eliminated {
            return Err(GameError::InvalidAction(format!(
                "target player {target} is eliminated"
            )));
        }

        let (a, b) = if seat_idx < target_idx {
            let (left, right) = self.players.split_at_mut(target_idx);
            (&mut left[seat_idx], &mut right[0])
        } else {
            let (left, right) = self.players.split_at_mut(seat_idx);
            (&mut right[0], &mut left[target_idx])
        };
        std::mem::swap(&mut a.hand, &mut b.hand);
        a.uno_called = false;
        a.uno_vulnerable = false;
        b.uno_called = false;
        b.uno_vulnerable = false;

        self.phase = TurnPhase::AwaitingPlay;
        self.advance_turn(1);

        Ok(vec![UnoEvent::HandsSwapped {
            player_a: player,
            player_b: target,
        }])
    }

    fn handle_choose_roulette_color(
        &mut self,
        seat_idx: usize,
        color: Color,
    ) -> Result<Vec<UnoEvent>, GameError> {
        let victim = self.players[seat_idx].id;
        self.active_color = color;

        let mut events = Vec::new();
        let mut drawn_count = 0;
        let mut matched_card = None;

        loop {
            if self.players[seat_idx].hand.len() >= self.config.mercy_limit {
                break;
            }
            let Some(card) = self.draw_one_card(&mut events) else {
                break;
            };
            self.players[seat_idx].hand.push(card);
            drawn_count += 1;

            // Wild cards have color == None and therefore do NOT stop the roulette.
            if card.color == Some(color) {
                matched_card = Some(card);
                break;
            }
            if self.players[seat_idx].hand.len() >= self.config.mercy_limit {
                break;
            }
        }

        if drawn_count > 0 {
            self.players[seat_idx].uno_called = false;
            self.players[seat_idx].uno_vulnerable = false;
        }

        events.push(UnoEvent::RouletteResolved {
            victim,
            chosen_color: color,
            drawn_count,
            matched_card,
        });

        self.check_mercy_rule(seat_idx, &mut events);
        if !self.is_finished() {
            self.phase = TurnPhase::AwaitingPlay;
            self.advance_turn(1);
        }

        Ok(events)
    }

    fn handle_call_uno(&mut self, seat_idx: usize) -> Result<Vec<UnoEvent>, GameError> {
        let player = self.players[seat_idx].id;
        let can_call_on_two =
            self.players[seat_idx].hand.len() == 2 && self.has_playable_card(seat_idx);
        let can_call_on_one = self.players[seat_idx].hand.len() == 1;

        if self.players[seat_idx].uno_called || (!can_call_on_two && !can_call_on_one) {
            return Err(GameError::InvalidAction(
                "cannot call UNO in current hand state".to_string(),
            ));
        }

        self.players[seat_idx].uno_called = true;
        self.players[seat_idx].uno_vulnerable = false;

        Ok(vec![UnoEvent::UnoCalled { player }])
    }

    fn handle_catch_uno(
        &mut self,
        seat_idx: usize,
        target: PlayerId,
    ) -> Result<Vec<UnoEvent>, GameError> {
        let catcher = self.players[seat_idx].id;
        if target == catcher {
            return Err(GameError::InvalidAction(
                "cannot catch yourself for not calling UNO".to_string(),
            ));
        }

        let target_idx = self.seat_index(target)?;
        if self.players[target_idx].eliminated
            || !self.players[target_idx].uno_vulnerable
            || self.players[target_idx].hand.len() != 1
        {
            return Err(GameError::InvalidAction(format!(
                "player {target} is not vulnerable to an UNO catch"
            )));
        }

        let mut events = Vec::new();
        let mut drawn = 0usize;
        for _ in 0..2 {
            if let Some(card) = self.draw_one_card(&mut events) {
                self.players[target_idx].hand.push(card);
                drawn += 1;
            } else {
                break;
            }
        }

        self.players[target_idx].uno_vulnerable = false;
        self.players[target_idx].uno_called = false;

        events.push(UnoEvent::UnoCaught {
            catcher,
            target,
            drawn,
        });

        self.check_mercy_rule(target_idx, &mut events);

        Ok(events)
    }

    #[cfg(test)]
    #[allow(clippy::too_many_arguments)]
    pub(crate) fn from_test_state(
        players: Vec<PlayerSeat>,
        current_idx: usize,
        direction: Direction,
        draw_pile: Vec<Card>,
        discard_pile: Vec<Card>,
        active_color: Color,
        pending_draw: u32,
        min_stack_value: u8,
        phase: TurnPhase,
        config: UnoConfig,
        seed: u64,
    ) -> Self {
        Self {
            players,
            current_idx,
            direction,
            draw_pile,
            discard_pile,
            active_color,
            pending_draw,
            min_stack_value,
            phase,
            config,
            rng: ChaCha8Rng::seed_from_u64(seed),
        }
    }
}

impl BoardGame for UnoNoMercyGame {
    type Config = UnoConfig;
    type Action = UnoAction;
    type PlayerView = UnoPlayerView;
    type Event = UnoEvent;

    fn meta() -> GameMeta {
        GameMeta {
            id: "uno-no-mercy",
            name: "UNO Show 'Em No Mercy",
            min_players: 2,
            max_players: 6,
        }
    }

    fn new_game(
        players: Vec<PlayerConfig>,
        config: Self::Config,
        seed: u64,
    ) -> Result<Self, GameError> {
        let meta = Self::meta();
        if players.len() < meta.min_players || players.len() > meta.max_players {
            return Err(GameError::InvalidPlayerCount {
                min: meta.min_players,
                max: meta.max_players,
                got: players.len(),
            });
        }

        if config.initial_hand_size == 0 || config.mercy_limit <= config.initial_hand_size {
            return Err(GameError::InvalidAction(
                "mercy_limit must be greater than initial_hand_size (> 0)".to_string(),
            ));
        }

        let mut seen_ids = HashSet::with_capacity(players.len());
        for p in &players {
            if !seen_ids.insert(p.id) {
                return Err(GameError::InvalidAction(format!(
                    "duplicate player id {}",
                    p.id
                )));
            }
        }

        let mut rng = ChaCha8Rng::seed_from_u64(seed);
        let mut deck = build_no_mercy_deck();
        deck.shuffle(&mut rng);

        let mut seats = Vec::with_capacity(players.len());
        for p in players {
            let mut hand = Vec::with_capacity(config.initial_hand_size);
            for _ in 0..config.initial_hand_size {
                hand.push(
                    deck.pop()
                        .expect("168-card deck is large enough for initial deal"),
                );
            }
            seats.push(PlayerSeat {
                id: p.id,
                name: p.name,
                kind: p.kind,
                hand,
                eliminated: false,
                uno_called: false,
                uno_vulnerable: false,
            });
        }

        // Flip cards until we find a clean starting number card (1..=9).
        let mut skipped = Vec::new();
        let initial_card = loop {
            let candidate = deck.pop().expect("deck always contains number cards 1..=9");
            if matches!(candidate.kind, CardKind::Number(1..=9)) {
                break candidate;
            }
            skipped.push(candidate);
        };
        deck.extend(skipped);
        deck.shuffle(&mut rng);

        let active_color = initial_card
            .color
            .expect("starting number card always has a color");

        Ok(Self {
            players: seats,
            current_idx: 0,
            direction: Direction::Clockwise,
            draw_pile: deck,
            discard_pile: vec![initial_card],
            active_color,
            pending_draw: 0,
            min_stack_value: 0,
            phase: TurnPhase::AwaitingPlay,
            config,
            rng,
        })
    }

    fn status(&self) -> GameStatus {
        match self.phase {
            TurnPhase::GameOver { winner, reason } => GameStatus::Finished {
                winner,
                reason: reason.description_es().to_string(),
            },
            _ => GameStatus::InProgress,
        }
    }

    fn current_turn(&self) -> Option<PlayerId> {
        match self.phase {
            TurnPhase::GameOver { .. } => None,
            TurnPhase::AwaitingSwapTarget { player } => Some(player),
            TurnPhase::AwaitingRouletteColor { victim } => Some(victim),
            TurnPhase::AwaitingPlay => Some(self.players[self.current_idx].id),
        }
    }

    fn active_players(&self) -> Vec<PlayerId> {
        self.players
            .iter()
            .filter(|p| !p.eliminated)
            .map(|p| p.id)
            .collect()
    }

    fn apply_action(
        &mut self,
        player: PlayerId,
        action: Self::Action,
    ) -> Result<Vec<Self::Event>, GameError> {
        if self.is_finished() {
            return Err(GameError::GameAlreadyFinished);
        }

        let expected = self.current_turn().ok_or(GameError::GameAlreadyFinished)?;
        if expected != player {
            return Err(GameError::NotYourTurn {
                expected,
                got: player,
            });
        }

        let seat_idx = self.seat_index(player)?;
        if self.players[seat_idx].eliminated {
            return Err(GameError::InvalidAction(format!(
                "player {player} is eliminated"
            )));
        }

        match (self.phase, action) {
            (
                TurnPhase::AwaitingPlay,
                UnoAction::PlayCard {
                    card_index,
                    chosen_color,
                },
            ) => self.handle_play_card(seat_idx, card_index, chosen_color),
            (TurnPhase::AwaitingPlay, UnoAction::DrawCard) => self.handle_draw_card(seat_idx),
            (TurnPhase::AwaitingPlay, UnoAction::AcceptPenalty) => {
                self.handle_accept_penalty(seat_idx)
            }
            (TurnPhase::AwaitingPlay, UnoAction::CallUno) => self.handle_call_uno(seat_idx),
            (TurnPhase::AwaitingPlay, UnoAction::CatchUno { target }) => {
                self.handle_catch_uno(seat_idx, target)
            }
            (TurnPhase::AwaitingSwapTarget { .. }, UnoAction::ChooseSwapTarget { target }) => {
                self.handle_choose_swap_target(seat_idx, target)
            }
            (TurnPhase::AwaitingRouletteColor { .. }, UnoAction::ChooseRouletteColor { color }) => {
                self.handle_choose_roulette_color(seat_idx, color)
            }
            (phase, other) => Err(GameError::InvalidAction(format!(
                "action {other:?} is not valid in phase {phase:?}"
            ))),
        }
    }

    fn view_for(&self, player: PlayerId) -> Result<Self::PlayerView, GameError> {
        let seat_idx = self.seat_index(player)?;
        let top_card = *self
            .discard_pile
            .last()
            .expect("discard pile always has at least one card");

        Ok(UnoPlayerView {
            viewer: player,
            my_hand: self.players[seat_idx].hand.clone(),
            players: self
                .players
                .iter()
                .map(|p| PublicPlayerInfo {
                    id: p.id,
                    name: p.name.clone(),
                    kind: p.kind,
                    card_count: p.hand.len(),
                    eliminated: p.eliminated,
                    called_uno: p.uno_called,
                    uno_vulnerable: p.uno_vulnerable,
                })
                .collect(),
            current_turn: self.current_turn(),
            direction: self.direction,
            top_card,
            active_color: self.active_color,
            pending_draw: self.pending_draw,
            min_stack_value: self.min_stack_value,
            phase: self.phase,
            draw_pile_count: self.draw_pile.len(),
            discard_pile_count: self.discard_pile.len(),
            mercy_limit: self.config.mercy_limit,
        })
    }

    fn valid_actions(&self, player: PlayerId) -> Vec<Self::Action> {
        if self.current_turn() != Some(player) {
            return Vec::new();
        }
        let Ok(seat_idx) = self.seat_index(player) else {
            return Vec::new();
        };
        if self.players[seat_idx].eliminated {
            return Vec::new();
        }

        match self.phase {
            TurnPhase::GameOver { .. } => Vec::new(),
            TurnPhase::AwaitingSwapTarget { .. } => self
                .players
                .iter()
                .filter(|p| !p.eliminated && p.id != player)
                .map(|p| UnoAction::ChooseSwapTarget { target: p.id })
                .collect(),
            TurnPhase::AwaitingRouletteColor { .. } => Color::ALL
                .into_iter()
                .map(|color| UnoAction::ChooseRouletteColor { color })
                .collect(),
            TurnPhase::AwaitingPlay => {
                let top = *self
                    .discard_pile
                    .last()
                    .expect("discard pile always has at least one card");
                let mut actions = Vec::new();

                for (card_index, card) in self.players[seat_idx].hand.iter().enumerate() {
                    if card.can_play_on(
                        &top,
                        self.active_color,
                        self.pending_draw,
                        self.min_stack_value,
                    ) {
                        if card.requires_chosen_color() {
                            for color in Color::ALL {
                                actions.push(UnoAction::PlayCard {
                                    card_index,
                                    chosen_color: Some(color),
                                });
                            }
                        } else {
                            actions.push(UnoAction::PlayCard {
                                card_index,
                                chosen_color: None,
                            });
                        }
                    }
                }

                if self.pending_draw > 0 {
                    actions.push(UnoAction::AcceptPenalty);
                } else if actions.is_empty() {
                    actions.push(UnoAction::DrawCard);
                }

                let has_playable = actions
                    .iter()
                    .any(|act| matches!(act, UnoAction::PlayCard { .. }));
                let seat = &self.players[seat_idx];
                if !seat.uno_called
                    && ((seat.hand.len() == 2 && has_playable) || seat.hand.len() == 1)
                {
                    actions.push(UnoAction::CallUno);
                }

                for opp in &self.players {
                    if opp.id != player
                        && !opp.eliminated
                        && opp.uno_vulnerable
                        && opp.hand.len() == 1
                    {
                        actions.push(UnoAction::CatchUno { target: opp.id });
                    }
                }

                let has_playable = actions
                    .iter()
                    .any(|act| matches!(act, UnoAction::PlayCard { .. }));
                let seat = &self.players[seat_idx];
                if !seat.uno_called
                    && ((seat.hand.len() == 2 && has_playable) || seat.hand.len() == 1)
                {
                    actions.push(UnoAction::CallUno);
                }

                for opp in &self.players {
                    if opp.id != player
                        && !opp.eliminated
                        && opp.uno_vulnerable
                        && opp.hand.len() == 1
                    {
                        actions.push(UnoAction::CatchUno { target: opp.id });
                    }
                }

                actions
            }
        }
    }
}
