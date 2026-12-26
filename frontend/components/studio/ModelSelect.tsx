"use client";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { ModelSummary } from "@/types/api";
import { pct } from "@/lib/utils";

export function ModelSelect({ models, value, onChange, id }: { models: ModelSummary[]; value: string; onChange: (v: string) => void; id?: string }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} aria-label="Model">
        <SelectValue placeholder="Select a model" />
      </SelectTrigger>
      <SelectContent>
        {models.map((m) => (
          <SelectItem key={m.id} value={m.id} disabled={!m.available}>
            {m.display_name}
            {m.available ? (m.metrics ? ` · ${pct(m.metrics.test_accuracy)} test acc.` : "") : " · not trained"}
            {m.is_default ? " · default" : ""}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
