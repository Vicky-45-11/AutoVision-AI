import { describe, expect, it } from "vitest";
import { buildTwin } from "@/lib/twin";
import type { HistoryItem } from "@/types/api";

const item = (over: Partial<HistoryItem>): HistoryItem => ({
  id: "x", created_at: "2027-01-01T00:00:00Z", source: "studio", filename: null, model_id: "efficientnet_b0",
  model_version: "1", predicted_class: "brake_caliper", predicted_label: "Brake Caliper", confidence: 0.9,
  low_confidence: false, inference_ms: 10, image_width: 1, image_height: 1, thumbnail_url: null, gradcam_url: null, ...over,
});

describe("digital twin", () => {
  it("empty history gives no rows, so nothing is invented", () => {
    expect(buildTwin([])).toEqual([]);
  });

  it("summarises real saved analyses per component, newest first", () => {
    const rows = buildTwin([
      item({ id: "a", created_at: "2027-01-01T01:00:00Z", confidence: 0.7, low_confidence: true }),
      item({ id: "b", created_at: "2027-01-02T01:00:00Z", confidence: 0.95 }),
      item({ id: "c", predicted_class: "alternator", predicted_label: "Alternator", created_at: "2027-01-01T00:30:00Z" }),
    ]);
    expect(rows[0].predicted_class).toBe("brake_caliper");
    expect(rows[0].analyses).toBe(2);
    expect(rows[0].latestConfidence).toBe(0.95);
    expect(rows[0].lowConfidenceShare).toBe(0.5);
    expect(rows[1].predicted_class).toBe("alternator");
  });
});
