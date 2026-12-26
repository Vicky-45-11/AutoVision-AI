import * as React from "react";
import { cn } from "@/lib/utils";
import { Roll } from "./roll";

export function Panel({ className, label, right, children, ...props }: React.HTMLAttributes<HTMLDivElement> & { label?: string; right?: React.ReactNode }) {
  return (
    <section className={cn("ticks min-w-0 border border-ink-700 bg-ink-900/70", className)} {...props}>
      {(label || right) && (
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-700 px-4 py-2.5">
          {label && <h2 className="label">{label}</h2>}
          {right}
        </header>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, hint, accent }: { label: string; value: React.ReactNode; hint?: React.ReactNode; accent?: boolean }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="label">{label}</span>
      <span className={cn("font-mono text-xl tabular-nums", accent ? "text-signal" : "text-steel-100")}>
        {typeof value === "string" || typeof value === "number" ? <Roll value={String(value)} /> : value}
      </span>
      {hint && <span className="text-xs text-steel-400">{hint}</span>}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 border border-dashed border-ink-600 px-6 py-14 text-center">
      <p className="text-sm text-steel-200">{title}</p>
      {children && <div className="max-w-md text-xs text-steel-400">{children}</div>}
    </div>
  );
}
