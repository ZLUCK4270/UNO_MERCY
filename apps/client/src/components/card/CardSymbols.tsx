import type { CardKind, UnoEvent } from "../../types/game";

interface SymbolProps {
  kind: CardKind;
  isYellow?: boolean;
  className?: string;
}

export function MercySkullIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M12 2.5C7.3 2.5 4 5.9 4 10.1c0 2.5 1.1 4.4 2.5 5.6V19a1.5 1.5 0 0 0 1.5 1.5h8a1.5 1.5 0 0 0 1.5-1.5v-3.3c1.4-1.2 2.5-3.1 2.5-5.6 0-4.2-3.3-7.6-8-7.6Z"
        fill="currentColor"
        fillOpacity="0.18"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle cx="9.2" cy="10.5" r="1.4" fill="currentColor" />
      <circle cx="14.8" cy="10.5" r="1.4" fill="currentColor" />
      <path d="M10 17v3.5M14 17v3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function StackDangerIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M12 2 20 6.5V13c0 4.6-3.4 8-8 9.5C7.4 21 4 17.6 4 13V6.5L12 2Z"
        fill="currentColor"
        fillOpacity="0.18"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M12 7.5v5.5M12 16.5h.01" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function SwapHandsIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M4 8h13l-3-3M20 16H7l3 3"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function TrophyCrestIcon({ className = "h-12 w-12" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <path
        d="M14 8h20v12c0 5.8-4.5 10.5-10 10.5S14 25.8 14 20V8Z"
        fill="#F2B705"
        stroke="#F6F4EC"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path
        d="M14 12H8.5C8.5 18 11 21 14 21M34 12h5.5c0 6-2.5 9-5.5 9"
        stroke="#F2B705"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M24 30.5V37M16 40h16" stroke="#F6F4EC" strokeWidth="3" strokeLinecap="round" />
      <path d="M24 13l1.7 3.4 3.8.6-2.7 2.6.6 3.7L24 21.5l-3.4 1.8.6-3.7-2.7-2.6 3.8-.6L24 13Z" fill="#1C1606" />
    </svg>
  );
}

export function ColorWheelIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M12 3a9 9 0 0 1 9 9h-9V3Z" fill="#D92638" />
      <path d="M21 12a9 9 0 0 1-9 9v-9h9Z" fill="#1868B7" />
      <path d="M12 21a9 9 0 0 1-9-9h9v9Z" fill="#229A54" />
      <path d="M3 12a9 9 0 0 1 9-9v9H3Z" fill="#F2B705" />
      <circle cx="12" cy="12" r="9" stroke="#F6F4EC" strokeWidth="1.6" />
      <circle cx="12" cy="12" r="3" fill="#15161D" stroke="#F6F4EC" strokeWidth="1.2" />
    </svg>
  );
}

export function NoMercyBackEmblem({ className = "w-full h-full" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 44" fill="none" className={className} aria-hidden="true">
      <text
        x="32"
        y="25"
        textAnchor="middle"
        fill="#F6F4EC"
        fontFamily="Rubik, Arial Black, sans-serif"
        fontWeight="900"
        fontSize="18"
        letterSpacing="-0.5"
      >
        UNO
      </text>
      <path
        d="M15 30h34l-3 5H18l-3-5Z"
        fill="#15161D"
        stroke="#F2B705"
        strokeWidth="1.4"
      />
      <text
        x="32"
        y="34.2"
        textAnchor="middle"
        fill="#F2B705"
        fontFamily="Plus Jakarta Sans, sans-serif"
        fontWeight="800"
        fontSize="4.6"
        letterSpacing="1.2"
      >
        NO MERCY
      </text>
    </svg>
  );
}

export function CardSymbol({ kind, isYellow = false, className = "w-full h-full" }: SymbolProps) {
  const ink = isYellow ? "#1C1606" : "#F6F4EC";
  const accentStroke = isYellow ? "#1C1606" : "#F6F4EC";

  switch (kind.kind) {
    case "number": {
      const needsBar = kind.value === 6 || kind.value === 9;
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          {kind.value === 0 && (
            <path
              d="M14 21a19 19 0 0 1 31-5M50 43a19 19 0 0 1-31 5"
              stroke={accentStroke}
              strokeOpacity="0.45"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          )}
          {kind.value === 7 && (
            <path
              d="M12 49h16l-3-3M52 54H36l3 3"
              stroke={accentStroke}
              strokeOpacity="0.55"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          <text
            x="32"
            y={needsBar ? "43" : "45"}
            textAnchor="middle"
            fill={ink}
            fontFamily="Rubik, Arial Black, sans-serif"
            fontWeight="900"
            fontSize="38"
          >
            {kind.value}
          </text>
          {needsBar && (
            <rect x="21" y="49" width="22" height="4" rx="2" fill={ink} />
          )}
        </svg>
      );
    }

    case "skip":
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <circle cx="32" cy="32" r="18" stroke={ink} strokeWidth="6.5" />
          <path d="M19.5 44.5 44.5 19.5" stroke={ink} strokeWidth="6.5" strokeLinecap="round" />
        </svg>
      );

    case "skip_everyone":
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <circle cx="26" cy="35" r="13.5" stroke={ink} strokeWidth="5" strokeOpacity="0.65" />
          <path d="M16.5 44.5 35.5 25.5" stroke={ink} strokeWidth="5" strokeLinecap="round" strokeOpacity="0.65" />
          <circle cx="37" cy="27" r="14.5" fill="none" stroke={ink} strokeWidth="5.5" />
          <path d="M27 37 47 17" stroke={ink} strokeWidth="5.5" strokeLinecap="round" />
        </svg>
      );

    case "reverse":
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <path
            d="M19 25c4-7 14-10 23-6l4 2"
            stroke={ink}
            strokeWidth="5.5"
            strokeLinecap="round"
          />
          <path d="M40 13l9 8-11 4 2-12Z" fill={ink} />
          <path
            d="M45 39c-4 7-14 10-23 6l-4-2"
            stroke={ink}
            strokeWidth="5.5"
            strokeLinecap="round"
          />
          <path d="M24 51l-9-8 11-4-2 12Z" fill={ink} />
        </svg>
      );

    case "discard_all":
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <rect
            x="16"
            y="14"
            width="20"
            height="28"
            rx="4"
            transform="rotate(-12 16 14)"
            fill={ink}
            fillOpacity="0.45"
            stroke={ink}
            strokeWidth="2.2"
          />
          <rect
            x="24"
            y="12"
            width="20"
            height="28"
            rx="4"
            fill={ink}
            fillOpacity="0.72"
            stroke={ink}
            strokeWidth="2.2"
          />
          <rect
            x="31"
            y="15"
            width="20"
            height="28"
            rx="4"
            transform="rotate(10 31 15)"
            fill={ink}
            stroke="#15161D"
            strokeWidth="2"
          />
          <path
            d="M32 45v11m0 0-6-5.5M32 56l6-5.5"
            stroke={ink}
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case "draw_two":
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <rect
            x="16"
            y="18"
            width="21"
            height="29"
            rx="4"
            transform="rotate(-10 16 18)"
            fill={ink}
            fillOpacity="0.88"
            stroke="#15161D"
            strokeWidth="2.2"
          />
          <rect
            x="28"
            y="14"
            width="21"
            height="29"
            rx="4"
            transform="rotate(8 28 14)"
            fill={ink}
            stroke="#15161D"
            strokeWidth="2.2"
          />
          <text
            x="33"
            y="54"
            textAnchor="middle"
            fill={ink}
            fontFamily="Rubik, Arial Black, sans-serif"
            fontWeight="900"
            fontSize="16"
          >
            +2
          </text>
        </svg>
      );

    case "draw_four":
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <rect x="11" y="20" width="16" height="24" rx="3" transform="rotate(-14 11 20)" fill={ink} fillOpacity="0.55" stroke="#15161D" strokeWidth="1.8" />
          <rect x="19" y="15" width="16" height="24" rx="3" transform="rotate(-5 19 15)" fill={ink} fillOpacity="0.75" stroke="#15161D" strokeWidth="1.8" />
          <rect x="28" y="14" width="16" height="24" rx="3" transform="rotate(5 28 14)" fill={ink} fillOpacity="0.9" stroke="#15161D" strokeWidth="1.8" />
          <rect x="37" y="17" width="16" height="24" rx="3" transform="rotate(14 37 17)" fill={ink} stroke="#15161D" strokeWidth="1.8" />
          <text
            x="32"
            y="55"
            textAnchor="middle"
            fill={ink}
            fontFamily="Rubik, Arial Black, sans-serif"
            fontWeight="900"
            fontSize="16"
          >
            +4
          </text>
        </svg>
      );

    case "wild_reverse_draw_four":
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <rect x="14" y="18" width="14" height="21" rx="3" transform="rotate(-12 14 18)" fill="#D92638" stroke="#F6F4EC" strokeWidth="1.6" />
          <rect x="22" y="13" width="14" height="21" rx="3" transform="rotate(-3 22 13)" fill="#1868B7" stroke="#F6F4EC" strokeWidth="1.6" />
          <rect x="30" y="13" width="14" height="21" rx="3" transform="rotate(5 30 13)" fill="#229A54" stroke="#F6F4EC" strokeWidth="1.6" />
          <rect x="37" y="17" width="14" height="21" rx="3" transform="rotate(14 37 17)" fill="#F2B705" stroke="#F6F4EC" strokeWidth="1.6" />
          <path d="M13 47h14M13 47l4-3.5M13 47l4 3.5" stroke="#F6F4EC" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          <text
            x="41"
            y="54"
            textAnchor="middle"
            fill="#F6F4EC"
            fontFamily="Rubik, Arial Black, sans-serif"
            fontWeight="900"
            fontSize="16"
          >
            +4
          </text>
        </svg>
      );

    case "wild_color_roulette":
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <path d="M32 11a21 21 0 0 1 21 21H32V11Z" fill="#D92638" />
          <path d="M53 32a21 21 0 0 1-21 21V32h21Z" fill="#1868B7" />
          <path d="M32 53a21 21 0 0 1-21-21h21v21Z" fill="#229A54" />
          <path d="M11 32a21 21 0 0 1 21-21v21H11Z" fill="#F2B705" />
          <circle cx="32" cy="32" r="21" stroke="#F6F4EC" strokeWidth="3" />
          <circle cx="32" cy="32" r="8" fill="#15161D" stroke="#C7CDD8" strokeWidth="2.5" />
          <circle cx="32" cy="32" r="3" fill="#E62E45" />
          <path d="M32 4 36 12H28L32 4Z" fill="#F6F4EC" />
        </svg>
      );

    case "wild_draw_six":
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <rect x="11" y="18" width="13" height="20" rx="2.5" transform="rotate(-16 11 18)" fill="#D92638" stroke="#F6F4EC" strokeWidth="1.5" />
          <rect x="20" y="13" width="13" height="20" rx="2.5" transform="rotate(-5 20 13)" fill="#F2B705" stroke="#F6F4EC" strokeWidth="1.5" />
          <rect x="30" y="13" width="13" height="20" rx="2.5" transform="rotate(6 30 13)" fill="#229A54" stroke="#F6F4EC" strokeWidth="1.5" />
          <rect x="39" y="17" width="13" height="20" rx="2.5" transform="rotate(16 39 17)" fill="#1868B7" stroke="#F6F4EC" strokeWidth="1.5" />
          <text
            x="32"
            y="54"
            textAnchor="middle"
            fill="#C7CDD8"
            fontFamily="Rubik, Arial Black, sans-serif"
            fontWeight="900"
            fontSize="19"
          >
            +6
          </text>
        </svg>
      );

    case "wild_draw_ten":
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <path
            d="M32 5 38 15l11-4-3 11 11 4-9 7 6 10-11-1-3 11-8-8-8 8-3-11-11 1 6-10-9-7 11-4-3-11 11 4L32 5Z"
            fill="#E62E45"
            fillOpacity="0.28"
            stroke="#E62E45"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <rect x="15" y="15" width="11" height="17" rx="2" transform="rotate(-14 15 15)" fill="#D92638" stroke="#F6F4EC" strokeWidth="1.4" />
          <rect x="24" y="11" width="11" height="17" rx="2" fill="#F2B705" stroke="#F6F4EC" strokeWidth="1.4" />
          <rect x="33" y="12" width="11" height="17" rx="2" transform="rotate(10 33 12)" fill="#1868B7" stroke="#F6F4EC" strokeWidth="1.4" />
          <text
            x="32"
            y="53"
            textAnchor="middle"
            fill="#F6F4EC"
            fontFamily="Rubik, Arial Black, sans-serif"
            fontWeight="900"
            fontSize="20"
          >
            +10
          </text>
        </svg>
      );
  }
}

export function CornerIndex({ kind }: { kind: CardKind }) {
  switch (kind.kind) {
    case "number": {
      const needsBar = kind.value === 6 || kind.value === 9;
      return (
        <span className="inline-flex flex-col items-center leading-none">
          <span>{kind.value}</span>
          {needsBar && <span className="mt-0.5 h-[2px] w-2.5 rounded-full bg-current" />}
        </span>
      );
    }
    case "draw_two":
      return <span>+2</span>;
    case "draw_four":
      return <span>+4</span>;
    case "wild_draw_six":
      return <span>+6</span>;
    case "wild_draw_ten":
      return <span>+10</span>;
    case "wild_reverse_draw_four":
      return (
        <span className="inline-flex items-center gap-0.5">
          <svg viewBox="0 0 16 16" fill="none" className="h-3 w-3" aria-hidden="true">
            <path d="M3 5h9l-2-2M13 11H4l2 2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>+4</span>
        </span>
      );
    case "skip":
      return (
        <svg viewBox="0 0 16 16" fill="none" className="h-3.5 w-3.5" aria-hidden="true">
          <circle cx="8" cy="8" r="5.5" stroke="currentColor" strokeWidth="2.2" />
          <path d="M4.2 11.8 11.8 4.2" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case "skip_everyone":
      return (
        <svg viewBox="0 0 18 16" fill="none" className="h-3.5 w-4" aria-hidden="true">
          <circle cx="6.5" cy="9.5" r="4" stroke="currentColor" strokeWidth="1.8" strokeOpacity="0.7" />
          <circle cx="11" cy="6.5" r="4.2" stroke="currentColor" strokeWidth="2" />
          <path d="M8.2 9.3 13.8 3.7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case "reverse":
      return (
        <svg viewBox="0 0 16 16" fill="none" className="h-3.5 w-3.5" aria-hidden="true">
          <path d="M3 5.5h9l-2.5-2.5M13 10.5H4l2.5 2.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "discard_all":
      return (
        <svg viewBox="0 0 16 16" fill="none" className="h-3.5 w-3.5" aria-hidden="true">
          <rect x="3" y="2.5" width="6" height="8" rx="1" fill="currentColor" fillOpacity="0.55" />
          <rect x="6.5" y="4" width="6" height="8" rx="1" fill="currentColor" />
          <path d="M8 13v2.2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case "wild_color_roulette":
      return <ColorWheelIcon className="h-3.5 w-3.5" />;
  }
}

const MINI_EVENT_CARD_PALETTE = {
  red: { fill: "#D92638", stroke: "#EC4B5B" },
  yellow: { fill: "#F2B705", stroke: "#FFD042" },
  green: { fill: "#229A54", stroke: "#37B86C" },
  blue: { fill: "#1868B7", stroke: "#3787D6" },
  wild: { fill: "#15161D", stroke: "#C7CDD8" },
} as const;

export function EventIcon({ event }: { event: UnoEvent }) {
  switch (event.event) {
    case "card_played": {
      const key = event.card.color ?? "wild";
      const palette = MINI_EVENT_CARD_PALETTE[key];
      return (
        <svg viewBox="0 0 16 16" fill="none" className="h-4 w-4 shrink-0" aria-hidden="true">
          <rect
            x="3.2"
            y="1.6"
            width="9.6"
            height="12.8"
            rx="2.1"
            fill={palette.fill}
            stroke={palette.stroke}
            strokeWidth="1.5"
          />
          <ellipse
            cx="8"
            cy="8"
            rx="2.5"
            ry="3.8"
            transform="rotate(-18 8 8)"
            fill="#F6F4EC"
            fillOpacity="0.28"
          />
        </svg>
      );
    }
    case "cards_drawn":
      return (
        <svg viewBox="0 0 16 16" fill="none" className="h-4 w-4 shrink-0 text-arcade-inkMuted" aria-hidden="true">
          <rect x="2.2" y="2.2" width="7.2" height="10.2" rx="1.6" fill="#18202B" stroke="currentColor" strokeWidth="1.35" />
          <path d="M12.5 5v6m0 0-2-2m2 2 2-2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "uno_called":
      return (
        <svg viewBox="0 0 16 16" fill="none" className="h-4 w-4 shrink-0 text-uno-yellow" aria-hidden="true">
          <path d="M8 1.8 9.9 5.6l4.1.6-3 2.9.7 4.1L8 11.3l-3.7 1.9.7-4.1-3-2.9 4.1-.6L8 1.8Z" fill="currentColor" stroke="#15161D" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      );
    case "uno_caught":
      return (
        <svg viewBox="0 0 16 16" fill="none" className="h-4 w-4 shrink-0 text-uno-red" aria-hidden="true">
          <path d="M8 2.2 14 13H2L8 2.2Z" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M8 6.2v3.3M8 11.3v.4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case "player_eliminated":
      return <MercySkullIcon className="h-4 w-4 shrink-0 text-uno-red" />;
    case "penalty_accepted":
      return <StackDangerIcon className="h-4 w-4 shrink-0 text-uno-red" />;
    case "hands_swapped":
      return <SwapHandsIcon className="h-4 w-4 shrink-0 text-uno-yellow" />;
    case "roulette_triggered":
    case "roulette_resolved":
      return <ColorWheelIcon className="h-4 w-4 shrink-0" />;
    case "game_won":
      return (
        <svg viewBox="0 0 16 16" fill="none" className="h-4 w-4 shrink-0 text-uno-yellow" aria-hidden="true">
          <path d="M4.5 2.5h7v4a3.5 3.5 0 0 1-7 0v-4ZM8 10v3.5M5.5 13.5h5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case "direction_reversed":
    case "hands_rotated":
      return (
        <svg viewBox="0 0 16 16" fill="none" className="h-4 w-4 shrink-0 text-uno-blue" aria-hidden="true">
          <path d="M12.5 5.5A5 5 0 0 0 4 4.5M3.5 10.5A5 5 0 0 0 12 11.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M12.8 2.8v3h-3M3.2 13.2v-3h3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "everyone_skipped":
    case "player_skipped":
      return (
        <svg viewBox="0 0 16 16" fill="none" className="h-4 w-4 shrink-0 text-uno-yellow" aria-hidden="true">
          <circle cx="8" cy="8" r="5.5" stroke="currentColor" strokeWidth="1.8" />
          <path d="M4.5 11.5 11.5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case "cards_discarded_all":
      return (
        <svg viewBox="0 0 16 16" fill="none" className="h-4 w-4 shrink-0 text-uno-green" aria-hidden="true">
          <rect x="3" y="3" width="6" height="8" rx="1" fill="currentColor" fillOpacity="0.5" />
          <rect x="6.5" y="4.5" width="6" height="8" rx="1" fill="currentColor" />
        </svg>
      );
    default:
      return (
        <span
          className="inline-block h-2 w-2 shrink-0 rounded-full bg-arcade-inkMuted"
          aria-hidden="true"
        />
      );
  }
}
