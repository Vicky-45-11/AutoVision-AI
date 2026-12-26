"use client";
import Link from "next/link";
import type { Component } from "@/types/api";

export function ComponentInfo({ c, all }: { c: Component | undefined; all: Component[] }) {
  if (!c) return <p className="p-4 text-sm text-steel-500">No knowledge-base entry for this class.</p>;
  const byId = Object.fromEntries(all.map((x) => [x.id, x]));
  return (
    <div className="space-y-4 p-4 text-sm">
      <div>
        <p className="label">{c.system_label}</p>
        <h3 className="mt-1 text-lg font-medium">{c.name}</h3>
        <p className="mt-2 leading-relaxed text-steel-300">{c.description}</p>
      </div>
      <Field k="Primary function" v={c.function} />
      <Field k="Typical location" v={c.location} />
      <Field k="General maintenance" v={c.maintenance} />
      <div>
        <p className="label mb-1.5">Common failure symptoms</p>
        <ul className="list-inside list-disc space-y-1 text-steel-300 marker:text-steel-600">
          {c.symptoms.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      </div>
      <div>
        <p className="label mb-1.5">Related components</p>
        <div className="flex flex-wrap gap-1.5">
          {c.related.map((r) => (
            <Link key={r} href={`/explorer?c=${r}`} className="border border-ink-700 px-2 py-0.5 text-xs text-steel-300 hover:border-signal hover:text-white">
              {byId[r]?.name ?? r}
            </Link>
          ))}
        </div>
      </div>
      <p className="border-t border-ink-700 pt-3 text-xs text-steel-500">
        General reference information. Symptoms listed here are typical of the component type and are not detected from your photo. Follow the vehicle maker&apos;s service manual.
      </p>
    </div>
  );
}

function Field({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <p className="label mb-1">{k}</p>
      <p className="leading-relaxed text-steel-300">{v}</p>
    </div>
  );
}
