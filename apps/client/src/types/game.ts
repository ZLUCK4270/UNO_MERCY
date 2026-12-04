export type Color = "red" | "yellow" | "green" | "blue";

export const ALL_COLORS: Color[] = ["red", "yellow", "green", "blue"];

export const COLOR_LABELS_ES: Record<Color, string> = {
  red: "Rojo",
  yellow: "Amarillo",
  green: "Verde",
  blue: "Azul",
};

export type CardKind =
  | { kind: "number"; value: number }
  | { kind: "skip" }
  | { kind: "reverse" }
  | { kind: "draw_two" }
  | { kind: "discard_all" }
  | { kind: "skip_everyone" }
  | { kind: "draw_four" }
  | { kind: "wild_reverse_draw_four" }
  | { kind: "wild_color_roulette" }
  | { kind: "wild_draw_six" }
  | { kind: "wild_draw_ten" };

export interface Card {
  color: Color | null;
  kind: CardKind;
}

export type Direction = "clockwise" | "counter_clockwise";

export type WinReason = "emptied_hand" | "last_player_standing";

export type TurnPhase =
  | { phase: "awaiting_play" }
  | { phase: "awaiting_swap_target"; player: number }
  | { phase: "awaiting_roulette_color"; victim: number }
  | { phase: "game_over"; winner: number; reason: WinReason };

export type BotDifficulty = "easy" | "normal" | "hard" | "ruthless";

export type PlayerKind =
  | { type: "human" }
  | { type: "bot"; difficulty: BotDifficulty };

export interface PublicPlayerInfo {
  id: number;
  name: string;
  kind: PlayerKind;
  card_count: number;
  eliminated: boolean;
  called_uno?: boolean;
  uno_vulnerable?: boolean;
}

export interface UnoPlayerView {
  viewer: number;
  my_hand: Card[];
  players: PublicPlayerInfo[];
  current_turn: number | null;
  direction: Direction;
  top_card: Card;
  active_color: Color;
  pending_draw: number;
  min_stack_value: number;
  phase: TurnPhase;
  draw_pile_count: number;
  discard_pile_count: number;
  mercy_limit: number;
}

export type UnoAction =
  | { type: "play_card"; card_index: number; chosen_color: Color | null }
  | { type: "draw_card" }
  | { type: "accept_penalty" }
  | { type: "call_uno" }
  | { type: "catch_uno"; target: number }
  | { type: "choose_swap_target"; target: number }
  | { type: "choose_roulette_color"; color: Color };

export type UnoEvent =
  | { event: "game_started"; first_player: number; initial_card: Card }
  | { event: "card_played"; player: number; card: Card; new_active_color: Color }
  | { event: "cards_discarded_all"; player: number; color: Color; extra_discarded: number }
  | { event: "cards_drawn"; player: number; count: number }
  | { event: "penalty_accepted"; player: number; drawn: number }
  | { event: "player_skipped"; player: number }
  | { event: "everyone_skipped"; player: number }
  | { event: "direction_reversed"; direction: Direction }
  | { event: "hands_rotated"; direction: Direction }
  | { event: "hands_swapped"; player_a: number; player_b: number }
  | { event: "roulette_triggered"; by: number; victim: number }
  | {
      event: "roulette_resolved";
      victim: number;
      chosen_color: Color;
      drawn_count: number;
      matched_card: Card | null;
    }
  | { event: "player_eliminated"; player: number; hand_size: number }
  | { event: "deck_reshuffled"; cards_returned: number }
  | { event: "uno_called"; player: number }
  | { event: "uno_caught"; catcher: number; target: number; drawn: number }
  | { event: "game_won"; winner: number; reason: WinReason };

export interface GameMeta {
  id: string;
  name: string;
  min_players: number;
  max_players: number;
}

export interface RoomPlayerInfo {
  id: number;
  name: string;
  kind: PlayerKind;
  is_host: boolean;
  connected: boolean;
}

export interface RoomSummary {
  code: string;
  game_id: string;
  is_public: boolean;
  started: boolean;
  player_count: number;
  max_players: number;
  players: RoomPlayerInfo[];
}

export type ClientMessage =
  | {
      type: "create_room";
      player_name: string;
      game_id: string;
      is_public: boolean;
      max_players: number;
    }
  | { type: "join_room"; code: string; player_name: string }
  | { type: "reconnect_room"; code: string; reconnect_token: string }
  | { type: "list_public_rooms" }
  | { type: "fill_with_bots"; difficulty: BotDifficulty }
  | { type: "remove_bots" }
  | { type: "start_game" }
  | { type: "rematch" }
  | { type: "game_action"; action: UnoAction }
  | { type: "leave_room" }
  | { type: "ping" };

export type ServerMessage =
  | { type: "connected"; connection_id: string }
  | {
      type: "room_created";
      room: RoomSummary;
      your_player_id: number;
      reconnect_token?: string;
    }
  | {
      type: "room_joined";
      room: RoomSummary;
      your_player_id: number;
      reconnect_token?: string;
    }
  | { type: "room_updated"; room: RoomSummary }
  | { type: "public_rooms"; rooms: RoomSummary[] }
  | { type: "game_started"; game_id: string; your_player_id: number }
  | { type: "game_state"; view: UnoPlayerView; valid_actions: UnoAction[] }
  | { type: "game_events"; events: UnoEvent[] }
  | { type: "game_finished"; winner: number; winner_name: string; reason: string }
  | { type: "error"; code: string; message: string }
  | { type: "pong" };

export interface PlayerStat {
  player_name: string;
  wins: number;
  games_played: number;
}

export interface MatchRecord {
  id: number;
  room_code: string;
  game_id: string;
  winner_name: string;
  reason: string;
  player_count: number;
  created_at: string;
}

export interface OfflineMatchUpdate {
  view: UnoPlayerView;
  valid_actions: UnoAction[];
  events: UnoEvent[];
  next_bot_delay_ms: number | null;
  winner_name: string | null;
  finish_reason: string | null;
}

export function cardDrawValue(card: Card): number {
  switch (card.kind.kind) {
    case "draw_two":
      return 2;
    case "draw_four":
    case "wild_reverse_draw_four":
      return 4;
    case "wild_draw_six":
      return 6;
    case "wild_draw_ten":
      return 10;
    default:
      return 0;
  }
}

export function cardRequiresChosenColor(card: Card): boolean {
  return (
    card.kind.kind === "wild_reverse_draw_four" ||
    card.kind.kind === "wild_draw_six" ||
    card.kind.kind === "wild_draw_ten"
  );
}

export function cardCanPlayOn(
  card: Card,
  top: Card,
  activeColor: Color,
  pendingDraw: number,
  minStackValue: number
): boolean {
  if (pendingDraw > 0) {
    const val = cardDrawValue(card);
    return val > 0 && val >= minStackValue;
  }
  if (card.color === null) {
    return true;
  }
  if (card.color === activeColor) {
    return true;
  }
  if (card.kind.kind === "number" && top.kind.kind === "number") {
    return card.kind.value === top.kind.value;
  }
  return card.kind.kind === top.kind.kind;
}

export function isPlayableCardIndex(validActions: UnoAction[], cardIndex: number): boolean {
  return validActions.some(
    (act) => act.type === "play_card" && act.card_index === cardIndex
  );
}

export function cardDisplayName(card: Card): string {
  const kindLabel = (() => {
    switch (card.kind.kind) {
      case "number":
        return String(card.kind.value);
      case "skip":
        return "Salta";
      case "reverse":
        return "Reversa";
      case "draw_two":
        return "+2";
      case "discard_all":
        return "Descarta Todo";
      case "skip_everyone":
        return "Salta a Todos";
      case "draw_four":
        return "+4";
      case "wild_reverse_draw_four":
        return "Comodín Reversa +4";
      case "wild_color_roulette":
        return "Ruleta de Color";
      case "wild_draw_six":
        return "Comodín +6";
      case "wild_draw_ten":
        return "Comodín +10";
    }
  })();

  return card.color ? `${COLOR_LABELS_ES[card.color]} ${kindLabel}` : kindLabel;
}

export function formatEventEs(
  ev: UnoEvent,
  players: ReadonlyArray<PublicPlayerInfo | RoomPlayerInfo>
): string {
  const nameOf = (id: number) =>
    players.find((p) => p.id === id)?.name ?? `J${id + 1}`;

  switch (ev.event) {
    case "game_started":
      return `Partida iniciada · Carta inicial: ${cardDisplayName(ev.initial_card)}`;
    case "card_played":
      return `${nameOf(ev.player)} jugó ${cardDisplayName(ev.card)} (${COLOR_LABELS_ES[ev.new_active_color]})`;
    case "cards_discarded_all":
      return `${nameOf(ev.player)} descartó ${ev.extra_discarded} carta(s) extra de color ${COLOR_LABELS_ES[ev.color]}`;
    case "cards_drawn":
      return `${nameOf(ev.player)} robó ${ev.count} carta(s)`;
    case "penalty_accepted":
      return `${nameOf(ev.player)} aceptó la penalización (+${ev.drawn} cartas)`;
    case "player_skipped":
      return `${nameOf(ev.player)} pierde su turno`;
    case "everyone_skipped":
      return `Salta a Todos: ${nameOf(ev.player)} vuelve a jugar`;
    case "direction_reversed":
      return `Sentido cambiado a ${ev.direction === "clockwise" ? "Horario" : "Antihorario"}`;
    case "hands_rotated":
      return "Regla del 0: todas las manos rotaron";
    case "hands_swapped":
      return `Regla del 7: ${nameOf(ev.player_a)} intercambió mano con ${nameOf(ev.player_b)}`;
    case "roulette_triggered":
      return `${nameOf(ev.by)} lanzó Ruleta de Color contra ${nameOf(ev.victim)}`;
    case "roulette_resolved":
      return `${nameOf(ev.victim)} eligió ${COLOR_LABELS_ES[ev.chosen_color]} y robó ${ev.drawn_count} carta(s)`;
    case "player_eliminated":
      return `MERCY RULE: ${nameOf(ev.player)} llegó a ${ev.hand_size} cartas y quedó eliminado`;
    case "deck_reshuffled":
      return `Se rebarajaron ${ev.cards_returned} cartas del descarte`;
    case "uno_called":
      return `${nameOf(ev.player)} cantó ¡UNO!`;
    case "uno_caught":
      return `${nameOf(ev.catcher)} atrapó a ${nameOf(ev.target)} sin cantar ¡UNO! (+${ev.drawn})`;
    case "game_won":
      return `${nameOf(ev.winner)} ganó la partida`;
  }
}
