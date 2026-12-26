"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, Search, X } from "lucide-react";
import { CommandPalette, useCommandPalette } from "./CommandPalette";
import { PartsTicker } from "./PartsTicker";
import { ScrollProgress } from "./ScrollProgress";
import { Preferences } from "./Preferences";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/studio", label: "Vision Studio" },
  { href: "/robustness", label: "Robustness" },
  { href: "/challenge", label: "Human vs AI" },
  { href: "/teach", label: "Teach" },
  { href: "/models", label: "Models" },
  { href: "/explorer", label: "Explorer" },
  { href: "/batch", label: "Batch" },
  { href: "/history", label: "History" },
  { href: "/dashboard", label: "Dashboard" },
];

export function ApiStatus() {
  const [state, setState] = useState<"checking" | "online" | "offline">("checking");
  const [models, setModels] = useState(0);
  useEffect(() => {
    let alive = true;
    const check = () =>
      api
        .health()
        .then((h) => alive && (setState("online"), setModels(h.models_available.length)))
        .catch(() => alive && setState("offline"));
    check();
    const t = setInterval(check, 30000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);
  return (
    <span className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.12em] text-steel-400" role="status">
      <span className={cn("h-1.5 w-1.5", state === "online" ? "bg-ok" : state === "offline" ? "bg-bad" : "bg-steel-500")} />
      {state === "online" ? `API · ${models} model${models === 1 ? "" : "s"}` : state === "offline" ? "API offline" : "API …"}
    </span>
  );
}

export function SiteHeader() {
  const path = usePathname();
  // Menu closes automatically on navigation because it is tied to the path it was opened on.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === path;
  const [palette, setPalette] = useCommandPalette();
  return (
    <header className="av-header sticky top-0 z-40 border-b border-white/[0.06] bg-ink-950/70 backdrop-blur-xl backdrop-saturate-150">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center gap-6 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5" aria-label="AutoVision AI home">
          <Logo />
          <span className="display text-[15px] font-semibold tracking-tight">
            AUTOVISION<span className="av-gold-text"> AI</span>
          </span>
        </Link>
        <nav className="hidden flex-1 items-center gap-0.5 xl:flex" aria-label="Main">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={cn(
                "px-2.5 py-1.5 text-[13px] text-steel-300 transition-colors hover:text-white",
                path.startsWith(n.href) && "text-white shadow-[inset_0_-1px_0_var(--color-gold)]",
              )}
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <button
          onClick={() => setPalette(true)}
          className="ml-auto flex h-8 items-center gap-2 border border-ink-600 px-2.5 text-[12px] text-steel-400 transition-colors hover:border-steel-400 hover:text-white xl:ml-0"
          aria-label="Search (Ctrl or Command + K)"
        >
          <Search className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Search</span>
          <kbd className="hidden font-mono text-[10px] text-steel-500 sm:inline">⌘K</kbd>
        </button>
        <Preferences />
        <div className="hidden 2xl:block">
          <ApiStatus />
        </div>
        <button className="p-2 text-steel-200 xl:hidden" onClick={() => setOpenOn(open ? null : path)} aria-expanded={open} aria-label="Toggle menu">
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>
      {open && (
        <nav className="border-t border-ink-700 bg-ink-950 px-4 py-3 xl:hidden" aria-label="Mobile">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className={cn("block py-2.5 text-sm text-steel-200", path.startsWith(n.href) && "text-signal")}>
              {n.label}
            </Link>
          ))}
          <div className="pt-2">
            <ApiStatus />
          </div>
        </nav>
      )}
      <CommandPalette open={palette} onOpenChange={setPalette} />
      <PartsTicker />
      <ScrollProgress />
    </header>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("h-6 w-6", className)} aria-hidden>
      <circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-steel-300" />
      <circle cx="16" cy="16" r="5" fill="none" stroke="var(--color-signal)" strokeWidth="1.5" />
      <path d="M16 1v6M16 25v6M1 16h6M25 16h6" stroke="currentColor" strokeWidth="1.5" className="text-steel-500" />
    </svg>
  );
}
