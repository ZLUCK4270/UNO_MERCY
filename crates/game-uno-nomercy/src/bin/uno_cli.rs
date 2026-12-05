use std::io::{self, Write};
use std::thread;
use std::time::Duration;

use engine_core::{
    BoardGame, BotDifficulty, BotStrategy, GameStatus, PlayerConfig, PlayerId, PlayerKind,
};
use game_uno_nomercy::{
    Card, Color, Direction, TurnPhase, UnoAction, UnoBot, UnoConfig, UnoEvent, UnoNoMercyGame,
    UnoPlayerView,
};
use rand::{Rng, RngCore};

const RESET: &str = "\x1b[0m";
const BOLD: &str = "\x1b[1m";
const DIM: &str = "\x1b[2m";

fn ansi_color(color: Option<Color>) -> &'static str {
    match color {
        Some(Color::Red) => "\x1b[91m",
        Some(Color::Yellow) => "\x1b[93m",
        Some(Color::Green) => "\x1b[92m",
        Some(Color::Blue) => "\x1b[94m",
        None => "\x1b[95m",
    }
}

fn format_card_ansi(card: &Card) -> String {
    format!("{}{card}{RESET}", ansi_color(card.color))
}

fn read_line(prompt: &str) -> String {
    print!("{prompt}");
    let _ = io::stdout().flush();
    let mut buf = String::new();
    let _ = io::stdin().read_line(&mut buf);
    buf.trim().to_string()
}

fn read_usize(prompt: &str, min: usize, max: usize, default: usize) -> usize {
    loop {
        let input = read_line(prompt);
        if input.is_empty() {
            return default;
        }
        if let Ok(val) = input.parse::<usize>() {
            if val >= min && val <= max {
                return val;
            }
        }
        println!("  Entrada inválida. Ingresa un número entre {min} y {max}.");
    }
}

fn prompt_color() -> Color {
    println!("  Elige un color:");
    println!(
        "    1) {}Rojo{RESET}  2) {}Amarillo{RESET}  3) {}Verde{RESET}  4) {}Azul{RESET}",
        ansi_color(Some(Color::Red)),
        ansi_color(Some(Color::Yellow)),
        ansi_color(Some(Color::Green)),
        ansi_color(Some(Color::Blue)),
    );
    let choice = read_usize("  Color [1-4]: ", 1, 4, 1);
    Color::ALL[choice - 1]
}

fn print_table(view: &UnoPlayerView, players: &[PlayerConfig]) {
    println!("\n================================================================");
    println!(
        "{BOLD}UNO SHOW 'EM NO MERCY{RESET} | Mazo: {} | Descarte: {} | Sentido: {}",
        view.draw_pile_count,
        view.discard_pile_count,
        match view.direction {
            Direction::Clockwise => "Horario (↻)",
            Direction::CounterClockwise => "Antihorario (↺)",
        }
    );
    println!("----------------------------------------------------------------");

    for p in &view.players {
        let marker = if Some(p.id) == view.current_turn {
            "👉"
        } else {
            "  "
        };
        let kind_label = match players.iter().find(|cfg| cfg.id == p.id).map(|c| c.kind) {
            Some(PlayerKind::Human) => "Tú",
            Some(PlayerKind::Bot(BotDifficulty::Easy)) => "Bot Fácil",
            Some(PlayerKind::Bot(BotDifficulty::Normal)) => "Bot Normal",
            Some(PlayerKind::Bot(BotDifficulty::Hard)) => "Bot No Mercy",
            Some(PlayerKind::Bot(BotDifficulty::Ruthless)) => "Bot Despiadado",
            None => "Jugador",
        };
        if p.eliminated {
            println!(
                "{marker} {DIM}{} ({kind_label}) - ELIMINADO (Mercy Rule){RESET}",
                p.name
            );
        } else {
            let mercy_warn = if p.card_count >= view.mercy_limit.saturating_sub(5) {
                " \x1b[91m⚠ PELIGRO MERCY\x1b[0m"
            } else {
                ""
            };
            println!(
                "{marker} {:<14} ({:<12}) | {:>2} cartas{mercy_warn}",
                p.name, kind_label, p.card_count
            );
        }
    }

    println!("----------------------------------------------------------------");
    println!(
        "Carta en mesa: {} | Color activo: {}{}{}",
        format_card_ansi(&view.top_card),
        ansi_color(Some(view.active_color)),
        view.active_color.name_es(),
        RESET
    );
    if view.pending_draw > 0 {
        println!(
            "\x1b[91m🔥 PENALIZACIÓN ACTIVA: +{} cartas (mínimo para apilar: +{})\x1b[0m",
            view.pending_draw, view.min_stack_value
        );
    }
    println!("================================================================");
}

fn print_events(events: &[UnoEvent], players: &[PlayerConfig]) {
    let name_of = |id: PlayerId| -> String {
        players
            .iter()
            .find(|p| p.id == id)
            .map(|p| p.name.clone())
            .unwrap_or_else(|| id.to_string())
    };

    for ev in events {
        match ev {
            UnoEvent::CardPlayed {
                player,
                card,
                new_active_color,
            } => {
                println!(
                    "  ▶ {} jugó {} (color activo: {}{}{})",
                    name_of(*player),
                    format_card_ansi(card),
                    ansi_color(Some(*new_active_color)),
                    new_active_color.name_es(),
                    RESET
                );
            }
            UnoEvent::CardsDiscardedAll {
                player,
                color,
                extra_discarded,
            } => {
                println!(
                    "  💥 {} descartó {} cartas extra de color {}!",
                    name_of(*player),
                    extra_discarded,
                    color.name_es()
                );
            }
            UnoEvent::CardsDrawn { player, count } => {
                println!("  🃏 {} robó {} carta(s).", name_of(*player), count);
            }
            UnoEvent::PenaltyAccepted { player, drawn } => {
                println!(
                    "  💀 {} aceptó la penalización y robó {} cartas!",
                    name_of(*player),
                    drawn
                );
            }
            UnoEvent::PlayerSkipped { player } => {
                println!("  ⏭ {} pierde su turno.", name_of(*player));
            }
            UnoEvent::EveryoneSkipped { player } => {
                println!("  ⚡ ¡Salta a Todos! {} vuelve a jugar.", name_of(*player));
            }
            UnoEvent::DirectionReversed { direction } => {
                let dir = match direction {
                    Direction::Clockwise => "Horario",
                    Direction::CounterClockwise => "Antihorario",
                };
                println!("  🔄 Sentido invertido a {dir}.");
            }
            UnoEvent::HandsRotated { .. } => {
                println!("  🌀 ¡Regla del 0! Todas las manos rotaron.");
            }
            UnoEvent::HandsSwapped { player_a, player_b } => {
                println!(
                    "  🤝 ¡Regla del 7! {} intercambió mano con {}.",
                    name_of(*player_a),
                    name_of(*player_b)
                );
            }
            UnoEvent::RouletteTriggered { by, victim } => {
                println!(
                    "  🎰 {} lanzó Ruleta de Color contra {}!",
                    name_of(*by),
                    name_of(*victim)
                );
            }
            UnoEvent::RouletteResolved {
                victim,
                chosen_color,
                drawn_count,
                ..
            } => {
                println!(
                    "  🎯 {} eligió {} y robó {} carta(s) en la ruleta.",
                    name_of(*victim),
                    chosen_color.name_es(),
                    drawn_count
                );
            }
            UnoEvent::UnoCalled { player } => {
                println!("  📢 ¡{} cantó UNO!", name_of(*player));
            }
            UnoEvent::UnoCaught {
                catcher,
                target,
                drawn,
            } => {
                println!(
                    "  🚨 ¡{} atrapó a {} sin cantar UNO! (+{} cartas)",
                    name_of(*catcher),
                    name_of(*target),
                    drawn
                );
            }
            UnoEvent::PlayerEliminated { player, hand_size } => {
                println!(
                    "  \x1b[91m☠ ¡MERCY RULE! {} llegó a {} cartas y quedó ELIMINADO.\x1b[0m",
                    name_of(*player),
                    hand_size
                );
            }
            UnoEvent::DeckReshuffled { cards_returned } => {
                println!("  ♻ Mazo agotado: se rebarajaron {cards_returned} cartas del descarte.");
            }
            UnoEvent::GameWon { winner, reason } => {
                println!(
                    "\n🏆 {BOLD}¡{} GANÓ LA PARTIDA!{RESET} ({})",
                    name_of(*winner),
                    reason.description_es()
                );
            }
            UnoEvent::GameStarted { .. } => {}
        }
    }
}

fn human_choose_action(view: &UnoPlayerView, valid: &[UnoAction]) -> UnoAction {
    match view.phase {
        TurnPhase::AwaitingSwapTarget { .. } => {
            println!("\n{BOLD}¡Jugaste un 7! Elige con quién intercambiar mano:{RESET}");
            let targets: Vec<PlayerId> = valid
                .iter()
                .filter_map(|a| match a {
                    UnoAction::ChooseSwapTarget { target } => Some(*target),
                    _ => None,
                })
                .collect();
            for (i, target_id) in targets.iter().enumerate() {
                if let Some(info) = view.players.iter().find(|p| p.id == *target_id) {
                    println!("  {}) {} ({} cartas)", i + 1, info.name, info.card_count);
                }
            }
            let choice = read_usize(
                &format!("  Objetivo [1-{}]: ", targets.len()),
                1,
                targets.len(),
                1,
            );
            UnoAction::ChooseSwapTarget {
                target: targets[choice - 1],
            }
        }
        TurnPhase::AwaitingRouletteColor { .. } => {
            println!("\n{BOLD}¡Ruleta de Color! Elige un color y robarás hasta que salga:{RESET}");
            let color = prompt_color();
            UnoAction::ChooseRouletteColor { color }
        }
        TurnPhase::AwaitingPlay => {
            println!("\n{BOLD}Tu mano ({} cartas):{RESET}", view.my_hand.len());
            for (idx, card) in view.my_hand.iter().enumerate() {
                let playable = card.can_play_on(
                    &view.top_card,
                    view.active_color,
                    view.pending_draw,
                    view.min_stack_value,
                );
                let tag = if playable {
                    "\x1b[92m[JUGABLE]\x1b[0m"
                } else {
                    ""
                };
                println!("  {:>2}) {} {tag}", idx + 1, format_card_ansi(card));
            }
            if view.pending_draw > 0 {
                println!(
                    "   0) \x1b[91mAceptar penalización (+{} cartas)\x1b[0m",
                    view.pending_draw
                );
            } else if valid.contains(&UnoAction::DrawCard) {
                println!("   0) Robar del mazo hasta poder jugar");
            }
            if valid.contains(&UnoAction::CallUno) {
                println!("  98) \x1b[93m¡Cantar UNO!\x1b[0m");
            }
            let catch_targets: Vec<PlayerId> = valid
                .iter()
                .filter_map(|act| match act {
                    UnoAction::CatchUno { target } => Some(*target),
                    _ => None,
                })
                .collect();
            if !catch_targets.is_empty() {
                println!("  99) \x1b[91mAtrapar rival sin cantar UNO (+2)\x1b[0m");
            }

            loop {
                let choice = read_usize(
                    &format!("Elige una opción [0-{}]: ", view.my_hand.len()),
                    0,
                    99,
                    0,
                );

                if choice == 98 && valid.contains(&UnoAction::CallUno) {
                    return UnoAction::CallUno;
                }
                if choice == 99 {
                    if let Some(&target) = catch_targets.first() {
                        return UnoAction::CatchUno { target };
                    }
                }
                if choice == 0 {
                    if view.pending_draw > 0 {
                        return UnoAction::AcceptPenalty;
                    }
                    if valid.contains(&UnoAction::DrawCard) {
                        return UnoAction::DrawCard;
                    }
                    println!("  Ya tienes cartas jugables en tu mano.");
                    continue;
                }
                if choice > view.my_hand.len() {
                    println!("  Opción fuera de rango.");
                    continue;
                }

                let card_index = choice - 1;
                let card = view.my_hand[card_index];
                if !card.can_play_on(
                    &view.top_card,
                    view.active_color,
                    view.pending_draw,
                    view.min_stack_value,
                ) {
                    println!(
                        "  Esa carta no se puede jugar ahora. Elige una marcada [JUGABLE] o 0."
                    );
                    continue;
                }

                let chosen_color = if card.requires_chosen_color() {
                    Some(prompt_color())
                } else {
                    None
                };

                return UnoAction::PlayCard {
                    card_index,
                    chosen_color,
                };
            }
        }
        TurnPhase::GameOver { .. } => unreachable!("human_choose_action not called after GameOver"),
    }
}

fn main() {
    println!("{BOLD}=== UNO SHOW 'EM NO MERCY — Demo Consola (Fase 1) ==={RESET}");
    let player_name = {
        let raw = read_line("Tu nombre [Jugador]: ");
        if raw.is_empty() {
            "Jugador".to_string()
        } else {
            raw
        }
    };
    let bot_count = read_usize("Cantidad de Bots (1-5) [3]: ", 1, 5, 3);
    println!("Dificultad de los Bots:");
    println!("  1) Fácil   2) Normal   3) No Mercy   4) Despiadado");
    let diff_choice = read_usize("Elige dificultad [1-4, default 2]: ", 1, 4, 2);
    let difficulty = match diff_choice {
        1 => BotDifficulty::Easy,
        3 => BotDifficulty::Hard,
        4 => BotDifficulty::Ruthless,
        _ => BotDifficulty::Normal,
    };

    let mut players = vec![PlayerConfig {
        id: PlayerId(0),
        name: player_name,
        kind: PlayerKind::Human,
    }];
    for i in 1..=bot_count {
        players.push(PlayerConfig {
            id: PlayerId(i),
            name: format!("Bot-{i}"),
            kind: PlayerKind::Bot(difficulty),
        });
    }

    let mut rng = rand::thread_rng();
    let seed = rng.next_u64();
    let mut game = UnoNoMercyGame::new_game(players.clone(), UnoConfig::default(), seed)
        .expect("valid player configuration");
    let bot_strategy = UnoBot::new(difficulty);

    while !game.is_finished() {
        let current_id = game.current_turn().expect("game is in progress");
        let view = game.view_for(current_id).expect("valid player");

        let is_human = players
            .iter()
            .find(|p| p.id == current_id)
            .is_some_and(|p| matches!(p.kind, PlayerKind::Human));

        let action = if is_human {
            let human_view = game.view_for(PlayerId(0)).expect("human exists");
            print_table(&human_view, &players);
            let valid = game.valid_actions(current_id);
            human_choose_action(&human_view, &valid)
        } else {
            let bot_name = players
                .iter()
                .find(|p| p.id == current_id)
                .map(|p| p.name.as_str())
                .unwrap_or("Bot");
            println!("\n{DIM}⏳ {bot_name} está pensando...{RESET}");
            let (min_ms, max_ms) = bot_strategy.think_delay_ms();
            let delay = rng.gen_range(min_ms..=max_ms);
            thread::sleep(Duration::from_millis(delay));

            let valid = game.valid_actions(current_id);
            bot_strategy
                .choose_action(&view, &valid, &mut rng)
                .expect("bot always picks a valid action")
        };

        let events = game
            .apply_action(current_id, action)
            .expect("chosen action is valid");
        print_events(&events, &players);
    }

    if let GameStatus::Finished { winner, reason } = game.status() {
        let winner_name = players
            .iter()
            .find(|p| p.id == winner)
            .map(|p| p.name.as_str())
            .unwrap_or("Desconocido");
        println!("\nPartida terminada. Ganador: {winner_name} — {reason}");
    }
}
