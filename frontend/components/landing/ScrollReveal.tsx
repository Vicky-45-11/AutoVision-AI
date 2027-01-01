"use client";
import { useEffect } from "react";
import { gsap } from "gsap";
import { useReducedMotion } from "@/hooks/useReducedMotion";

/* Scroll reveals for every [data-reveal] element below the root. Each element fades up once, the
   first time it enters the viewport. With reduced motion on, nothing moves and content shows at once. */
export function ScrollReveal({ root }: { root: string }) {
  const reduced = useReducedMotion();

  useEffect(() => {
    if (reduced) {
      document.querySelectorAll<HTMLElement>(`${root} [data-reveal]`).forEach((el) => gsap.set(el, { clearProps: "opacity,transform" }));
      return;
    }
    const scope = document.querySelector(root);
    if (!scope || !("IntersectionObserver" in window)) return;
    const els = Array.from(scope.querySelectorAll<HTMLElement>("[data-reveal]"));
    els.forEach((el) => gsap.set(el, { opacity: 0, y: 24 }));
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          gsap.to(entry.target, { opacity: 1, y: 0, duration: 0.8, ease: "power2.out", overwrite: true });
          io.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => {
      io.disconnect();
      // Reset the inline start state, so content is never left hidden when the effect stops.
      els.forEach((el) => {
        gsap.killTweensOf(el);
        gsap.set(el, { clearProps: "opacity,transform" });
      });
    };
  }, [reduced, root]);

  return null;
}
