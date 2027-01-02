"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import * as D from "@radix-ui/react-dialog";
import { Boxes, CornerDownLeft, FileImage, Navigation, Search } from "lucide-react";
import { api } from "@/lib/api";
import { handOff } from "@/lib/handoff";
import { SAMPLES } from "@/lib/samples";
import { cn } from "@/lib/utils";
import type { ComponentsResponse } from "@/types/api";

type Item = { id: string; group: "Pages" | "Samples" | "Components"; label: string; hint?: string; run: () => void | Promise<void> };

const PAGES = [
  ["/", "Home"],
  ["/studio", "Vision Studio", "upload, camera, Grad-CAM"],
  ["/robustness", "Robustness Lab", "stress-test an image"],
  ["/challenge", "Human vs AI", "guessing game"],
  ["/teach", "Teach a new part", "few-shot, in your browser"],
  ["/models", "Model lab", "metrics, confusion matrix"],
  ["/explorer", "Component explorer"],
  ["/batch", "Batch analysis"],
  ["/consensus", "Multi-view consensus"],
  ["/digital-twin", "Digital twin"],
  ["/simulation", "Simulation lab"],
  ["/copilot", "Copilot (unavailable)"],
  ["/history", "History"],
  ["/dashboard", "Dashboard"],
] as const;

export function useCommandPalette() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return [open, setOpen] as const;
}

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const [comps, setComps] = useState<ComponentsResponse | null>(null);
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (open && !comps) api.components().then(setComps).catch(() => {});
  }, [open, comps]);

  const items = useMemo<Item[]>(() => {
    const go = (href: string) => () => {
      onOpenChange(false);
      router.push(href);
    };
    const all: Item[] = [
      ...PAGES.map(([href, label, hint]) => ({ id: `p:${href}`, group: "Pages" as const, label, hint, run: go(href) })),
      ...(comps?.components ?? []).map((c) => ({
        id: `c:${c.id}`,
        group: "Components" as const,
        label: c.name,
        hint: `${c.system_label}${c.supported ? "" : " · not in model"}`,
        run: go(`/explorer?c=${c.id}`),
      })),
      ...SAMPLES.map((s) => ({
        id: `s:${s.file}`,
        group: "Samples" as const,
        label: `Analyse sample: ${s.label}`,
        hint: "test-split photo",
        run: async () => {
          const b = await fetch(s.file).then((r) => r.blob());
          handOff(b, s.file.split("/").pop()!);
          onOpenChange(false);
          router.push("/studio");
        },
      })),
    ];
    const t = q.trim().toLowerCase();
    if (!t) return [...all.filter((i) => i.group === "Pages"), ...all.filter((i) => i.group === "Components").slice(0, 6), ...all.filter((i) => i.group === "Samples")];
    return all.filter((i) => `${i.label} ${i.hint ?? ""}`.toLowerCase().includes(t)).slice(0, 40);
  }, [q, comps, router, onOpenChange]);

  const idx = Math.min(active, Math.max(0, items.length - 1));

  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-idx="${idx}"]`)?.scrollIntoView({ block: "nearest" });
  }, [idx]);

  const icon = { Pages: Navigation, Samples: FileImage, Components: Boxes };

  return (
    <D.Root
      open={open}
      onOpenChange={(v) => {
        onOpenChange(v);
        if (!v) {
          setQ("");
          setActive(0);
        }
      }}
    >
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm" />
        <D.Content className="fixed left-1/2 top-[12vh] z-50 w-[min(620px,calc(100vw-24px))] -translate-x-1/2 border border-ink-600 bg-ink-900 shadow-2xl focus:outline-none">
          <D.Title className="sr-only">Command palette</D.Title>
          <D.Description className="sr-only">Search pages, sample images and components</D.Description>
          <div className="flex items-center gap-3 border-b border-ink-700 px-4">
            <Search className="h-4 w-4 text-steel-500" />
            <input
              autoFocus
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setActive(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setActive((a) => Math.min(items.length - 1, a + 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setActive((a) => Math.max(0, a - 1));
                } else if (e.key === "Enter" && items[idx]) {
                  e.preventDefault();
                  void items[idx].run();
                }
              }}
              placeholder="Search pages, samples, 50 components…"
              className="h-12 flex-1 bg-transparent text-base text-paper placeholder:text-steel-500 focus:outline-none"
              aria-label="Search"
              role="combobox"
              aria-expanded
              aria-controls="cmdk-list"
            />
            <kbd className="font-mono text-[10px] text-steel-500">ESC</kbd>
          </div>
          <ul ref={list} id="cmdk-list" role="listbox" className="max-h-[50vh] overflow-y-auto py-2">
            {items.length === 0 && <li className="px-4 py-6 text-center text-sm text-steel-500">No matches.</li>}
            {items.map((it, i) => {
              const Icon = icon[it.group];
              const header = i === 0 || items[i - 1].group !== it.group;
              return (
                <li key={it.id} role="presentation">
                  {header && <p className="label px-4 pb-1 pt-2">{it.group}</p>}
                  <button
                    role="option"
                    aria-selected={i === idx}
                    data-idx={i}
                    onMouseMove={() => setActive(i)}
                    onClick={() => it.run()}
                    className={cn("flex w-full items-center gap-3 px-4 py-2 text-left text-sm", i === idx ? "bg-signal/10 text-paper" : "text-steel-200")}
                  >
                    <Icon className="h-4 w-4 shrink-0 text-steel-500" />
                    <span className="flex-1 truncate">{it.label}</span>
                    {it.hint && <span className="truncate text-xs text-steel-500">{it.hint}</span>}
                    {i === idx && <CornerDownLeft className="h-3.5 w-3.5 text-steel-500" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
