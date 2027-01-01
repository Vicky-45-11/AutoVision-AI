import { describe, expect, it } from "vitest";
import { explainNotes } from "@/lib/explain";
import type { Prediction } from "@/types/api";

const base = {
  top_predictions: [
    { class_id: "a", label: "Alternator", index: 0, probability: 0.52 },
    { class_id: "b", label: "Starter", index: 1, probability: 0.44 },
  ],
  reliability: { band: "review", calibrated: true, high_threshold: 0.8, message: "Close call." },
  gradcam: null,
} as unknown as Prediction;

describe("explainability notes", () => {
  it("states the real top-two margin and calls a small gap fragile", () => {
    const text = explainNotes(base).join(" ");
    expect(text).toMatch(/Alternator \(52\.0%\)/);
    expect(text).toMatch(/small, so the ranking is fragile/);
  });

  it("says plainly when no heatmap or calibration exists", () => {
    const text = explainNotes({ ...base, reliability: { band: "high", calibrated: false, high_threshold: null, message: null } } as Prediction).join(" ");
    expect(text).toMatch(/not calibrated/);
    expect(text).toMatch(/No heatmap was returned/);
  });
});
