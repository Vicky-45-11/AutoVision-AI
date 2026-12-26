import type { ReactNode } from "react";

/** Shared premium page heading: gold kicker, platinum lead word(s), serif-italic gold accent. */
export function PageTitle({ kicker, lead, accent, children }: { kicker: string; lead: string; accent: string; children?: ReactNode }) {
  return (
    <div className="av-page-title">
      <p className="label flex items-center gap-2 text-gold-soft/80">
        <span aria-hidden className="h-px w-6 bg-gold/60" />
        {kicker}
      </p>
      <h1 className="mt-2 text-4xl font-medium leading-[1.05] tracking-tight sm:text-5xl">
        <span className="display av-platinum">{lead}</span>{" "}
        <span className="av-gold-text font-serif italic">{accent}</span>
      </h1>
      {children}
    </div>
  );
}
