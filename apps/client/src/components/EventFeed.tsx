import { AnimatePresence, motion } from "framer-motion";
import type { UnoEvent } from "../types/game";
import { EventIcon } from "./card/CardSymbols";

export interface FeedItem {
  id: number;
  text: string;
  event?: UnoEvent;
}

interface EventFeedProps {
  items: FeedItem[];
}

export function EventFeed({ items }: EventFeedProps) {
  const visibleItems = items.slice(0, 16);

  return (
    <div className="arcade-panel flex h-52 min-h-0 min-w-0 flex-col rounded-3xl p-4 sm:h-60 lg:h-full">
      <div className="mb-3 flex shrink-0 items-center justify-between gap-2 border-b border-arcade-bevel/70 pb-2.5">
        <p className="text-xs font-extrabold uppercase tracking-wider text-arcade-inkMuted">
          Últimas jugadas
        </p>
        {items.length > 0 && (
          <span className="num-tabular rounded-lg border border-arcade-bevel bg-arcade-panelInset px-2 py-0.5 text-[11px] font-bold text-arcade-inkMuted">
            {items.length}
          </span>
        )}
      </div>

      <div className="arcade-scroll flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-1.5">
        <AnimatePresence initial={false}>
          {visibleItems.length === 0 ? (
            <p className="rounded-xl border border-arcade-bevel/40 bg-arcade-panelInset/60 px-3 py-2.5 text-xs text-arcade-inkMuted">
              Esperando primera jugada...
            </p>
          ) : (
            visibleItems.map((item, idx) => (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ type: "spring", stiffness: 360, damping: 28 }}
                className={[
                  "flex items-start gap-2.5 rounded-xl border px-3 py-2",
                  idx === 0
                    ? "border-arcade-bevelStrong bg-arcade-panelRaised text-[13px] font-semibold text-arcade-ink"
                    : "border-arcade-bevel/40 bg-arcade-panelInset/70 text-[12.5px] font-medium text-arcade-inkMuted",
                ].join(" ")}
              >
                <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center">
                  {item.event ? (
                    <EventIcon event={item.event} />
                  ) : (
                    <span className="inline-block h-2 w-2 rounded-full bg-arcade-inkMuted" />
                  )}
                </span>
                <span className="leading-snug">{item.text}</span>
              </motion.div>
            ))
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
