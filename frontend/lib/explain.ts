/* Plain-language notes on one prediction, built only from fields the API already returned. Nothing
   here re-runs the model or invents a cause. Each note says what was measured and what it does not show. */
import type { Prediction } from "@/types/api";

export function explainNotes(p: Prediction): string[] {
  const notes: string[] = [];
  const [first, second] = p.top_predictions;
  if (first && second) {
    const margin = first.probability - second.probability;
    notes.push(
      `The top two classes are ${first.label} (${(first.probability * 100).toFixed(1)}%) and ${second.label} (${(second.probability * 100).toFixed(1)}%). A gap of ${(margin * 100).toFixed(1)} points is ${margin < 0.15 ? "small, so the ranking is fragile" : "reasonably clear"}.`,
    );
  }
  if (p.reliability?.calibrated) {
    notes.push(
      `The confidence is calibrated on the validation split, so it is an estimate of how often this band is right. It is not a guarantee for this photo.`,
    );
  } else {
    notes.push("This model's confidence is not calibrated, so read the percentage as a raw score.");
  }
  if (p.reliability?.band) {
    const band = { high: "high", review: "needs review", unreliable: "unreliable" }[p.reliability.band];
    notes.push(`Reliability band: ${band}.${p.reliability.message ? ` ${p.reliability.message}` : ""}`);
  }
  if (p.gradcam) {
    notes.push("The heatmap shows where the network's last convolution layer responded most. It shows where the model looked, not why it decided.");
  } else {
    notes.push("No heatmap was returned for this model, so no image-region explanation is shown.");
  }
  return notes;
}
