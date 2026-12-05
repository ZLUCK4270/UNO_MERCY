use std::collections::HashMap;

use engine_core::{
    into_dyn_game, BoardGame, BotDifficulty, BotStrategy, GameError, GameStatus, PlayerConfig,
    PlayerId, PlayerKind,
};
use rand::SeedableRng;
use rand_chacha::ChaCha8Rng;

use crate::bot::UnoBot;
use crate::card::{build_no_mercy_deck, Card, CardKind, Color};
use crate::engine::{PlayerSeat, UnoNoMercyGame};
use crate::state::{Direction, TurnPhase, UnoAction, UnoConfig, UnoEvent, WinReason};

fn make_players(count: usize, kind: PlayerKind) -> Vec<PlayerConfig> {
    (0..count)
        .map(|i| PlayerConfig {
            id: PlayerId(i),
            name: format!("Player {i}"),
            kind,
        })
        .collect()
}

fn seat(id: usize, hand: Vec<Card>) -> PlayerSeat {
    PlayerSeat {
        id: PlayerId(id),
        name: format!("P{id}"),
        kind: PlayerKind::Human,
        hand,
        eliminated: false,
        uno_called: false,
        uno_vulnerable: false,
    }
}

#[test]
fn deck_has_exact_168_cards_and_official_distribution() {
    let deck = build_no_mercy_deck();
    assert_eq!(deck.len(), 168);

    let mut per_color = HashMap::new();
    let mut wild_counts = HashMap::new();

    for card in &deck {
        match card.color {
            Some(c) => {
                *per_color.entry((c, card.kind)).or_insert(0usize) += 1;
            }
            None => {
                *wild_counts.entry(card.kind).or_insert(0usize) += 1;
            }
        }
    }

    for color in Color::ALL {
        for n in 0..=9 {
            assert_eq!(per_color[&(color, CardKind::Number(n))], 2);
        }
        assert_eq!(per_color[&(color, CardKind::Skip)], 3);
        assert_eq!(per_color[&(color, CardKind::Reverse)], 3);
        assert_eq!(per_color[&(color, CardKind::DrawTwo)], 3);
        assert_eq!(per_color[&(color, CardKind::DiscardAll)], 3);
        assert_eq!(per_color[&(color, CardKind::SkipEveryone)], 2);
        assert_eq!(per_color[&(color, CardKind::DrawFour)], 2);
    }

    assert_eq!(wild_counts[&CardKind::WildReverseDrawFour], 8);
    assert_eq!(wild_counts[&CardKind::WildColorRoulette], 8);
    assert_eq!(wild_counts[&CardKind::WildDrawSix], 4);
    assert_eq!(wild_counts[&CardKind::WildDrawTen], 4);
}

#[test]
fn mercy_rule_eliminates_at_25_and_last_player_standing_wins() {
    let p0_hand = vec![
        Card::wild(CardKind::WildDrawTen),
        Card::colored(Color::Red, CardKind::Number(5)),
    ];
    let p1_hand = vec![Card::colored(Color::Blue, CardKind::Number(1)); 15];
    let draw_pile = vec![Card::colored(Color::Green, CardKind::Number(3)); 20];

    let mut game = UnoNoMercyGame::from_test_state(
        vec![seat(0, p0_hand), seat(1, p1_hand)],
        0,
        Direction::Clockwise,
        draw_pile,
        vec![Card::colored(Color::Red, CardKind::Number(2))],
        Color::Red,
        0,
        0,
        TurnPhase::AwaitingPlay,
        UnoConfig::default(),
        42,
    );

    game.apply_action(
        PlayerId(0),
        UnoAction::PlayCard {
            card_index: 0,
            chosen_color: Some(Color::Red),
        },
    )
    .unwrap();
    assert_eq!(game.current_turn(), Some(PlayerId(1)));

    let events = game
        .apply_action(PlayerId(1), UnoAction::AcceptPenalty)
        .unwrap();

    assert!(events.contains(&UnoEvent::PlayerEliminated {
        player: PlayerId(1),
        hand_size: 25,
    }));
    assert!(events.contains(&UnoEvent::GameWon {
        winner: PlayerId(0),
        reason: WinReason::LastPlayerStanding,
    }));
    assert_eq!(
        game.status(),
        GameStatus::Finished {
            winner: PlayerId(0),
            reason: WinReason::LastPlayerStanding.description_es().to_string(),
        }
    );
    assert!(game.is_finished());
    assert_eq!(game.active_players(), vec![PlayerId(0)]);
}

#[test]
fn stacking_allows_equal_or_higher_and_rejects_lower() {
    let p0 = vec![
        Card::colored(Color::Red, CardKind::DrawFour),
        Card::colored(Color::Red, CardKind::Number(9)),
    ];
    let p1 = vec![
        Card::colored(Color::Blue, CardKind::DrawTwo),
        Card::wild(CardKind::WildDrawSix),
        Card::colored(Color::Blue, CardKind::Number(1)),
    ];
    let p2 = vec![Card::colored(Color::Green, CardKind::Number(4)); 2];

    let mut game = UnoNoMercyGame::from_test_state(
        vec![seat(0, p0), seat(1, p1), seat(2, p2)],
        0,
        Direction::Clockwise,
        vec![Card::colored(Color::Yellow, CardKind::Number(2)); 20],
        vec![Card::colored(Color::Red, CardKind::Number(1))],
        Color::Red,
        0,
        0,
        TurnPhase::AwaitingPlay,
        UnoConfig::default(),
        7,
    );

    game.apply_action(
        PlayerId(0),
        UnoAction::PlayCard {
            card_index: 0,
            chosen_color: None,
        },
    )
    .unwrap();

    // +2 cannot be stacked on +4.
    let err = game
        .apply_action(
            PlayerId(1),
            UnoAction::PlayCard {
                card_index: 0,
                chosen_color: None,
            },
        )
        .unwrap_err();
    assert!(matches!(err, GameError::InvalidAction(_)));

    // +6 CAN be stacked on +4, raising total to +10.
    game.apply_action(
        PlayerId(1),
        UnoAction::PlayCard {
            card_index: 1,
            chosen_color: Some(Color::Yellow),
        },
    )
    .unwrap();

    let view_p2 = game.view_for(PlayerId(2)).unwrap();
    assert_eq!(view_p2.pending_draw, 10);
    assert_eq!(view_p2.min_stack_value, 6);

    // Drawing a single card while a stack is active must fail.
    let err = game
        .apply_action(PlayerId(2), UnoAction::DrawCard)
        .unwrap_err();
    assert!(matches!(err, GameError::InvalidAction(_)));

    // Accepting penalty draws all 10 cards and skips P2's turn.
    game.apply_action(PlayerId(2), UnoAction::AcceptPenalty)
        .unwrap();
    assert_eq!(game.view_for(PlayerId(2)).unwrap().my_hand.len(), 12);
    assert_eq!(game.current_turn(), Some(PlayerId(0)));
}

#[test]
fn rule_of_seven_swaps_hands_and_validates_target() {
    let p0 = vec![
        Card::colored(Color::Red, CardKind::Number(7)),
        Card::colored(Color::Red, CardKind::Number(8)),
        Card::colored(Color::Red, CardKind::Number(9)),
    ];
    let p1 = vec![Card::colored(Color::Blue, CardKind::Number(3))];
    let mut eliminated_seat = seat(2, vec![]);
    eliminated_seat.eliminated = true;

    let mut game = UnoNoMercyGame::from_test_state(
        vec![seat(0, p0), seat(1, p1), eliminated_seat],
        0,
        Direction::Clockwise,
        vec![Card::colored(Color::Green, CardKind::Number(1)); 10],
        vec![Card::colored(Color::Red, CardKind::Number(2))],
        Color::Red,
        0,
        0,
        TurnPhase::AwaitingPlay,
        UnoConfig::default(),
        11,
    );

    game.apply_action(
        PlayerId(0),
        UnoAction::PlayCard {
            card_index: 0,
            chosen_color: None,
        },
    )
    .unwrap();
    assert_eq!(
        game.view_for(PlayerId(0)).unwrap().phase,
        TurnPhase::AwaitingSwapTarget {
            player: PlayerId(0)
        }
    );

    // Cannot target self or eliminated player.
    assert!(game
        .apply_action(
            PlayerId(0),
            UnoAction::ChooseSwapTarget {
                target: PlayerId(0)
            }
        )
        .is_err());
    assert!(game
        .apply_action(
            PlayerId(0),
            UnoAction::ChooseSwapTarget {
                target: PlayerId(2)
            }
        )
        .is_err());

    game.apply_action(
        PlayerId(0),
        UnoAction::ChooseSwapTarget {
            target: PlayerId(1),
        },
    )
    .unwrap();

    assert_eq!(
        game.view_for(PlayerId(0)).unwrap().my_hand,
        vec![Card::colored(Color::Blue, CardKind::Number(3))]
    );
    assert_eq!(game.view_for(PlayerId(1)).unwrap().my_hand.len(), 2);
    assert_eq!(game.current_turn(), Some(PlayerId(1)));
}

#[test]
fn rule_of_zero_rotates_active_hands_in_both_directions() {
    let p0 = vec![
        Card::colored(Color::Red, CardKind::Number(0)),
        Card::colored(Color::Red, CardKind::Number(1)),
    ];
    let p1 = vec![Card::colored(Color::Blue, CardKind::Number(2))];
    let mut p2_elim = seat(2, vec![]);
    p2_elim.eliminated = true;
    let p3 = vec![Card::colored(Color::Green, CardKind::Number(4))];

    // Clockwise rotation: P0 -> P1, P1 -> P3, P3 -> P0.
    let mut game_cw = UnoNoMercyGame::from_test_state(
        vec![
            seat(0, p0.clone()),
            seat(1, p1.clone()),
            p2_elim.clone(),
            seat(3, p3.clone()),
        ],
        0,
        Direction::Clockwise,
        vec![],
        vec![Card::colored(Color::Red, CardKind::Number(9))],
        Color::Red,
        0,
        0,
        TurnPhase::AwaitingPlay,
        UnoConfig::default(),
        1,
    );
    game_cw
        .apply_action(
            PlayerId(0),
            UnoAction::PlayCard {
                card_index: 0,
                chosen_color: None,
            },
        )
        .unwrap();
    assert_eq!(
        game_cw.view_for(PlayerId(0)).unwrap().my_hand,
        vec![Card::colored(Color::Green, CardKind::Number(4))]
    );
    assert_eq!(
        game_cw.view_for(PlayerId(1)).unwrap().my_hand,
        vec![Card::colored(Color::Red, CardKind::Number(1))]
    );
    assert_eq!(
        game_cw.view_for(PlayerId(3)).unwrap().my_hand,
        vec![Card::colored(Color::Blue, CardKind::Number(2))]
    );

    // CounterClockwise rotation: P0 -> P3, P3 -> P1, P1 -> P0.
    let mut game_ccw = UnoNoMercyGame::from_test_state(
        vec![seat(0, p0), seat(1, p1), p2_elim, seat(3, p3)],
        0,
        Direction::CounterClockwise,
        vec![],
        vec![Card::colored(Color::Red, CardKind::Number(9))],
        Color::Red,
        0,
        0,
        TurnPhase::AwaitingPlay,
        UnoConfig::default(),
        1,
    );
    game_ccw
        .apply_action(
            PlayerId(0),
            UnoAction::PlayCard {
                card_index: 0,
                chosen_color: None,
            },
        )
        .unwrap();
    assert_eq!(
        game_ccw.view_for(PlayerId(0)).unwrap().my_hand,
        vec![Card::colored(Color::Blue, CardKind::Number(2))]
    );
    assert_eq!(
        game_ccw.view_for(PlayerId(3)).unwrap().my_hand,
        vec![Card::colored(Color::Red, CardKind::Number(1))]
    );
    assert_eq!(
        game_ccw.view_for(PlayerId(1)).unwrap().my_hand,
        vec![Card::colored(Color::Green, CardKind::Number(4))]
    );
}

#[test]
fn skip_everyone_grants_immediate_extra_turn() {
    let p0 = vec![
        Card::colored(Color::Green, CardKind::SkipEveryone),
        Card::colored(Color::Blue, CardKind::Number(4)),
    ];
    let p1 = vec![Card::colored(Color::Red, CardKind::Number(1))];
    let p2 = vec![Card::colored(Color::Yellow, CardKind::Number(2))];

    let mut game = UnoNoMercyGame::from_test_state(
        vec![seat(0, p0), seat(1, p1), seat(2, p2)],
        0,
        Direction::Clockwise,
        vec![],
        vec![Card::colored(Color::Green, CardKind::Number(5))],
        Color::Green,
        0,
        0,
        TurnPhase::AwaitingPlay,
        UnoConfig::default(),
        5,
    );

    let events = game
        .apply_action(
            PlayerId(0),
            UnoAction::PlayCard {
                card_index: 0,
                chosen_color: None,
            },
        )
        .unwrap();

    assert!(events.contains(&UnoEvent::EveryoneSkipped {
        player: PlayerId(0)
    }));
    assert_eq!(game.current_turn(), Some(PlayerId(0)));
}

#[test]
fn discard_all_dumps_matching_color_and_wins_if_empty() {
    let p0 = vec![
        Card::colored(Color::Blue, CardKind::DiscardAll),
        Card::colored(Color::Blue, CardKind::Number(3)),
        Card::colored(Color::Blue, CardKind::Skip),
    ];
    let p1 = vec![Card::colored(Color::Red, CardKind::Number(5))];

    let mut game = UnoNoMercyGame::from_test_state(
        vec![seat(0, p0), seat(1, p1)],
        0,
        Direction::Clockwise,
        vec![],
        vec![Card::colored(Color::Blue, CardKind::Number(1))],
        Color::Blue,
        0,
        0,
        TurnPhase::AwaitingPlay,
        UnoConfig::default(),
        9,
    );

    let events = game
        .apply_action(
            PlayerId(0),
            UnoAction::PlayCard {
                card_index: 0,
                chosen_color: None,
            },
        )
        .unwrap();

    assert!(events.contains(&UnoEvent::CardsDiscardedAll {
        player: PlayerId(0),
        color: Color::Blue,
        extra_discarded: 2,
    }));
    assert!(events.contains(&UnoEvent::GameWon {
        winner: PlayerId(0),
        reason: WinReason::EmptiedHand,
    }));
    assert!(game.is_finished());
}

#[test]
fn wild_reverse_draw_four_bounces_in_two_players_and_passes_in_three() {
    // 3 players: reverses and hits previous player (P2).
    let mut game_3p = UnoNoMercyGame::from_test_state(
        vec![
            seat(
                0,
                vec![
                    Card::wild(CardKind::WildReverseDrawFour),
                    Card::colored(Color::Red, CardKind::Number(1)),
                ],
            ),
            seat(1, vec![Card::colored(Color::Red, CardKind::Number(2))]),
            seat(2, vec![Card::colored(Color::Red, CardKind::Number(3))]),
        ],
        0,
        Direction::Clockwise,
        vec![],
        vec![Card::colored(Color::Red, CardKind::Number(9))],
        Color::Red,
        0,
        0,
        TurnPhase::AwaitingPlay,
        UnoConfig::default(),
        12,
    );

    game_3p
        .apply_action(
            PlayerId(0),
            UnoAction::PlayCard {
                card_index: 0,
                chosen_color: Some(Color::Blue),
            },
        )
        .unwrap();
    assert_eq!(game_3p.current_turn(), Some(PlayerId(2)));
    assert_eq!(game_3p.view_for(PlayerId(2)).unwrap().pending_draw, 4);

    // 2 players: bounces back onto P0 unless stacked.
    let mut game_2p = UnoNoMercyGame::from_test_state(
        vec![
            seat(
                0,
                vec![
                    Card::wild(CardKind::WildReverseDrawFour),
                    Card::wild(CardKind::WildDrawSix),
                    Card::colored(Color::Green, CardKind::Number(5)),
                ],
            ),
            seat(1, vec![Card::colored(Color::Red, CardKind::Number(2))]),
        ],
        0,
        Direction::Clockwise,
        vec![],
        vec![Card::colored(Color::Red, CardKind::Number(9))],
        Color::Red,
        0,
        0,
        TurnPhase::AwaitingPlay,
        UnoConfig::default(),
        12,
    );

    game_2p
        .apply_action(
            PlayerId(0),
            UnoAction::PlayCard {
                card_index: 0,
                chosen_color: Some(Color::Green),
            },
        )
        .unwrap();
    assert_eq!(game_2p.current_turn(), Some(PlayerId(0)));
    assert_eq!(game_2p.view_for(PlayerId(0)).unwrap().pending_draw, 4);

    // P0 stacks WildDrawSix to pass +10 to P1!
    game_2p
        .apply_action(
            PlayerId(0),
            UnoAction::PlayCard {
                card_index: 0,
                chosen_color: Some(Color::Yellow),
            },
        )
        .unwrap();
    assert_eq!(game_2p.current_turn(), Some(PlayerId(1)));
    assert_eq!(game_2p.view_for(PlayerId(1)).unwrap().pending_draw, 10);
}

#[test]
fn wild_color_roulette_draws_until_color_ignores_wilds_and_cannot_stack() {
    // Draw pile pops from the end: Blue 2 -> WildDrawTen -> Green 5.
    let draw_pile = vec![
        Card::colored(Color::Red, CardKind::Number(9)),
        Card::colored(Color::Green, CardKind::Number(5)),
        Card::wild(CardKind::WildDrawTen),
        Card::colored(Color::Blue, CardKind::Number(2)),
    ];

    let mut game = UnoNoMercyGame::from_test_state(
        vec![
            seat(
                0,
                vec![
                    Card::wild(CardKind::WildColorRoulette),
                    Card::colored(Color::Red, CardKind::Number(1)),
                ],
            ),
            seat(1, vec![Card::colored(Color::Yellow, CardKind::Number(4))]),
            seat(2, vec![Card::colored(Color::Yellow, CardKind::Number(7))]),
        ],
        0,
        Direction::Clockwise,
        draw_pile,
        vec![Card::colored(Color::Red, CardKind::Number(3))],
        Color::Red,
        0,
        0,
        TurnPhase::AwaitingPlay,
        UnoConfig::default(),
        99,
    );

    game.apply_action(
        PlayerId(0),
        UnoAction::PlayCard {
            card_index: 0,
            chosen_color: None,
        },
    )
    .unwrap();
    assert_eq!(game.current_turn(), Some(PlayerId(1)));
    assert_eq!(
        game.view_for(PlayerId(1)).unwrap().phase,
        TurnPhase::AwaitingRouletteColor {
            victim: PlayerId(1)
        }
    );

    let events = game
        .apply_action(
            PlayerId(1),
            UnoAction::ChooseRouletteColor {
                color: Color::Green,
            },
        )
        .unwrap();

    assert!(events.contains(&UnoEvent::RouletteResolved {
        victim: PlayerId(1),
        chosen_color: Color::Green,
        drawn_count: 3,
        matched_card: Some(Card::colored(Color::Green, CardKind::Number(5))),
    }));
    assert_eq!(game.view_for(PlayerId(1)).unwrap().my_hand.len(), 4);
    assert_eq!(
        game.view_for(PlayerId(2)).unwrap().active_color,
        Color::Green
    );
    assert_eq!(game.current_turn(), Some(PlayerId(2)));

    // Verify WildColorRoulette is never stackable on a pending draw.
    assert!(!Card::wild(CardKind::WildColorRoulette).can_play_on(
        &Card::colored(Color::Red, CardKind::DrawTwo),
        Color::Red,
        2,
        2
    ));
}

#[test]
fn view_for_redacts_opponent_hands_and_rejects_unknown_player() {
    let players = make_players(3, PlayerKind::Human);
    let game = UnoNoMercyGame::new_game(players, UnoConfig::default(), 123).unwrap();

    let view0 = game.view_for(PlayerId(0)).unwrap();
    let view1 = game.view_for(PlayerId(1)).unwrap();

    assert_eq!(view0.my_hand.len(), 7);
    assert_eq!(view1.my_hand.len(), 7);
    assert_eq!(view0.players.len(), 3);
    assert_ne!(view0.my_hand, view1.my_hand);

    assert_eq!(
        game.view_for(PlayerId(99)).unwrap_err(),
        GameError::InvalidPlayer(PlayerId(99))
    );
}

#[test]
fn full_bot_matches_complete_cleanly_across_all_difficulties() {
    for (idx, difficulty) in [
        BotDifficulty::Easy,
        BotDifficulty::Normal,
        BotDifficulty::Hard,
        BotDifficulty::Ruthless,
    ]
    .into_iter()
    .enumerate()
    {
        let players = make_players(4, PlayerKind::Bot(difficulty));
        let mut game =
            UnoNoMercyGame::new_game(players, UnoConfig::default(), 1000 + idx as u64).unwrap();
        let bot = UnoBot::new(difficulty);
        let mut rng = ChaCha8Rng::seed_from_u64(500 + idx as u64);

        let mut steps = 0;
        while !game.is_finished() && steps < 2500 {
            let turn = game.current_turn().expect("in-progress match has a turn");
            let view = game.view_for(turn).unwrap();
            let valid = game.valid_actions(turn);
            let action = bot
                .choose_action(&view, &valid, &mut rng)
                .expect("bot always chooses an action when valid_actions is non-empty");
            game.apply_action(turn, action).unwrap();
            steps += 1;
        }

        assert!(
            game.is_finished(),
            "bot match with {difficulty:?} did not finish within 2500 steps"
        );
    }
}

#[test]
fn dyn_board_game_json_roundtrip_works() {
    let players = make_players(2, PlayerKind::Human);
    let game = UnoNoMercyGame::new_game(players, UnoConfig::default(), 77).unwrap();
    let mut dyn_game = into_dyn_game(game);

    assert_eq!(dyn_game.game_id(), "uno-no-mercy");
    let turn = dyn_game.current_turn().unwrap();
    let view_json = dyn_game.view_for_json(turn).unwrap();
    assert_eq!(view_json["viewer"], 0);

    let actions = dyn_game.valid_actions_json(turn).unwrap();
    assert!(!actions.is_empty());

    let last_action = actions.last().unwrap().clone();
    let events_json = dyn_game.apply_action_json(turn, last_action).unwrap();
    assert!(!events_json.is_empty());
}

#[test]
fn draw_until_playable_draws_until_match_and_keeps_turn() {
    let p0 = vec![
        Card::colored(Color::Blue, CardKind::Number(8)),
        Card::colored(Color::Red, CardKind::Number(9)),
    ];
    let p1 = vec![Card::colored(Color::Green, CardKind::Number(2))];
    // Draw pile pops from the end: Green 4 -> Yellow 3 -> Red 7 (matches active color Red!).
    let draw_pile = vec![
        Card::colored(Color::Blue, CardKind::Number(1)),
        Card::colored(Color::Red, CardKind::Number(7)),
        Card::colored(Color::Yellow, CardKind::Number(3)),
        Card::colored(Color::Green, CardKind::Number(4)),
    ];

    let mut game = UnoNoMercyGame::from_test_state(
        vec![seat(0, p0), seat(1, p1)],
        0,
        Direction::Clockwise,
        draw_pile,
        vec![Card::colored(Color::Red, CardKind::Number(5))],
        Color::Red,
        0,
        0,
        TurnPhase::AwaitingPlay,
        UnoConfig::default(),
        10,
    );

    // P0 already holds Red 9, so DrawCard must be rejected.
    let err = game
        .apply_action(PlayerId(0), UnoAction::DrawCard)
        .unwrap_err();
    assert!(matches!(err, GameError::InvalidAction(_)));

    // Remove Red 9 by playing it on Red 5, leaving P1 with Green 2 on top Red 9.
    game.apply_action(
        PlayerId(0),
        UnoAction::PlayCard {
            card_index: 1,
            chosen_color: None,
        },
    )
    .unwrap();
    assert_eq!(game.current_turn(), Some(PlayerId(1)));

    // P1 cannot play Green 2 on Red 9 -> draws 3 cards until Red 7, keeps turn to play it.
    let events = game.apply_action(PlayerId(1), UnoAction::DrawCard).unwrap();
    assert!(events.contains(&UnoEvent::CardsDrawn {
        player: PlayerId(1),
        count: 3,
    }));
    assert_eq!(game.view_for(PlayerId(1)).unwrap().my_hand.len(), 4);
    assert_eq!(game.current_turn(), Some(PlayerId(1)));
}

#[test]
fn draw_until_playable_triggers_mercy_ko_at_25_even_if_25th_matches() {
    let p0 = vec![Card::colored(Color::Blue, CardKind::Number(4)); 23];
    let p1 = vec![Card::colored(Color::Red, CardKind::Number(2))];
    // 1st draw: Green 1 (24 cards), 2nd draw: Red 8 (25th card, playable, still Mercy KO).
    let draw_pile = vec![
        Card::colored(Color::Red, CardKind::Number(8)),
        Card::colored(Color::Green, CardKind::Number(1)),
    ];

    let mut game = UnoNoMercyGame::from_test_state(
        vec![seat(0, p0), seat(1, p1)],
        0,
        Direction::Clockwise,
        draw_pile,
        vec![Card::colored(Color::Red, CardKind::Number(5))],
        Color::Red,
        0,
        0,
        TurnPhase::AwaitingPlay,
        UnoConfig::default(),
        15,
    );

    let events = game.apply_action(PlayerId(0), UnoAction::DrawCard).unwrap();
    assert!(events.contains(&UnoEvent::PlayerEliminated {
        player: PlayerId(0),
        hand_size: 25,
    }));
    assert!(events.contains(&UnoEvent::GameWon {
        winner: PlayerId(1),
        reason: WinReason::LastPlayerStanding,
    }));
    assert!(game.is_finished());
}

#[test]
fn uno_callout_prevents_catch_and_missing_callout_allows_plus_two_catch() {
    let p0 = vec![
        Card::colored(Color::Red, CardKind::Number(4)),
        Card::colored(Color::Blue, CardKind::Number(7)),
    ];
    let p1 = vec![
        Card::colored(Color::Red, CardKind::Number(8)),
        Card::colored(Color::Green, CardKind::Number(2)),
    ];
    let p2 = vec![Card::colored(Color::Red, CardKind::Number(6))];

    let mut game = UnoNoMercyGame::from_test_state(
        vec![seat(0, p0), seat(1, p1), seat(2, p2)],
        0,
        Direction::Clockwise,
        vec![Card::colored(Color::Yellow, CardKind::Number(3)); 10],
        vec![Card::colored(Color::Red, CardKind::Number(1))],
        Color::Red,
        0,
        0,
        TurnPhase::AwaitingPlay,
        UnoConfig::default(),
        21,
    );

    // P0 plays down to 1 card WITHOUT calling UNO -> becomes vulnerable.
    game.apply_action(
        PlayerId(0),
        UnoAction::PlayCard {
            card_index: 0,
            chosen_color: None,
        },
    )
    .unwrap();
    assert!(game.view_for(PlayerId(1)).unwrap().players[0].uno_vulnerable);
    assert!(game
        .valid_actions(PlayerId(1))
        .contains(&UnoAction::CatchUno {
            target: PlayerId(0)
        }));

    // P1 catches P0 before playing -> P0 draws +2 cards, P1 keeps turn.
    let catch_events = game
        .apply_action(
            PlayerId(1),
            UnoAction::CatchUno {
                target: PlayerId(0),
            },
        )
        .unwrap();
    assert!(catch_events.contains(&UnoEvent::UnoCaught {
        catcher: PlayerId(1),
        target: PlayerId(0),
        drawn: 2,
    }));
    assert_eq!(game.view_for(PlayerId(0)).unwrap().my_hand.len(), 3);
    assert_eq!(game.current_turn(), Some(PlayerId(1)));

    // Now P1 calls UNO BEFORE playing down to 1 card -> protected against P2.
    let call_events = game.apply_action(PlayerId(1), UnoAction::CallUno).unwrap();
    assert!(call_events.contains(&UnoEvent::UnoCalled {
        player: PlayerId(1),
    }));
    game.apply_action(
        PlayerId(1),
        UnoAction::PlayCard {
            card_index: 0,
            chosen_color: None,
        },
    )
    .unwrap();

    let p1_public = &game.view_for(PlayerId(2)).unwrap().players[1];
    assert!(p1_public.called_uno);
    assert!(!p1_public.uno_vulnerable);
    assert!(!game
        .valid_actions(PlayerId(2))
        .contains(&UnoAction::CatchUno {
            target: PlayerId(1)
        }));
}

#[test]
fn ruthless_bot_prioritizes_mercy_ko_and_positional_zero_and_reverse() {
    let bot = UnoBot::new(BotDifficulty::Ruthless);
    let mut rng = ChaCha8Rng::seed_from_u64(42);

    // Case 1: Next opponent has 18 cards and Ruthless holds WildDrawTen -> immediate KO kill-shot!
    let mut game_ko = UnoNoMercyGame::from_test_state(
        vec![
            seat(
                0,
                vec![
                    Card::colored(Color::Red, CardKind::Number(3)),
                    Card::wild(CardKind::WildDrawTen),
                ],
            ),
            seat(1, vec![Card::colored(Color::Blue, CardKind::Number(2)); 18]),
            seat(2, vec![Card::colored(Color::Green, CardKind::Number(4)); 6]),
        ],
        0,
        Direction::Clockwise,
        vec![],
        vec![Card::colored(Color::Red, CardKind::Number(5))],
        Color::Red,
        0,
        0,
        TurnPhase::AwaitingPlay,
        UnoConfig::default(),
        1,
    );
    let view_ko = game_ko.view_for(PlayerId(0)).unwrap();
    let valid_ko = game_ko.valid_actions(PlayerId(0));
    let choice_ko = bot.choose_action(&view_ko, &valid_ko, &mut rng).unwrap();
    // Calls UNO first if available on 2 cards, or plays WildDrawTen directly; let's check after CallUno too.
    if choice_ko == UnoAction::CallUno {
        game_ko.apply_action(PlayerId(0), choice_ko).unwrap();
        let view2 = game_ko.view_for(PlayerId(0)).unwrap();
        let valid2 = game_ko.valid_actions(PlayerId(0));
        let play_ko = bot.choose_action(&view2, &valid2, &mut rng).unwrap();
        assert!(matches!(play_ko, UnoAction::PlayCard { card_index: 1, .. }));
    } else {
        assert!(matches!(
            choice_ko,
            UnoAction::PlayCard { card_index: 1, .. }
        ));
    }

    // Case 2: Ruthless has 6 cards, prev player (P2) has 1 card, next player (P1) has 8 cards -> plays Number(0) to steal 1-card hand!
    let mut p0_zero = seat(0, vec![Card::colored(Color::Red, CardKind::Number(4)); 5]);
    p0_zero
        .hand
        .push(Card::colored(Color::Red, CardKind::Number(0)));
    let game_zero = UnoNoMercyGame::from_test_state(
        vec![
            p0_zero,
            seat(1, vec![Card::colored(Color::Blue, CardKind::Number(2)); 8]),
            seat(2, vec![Card::colored(Color::Green, CardKind::Number(7))]),
        ],
        0,
        Direction::Clockwise,
        vec![],
        vec![Card::colored(Color::Red, CardKind::Number(9))],
        Color::Red,
        0,
        0,
        TurnPhase::AwaitingPlay,
        UnoConfig::default(),
        2,
    );
    let view_z = game_zero.view_for(PlayerId(0)).unwrap();
    let valid_z = game_zero.valid_actions(PlayerId(0));
    let choice_z = bot.choose_action(&view_z, &valid_z, &mut rng).unwrap();
    assert_eq!(
        choice_z,
        UnoAction::PlayCard {
            card_index: 5,
            chosen_color: None,
        }
    );

    // Case 3: Next player (P1) has 1 card, prev player (P2) has 6 cards -> plays Reverse instead of plain Number(4) to deny P1.
    let game_rev = UnoNoMercyGame::from_test_state(
        vec![
            seat(
                0,
                vec![
                    Card::colored(Color::Red, CardKind::Number(4)),
                    Card::colored(Color::Red, CardKind::Reverse),
                    Card::colored(Color::Blue, CardKind::Number(8)),
                ],
            ),
            seat(1, vec![Card::colored(Color::Blue, CardKind::Number(2))]),
            seat(2, vec![Card::colored(Color::Green, CardKind::Number(7)); 6]),
        ],
        0,
        Direction::Clockwise,
        vec![],
        vec![Card::colored(Color::Red, CardKind::Number(9))],
        Color::Red,
        0,
        0,
        TurnPhase::AwaitingPlay,
        UnoConfig::default(),
        3,
    );
    let view_r = game_rev.view_for(PlayerId(0)).unwrap();
    let valid_r = game_rev.valid_actions(PlayerId(0));
    let choice_r = bot.choose_action(&view_r, &valid_r, &mut rng).unwrap();
    assert_eq!(
        choice_r,
        UnoAction::PlayCard {
            card_index: 1,
            chosen_color: None,
        }
    );
}
