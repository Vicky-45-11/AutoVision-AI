import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { StageList, initialStages } from "@/components/studio/StageList";
import { CompareTable } from "@/components/studio/CompareTable";
import { ConfusionMatrix } from "@/components/charts/ConfusionMatrix";
import type { CompareResponse, Prediction } from "@/types/api";

const pred = (model_id: string, cls: string, conf: number): Prediction => ({
  analysis_id: null, saved: false, filename: "a.jpg", predicted_class: cls, predicted_label: cls.toUpperCase(), confidence: conf,
  low_confidence: conf < 0.55, warning: null, top_predictions: [{ class_id: cls, label: cls, index: 0, probability: conf }],
  distribution: [], model_id, model_name: model_id, model_version: "1", image_width: 224, image_height: 224,
  timings: { validate_ms: 1, preprocess_ms: 1, inference_ms: 30, gradcam_ms: null, total_ms: 40 }, created_at: new Date().toISOString(),
  gradcam: null, gradcam_url: null, thumbnail_url: null,
});

describe("StageList", () => {
  it("shows stage states and timing details", () => {
    const s = initialStages();
    s.validate = { status: "done", detail: "224×224 · 2 ms" };
    s.explain = { status: "skipped" };
    render(<StageList stages={s} />);
    expect(screen.getByText("Validating image")).toBeInTheDocument();
    expect(screen.getByText("224×224 · 2 ms")).toBeInTheDocument();
    expect(screen.getByText(/Generating explainability map \(off\)/)).toBeInTheDocument();
  });
});

describe("CompareTable", () => {
  it("reports agreement", () => {
    const data: CompareResponse = { filename: "a", image_width: 1, image_height: 1, results: [pred("m1", "battery", 0.9), pred("m2", "battery", 0.8)], unavailable_models: [] };
    render(<CompareTable data={data} />);
    expect(screen.getByText("All 2 models agree.")).toBeInTheDocument();
  });
  it("reports disagreement and uncertainty", () => {
    const data: CompareResponse = { filename: "a", image_width: 1, image_height: 1, results: [pred("m1", "battery", 0.9), pred("m2", "starter", 0.4)], unavailable_models: ["resnet50"] };
    render(<CompareTable data={data} />);
    expect(screen.getByText(/Models disagree/)).toBeInTheDocument();
    expect(screen.getByText("Uncertain")).toBeInTheDocument();
    expect(screen.getByText(/resnet50/)).toBeInTheDocument();
  });
});

describe("ConfusionMatrix", () => {
  it("lists the most frequent off-diagonal confusions", () => {
    render(<ConfusionMatrix labels={["a", "b", "c"]} matrix={[[5, 2, 0], [0, 6, 1], [0, 0, 7]]} names={{ a: "Alpha", b: "Beta", c: "Gamma" }} />);
    const items = screen.getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Alpha → Beta2");
    expect(items[1]).toHaveTextContent("Beta → Gamma1");
  });
});
