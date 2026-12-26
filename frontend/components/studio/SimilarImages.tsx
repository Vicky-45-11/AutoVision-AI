"use client";
import { fileUrl } from "@/lib/api";
import type { SimilarResult } from "@/types/api";

export function SimilarImages({ data, predictedClass }: { data: SimilarResult; predictedClass: string }) {
  const agrees = data.majority_class === predictedClass;
  return (
    <div className="space-y-3 p-4">
      <p className="text-sm text-steel-300">
        The {data.items.length} training images closest to yours in EfficientNetB0&apos;s feature space (cosine similarity over {data.indexed_images.toLocaleString()} images).{" "}
        <span className={agrees ? "text-ok" : "text-amber"}>
          {data.majority_votes} of {data.items.length} are labelled {data.majority_label}
          {agrees ? ", which agrees with the prediction." : ", which differs from the prediction: worth a second look."}
        </span>
      </p>
      <ul className="grid grid-cols-4 gap-2 sm:grid-cols-8 xl:grid-cols-4 2xl:grid-cols-8">
        {data.items.map((it) => (
          <li key={it.id} className="min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={fileUrl(it.thumbnail_url)!} alt={it.label} className={`aspect-square w-full border object-cover ${it.class_id === predictedClass ? "border-signal/60" : "border-amber/60"}`} loading="lazy" />
            <p className="mt-1 truncate text-[11px] text-steel-300" title={it.label}>
              {it.label}
            </p>
            <p className="font-mono text-[10px] text-steel-500">cos {it.similarity.toFixed(3)}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
