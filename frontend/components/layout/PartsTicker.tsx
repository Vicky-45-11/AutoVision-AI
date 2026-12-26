"use client";
import Link from "next/link";
import { api } from "@/lib/api";
import { useApi } from "@/hooks/useApi";

export const SYSTEM_COLOURS: Record<string, string> = {
  engine: "#ff8a3d",
  electrical: "#ffd23d",
  transmission: "#ff9fd0",
  braking: "#ff5d5d",
  suspension: "#b48cff",
  cooling: "#4fd8e8",
  fuel_exhaust: "#6fdc8c",
  exterior: "#aab2bb",
  interior: "#e8ebee",
};

/* A parts-conveyor strip under the header: every class the trained model actually knows,
   straight from /api/components. Hover pauses it; each part opens in the explorer. */
export function PartsTicker() {
  const comps = useApi(() => api.components());
  const list = comps.data?.components;
  if (!list?.length) return <div className="h-7 border-b border-ink-800 bg-ink-950/80" aria-hidden />;
  const row = (dup: boolean) =>
    list.map((c) => (
      <Link
        key={`${c.id}${dup ? "-d" : ""}`}
        href={`/explorer?c=${c.id}`}
        tabIndex={dup ? -1 : undefined}
        aria-hidden={dup || undefined}
        className="flex shrink-0 items-center gap-2 px-4 text-steel-400 transition-colors hover:text-paper"
      >
        <span className="h-1.5 w-1.5 rotate-45" style={{ background: SYSTEM_COLOURS[c.system] ?? "#5d6670" }} />
        {c.name}
      </Link>
    ));
  return (
    <div className="av-ticker relative h-7 overflow-hidden border-b border-ink-800 bg-ink-950/80 font-mono text-[10.5px] uppercase tracking-[0.12em]" aria-label={`${list.length} parts the model recognises`}>
      <span className="absolute inset-y-0 left-0 z-10 flex items-center gap-2 border-r border-ink-700 bg-ink-950 pl-4 pr-4 text-gold-soft shadow-[16px_0_16px_-4px_var(--color-ink-950)]">
        <span className="av-led h-1.5 w-1.5 rounded-full bg-gold" /> {comps.data!.supported_count} parts on the line
      </span>
      <div className="av-track flex h-full w-max items-center">
        {row(false)}
        {row(true)}
      </div>
      <span className="pointer-events-none absolute inset-y-0 right-0 w-16 bg-gradient-to-l from-ink-950 to-transparent" />
    </div>
  );
}
