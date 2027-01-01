"use client";
import { useEffect, useSyncExternalStore } from "react";
import { Moon, Sun, Volume2, VolumeX } from "lucide-react";
import { play, setSound, soundOn, subscribeSound } from "@/lib/sfx";
import { cn } from "@/lib/utils";

/* Header toggles for sound (off by default) and the Garage / Night drive theme. Also plays a
   click for every button press while sound is on. */

const THEME_KEY = "autovision.theme";
const LIGHT_KEY = "autovision.light";
type Theme = "garage" | "night";
const themeListeners = new Set<() => void>();

/* The base drive theme (garage or night) is stored separately from the light flag. The light
   theme wins while it is on, and turning it off returns to the base theme. */
let base: Theme = "garage";
let light = false;

function readBase(): Theme {
  return base;
}

function applyRoot() {
  const root = document.documentElement;
  root.classList.add("av-theme-swap");
  root.dataset.theme = light ? "light" : base;
  themeListeners.forEach((l) => l());
  window.setTimeout(() => root.classList.remove("av-theme-swap"), 700);
}

function setTheme(t: Theme) {
  base = t;
  try {
    localStorage.setItem(THEME_KEY, t);
  } catch {}
  applyRoot();
}

function setLight(on: boolean) {
  light = on;
  try {
    localStorage.setItem(LIGHT_KEY, on ? "1" : "0");
  } catch {}
  applyRoot();
}

/** Inline script for <head>: applies the saved theme and light flag before first paint. */
export const THEME_BOOT = `try{var t=localStorage.getItem("${THEME_KEY}"),l=localStorage.getItem("${LIGHT_KEY}")==="1";var r=document.documentElement;if(l)r.dataset.theme="light";else if(t==="night")r.dataset.theme="night"}catch(e){}`;

/** Reads the saved light flag into the page; called once on mount from Preferences. */
function restoreLight() {
  try {
    light = localStorage.getItem(LIGHT_KEY) === "1";
    base = localStorage.getItem(THEME_KEY) === "night" ? "night" : "garage";
  } catch {}
}

export function Preferences({ className }: { className?: string }) {
  const sound = useSyncExternalStore(subscribeSound, soundOn, () => false);
  const theme = useSyncExternalStore(
    (l) => (themeListeners.add(l), () => themeListeners.delete(l)),
    readBase,
    () => "garage" as Theme,
  );
  const isLight = useSyncExternalStore(
    (l) => (themeListeners.add(l), () => themeListeners.delete(l)),
    () => document.documentElement.dataset.theme === "light",
    () => false,
  );

  useEffect(() => {
    restoreLight();
    themeListeners.forEach((l) => l());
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
      <button
        onClick={() => setLight(!isLight)}
        className="flex h-8 items-center gap-1.5 border border-ink-600 px-2 font-mono text-[10px] uppercase tracking-[0.12em] text-steel-400 transition-colors hover:border-steel-400 hover:text-white"
        aria-pressed={isLight}
        aria-label={isLight ? "Turn light theme off" : "Turn light theme on"}
        title="Precision Intelligence light theme"
        data-testid="theme-light-toggle"
      >
        <span className="hidden sm:inline">{isLight ? "Light on" : "Light"}</span>
      </button>
    </div>
  );
}
