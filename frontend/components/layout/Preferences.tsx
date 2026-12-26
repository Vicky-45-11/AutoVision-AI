"use client";
import { useEffect, useSyncExternalStore } from "react";
import { Moon, Sun, Volume2, VolumeX } from "lucide-react";
import { play, setSound, soundOn, subscribeSound } from "@/lib/sfx";
import { cn } from "@/lib/utils";

/* Header toggles for sound (off by default) and the Garage / Night drive theme. Also plays a
   click for every button press while sound is on. */

const THEME_KEY = "autovision.theme";
type Theme = "garage" | "night";
const themeListeners = new Set<() => void>();

function readTheme(): Theme {
  return document.documentElement.dataset.theme === "night" ? "night" : "garage";
}

function setTheme(t: Theme) {
  const root = document.documentElement;
  root.classList.add("av-theme-swap");
  root.dataset.theme = t;
  try {
    localStorage.setItem(THEME_KEY, t);
  } catch {}
  themeListeners.forEach((l) => l());
  window.setTimeout(() => root.classList.remove("av-theme-swap"), 700);
}

/** Inline script for <head>: applies the saved theme before first paint. */
export const THEME_BOOT = `try{var t=localStorage.getItem("${THEME_KEY}");if(t==="night")document.documentElement.dataset.theme="night"}catch(e){}`;

export function Preferences({ className }: { className?: string }) {
  const sound = useSyncExternalStore(subscribeSound, soundOn, () => false);
  const theme = useSyncExternalStore(
    (l) => (themeListeners.add(l), () => themeListeners.delete(l)),
    readTheme,
    () => "garage" as Theme,
  );

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest?.("button, a[href], [role=tab], [role=radio]");
      if (el && !(el as HTMLButtonElement).disabled) play("click");
    };
    window.addEventListener("pointerdown", onDown, { capture: true });
    return () => window.removeEventListener("pointerdown", onDown, { capture: true });
  }, []);

  return (
    <div className={cn("flex items-center gap-1", className)}>
      <button
        onClick={() => setSound(!sound)}
        className={cn("flex h-8 w-8 items-center justify-center border border-ink-600 text-steel-400 transition-colors hover:border-steel-400 hover:text-white", sound && "border-gold/60 text-gold")}
        aria-pressed={sound}
        aria-label={sound ? "Turn sound off" : "Turn sound on"}
        title={sound ? "Sound on" : "Sound off"}
        data-testid="sound-toggle"
      >
        {sound ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
      </button>
      <button
        onClick={() => setTheme(theme === "night" ? "garage" : "night")}
        className="flex h-8 items-center gap-1.5 border border-ink-600 px-2 font-mono text-[10px] uppercase tracking-[0.12em] text-steel-400 transition-colors hover:border-steel-400 hover:text-white"
        aria-label={theme === "night" ? "Switch to Garage theme" : "Switch to Night drive theme"}
        data-testid="theme-toggle"
      >
        {theme === "night" ? <Moon className="h-3.5 w-3.5 text-signal" /> : <Sun className="h-3.5 w-3.5 text-gold" />}
        <span className="hidden sm:inline">{theme === "night" ? "Night drive" : "Garage"}</span>
      </button>
    </div>
  );
}
