"use client";
import { useEffect, useRef, useState } from "react";

const DIGITS = "0123456789";

/** Odometer-style number: each digit rolls into place the first time it scrolls into view.
    The final text is always in the DOM for screen readers and copy/paste. */
export function Roll({ value, className }: { value: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) {
      queueMicrotask(() => setShown(true));
      return;
    }
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (setShown(true), io.disconnect()), { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  // roll again whenever the value changes (e.g. "—" while loading, then the real number)
  const [rolled, setRolled] = useState<string | null>(null);
  useEffect(() => {
    if (!shown) return;
    let b = 0;
    const a = requestAnimationFrame(() => (b = requestAnimationFrame(() => setRolled(value))));
    return () => (cancelAnimationFrame(a), cancelAnimationFrame(b));
  }, [shown, value]);
  const on = rolled === value;
  const chars = [...value];
  return (
    <span ref={ref} className={className} aria-label={value} data-roll={on ? "done" : "wait"}>
      <span className="av-roll" aria-hidden key={value}>
        {chars.map((c, i) => {
          const d = DIGITS.indexOf(c);
          if (d < 0) return <span key={i}>{c === " " ? "\u00a0" : c}</span>;
          return (
            <span key={i} className="av-roll-col" style={{ transform: `translateY(${on ? -d * 1.15 : 0}em)`, transitionDelay: `${(chars.length - i) * 60}ms` }}>
              {[...DIGITS].map((x) => (
                <span key={x}>{x}</span>
              ))}
            </span>
          );
        })}
      </span>
    </span>
  );
}
