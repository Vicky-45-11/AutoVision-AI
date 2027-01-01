/* Digital twin: a per-component summary built only from this browser's saved analyses. Every number
   here is a count or a stored result. Nothing is estimated, and a component with no saved analysis
   is not shown as if it were measured. */
import type { HistoryItem } from "@/types/api";

export type TwinRow = {
  predicted_class: string;
  label: string;
  analyses: number;
  latestConfidence: number;
  latestAt: string;
  lowConfidenceShare: number; // share of this component's analyses flagged low confidence
};

export function buildTwin(items: HistoryItem[]): TwinRow[] {
  const byClass = new Map<string, HistoryItem[]>();
  for (const it of items) {
    const list = byClass.get(it.predicted_class) ?? [];
    list.push(it);
    byClass.set(it.predicted_class, list);
  }
  const rows: TwinRow[] = [];
  for (const [cls, list] of byClass) {
    const sorted = [...list].sort((a, b) => b.created_at.localeCompare(a.created_at));
    const latest = sorted[0];
    rows.push({
      predicted_class: cls,
      label: latest.predicted_label,
      analyses: list.length,
      latestConfidence: latest.confidence,
      latestAt: latest.created_at,
      lowConfidenceShare: list.filter((r) => r.low_confidence).length / list.length,
    });
  }
  return rows.sort((a, b) => b.analyses - a.analyses || a.label.localeCompare(b.label));
}
