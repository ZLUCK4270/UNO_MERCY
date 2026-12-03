import { AnimatePresence, motion } from "framer-motion";

interface EventFeedProps {
  items: { id: number; text: string }[];
}

export function EventFeed({ items }: EventFeedProps) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-950/65 p-3">
      <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
        Últimas jugadas
      </p>
      <div className="flex max-h-24 flex-col gap-1 overflow-y-auto text-xs">
        <AnimatePresence initial={false}>
          {items.length === 0 ? (
            <p className="text-slate-500">Esperando primera jugada...</p>
          ) : (
            items.slice(0, 6).map((item) => (
              <motion.p
                key={item.id}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                className="text-slate-200"
              >
                • {item.text}
              </motion.p>
            ))
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
