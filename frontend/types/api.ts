export type TopPrediction = { class_id: string; label: string; index: number; probability: number };

export type Timings = {
  validate_ms: number;
  preprocess_ms: number;
  inference_ms: number;
  gradcam_ms: number | null;
  total_ms: number;
};

export type GradCamSummary = {
  hot_area_fraction: number;
  region: string | null;
  centroid?: [number, number];
  bbox: [number, number, number, number] | null;
  text: string;
};

export type GradCam = {
  class_id: string;
  label: string;
  layer: string;
  heatmap_png: string;
  overlay_png: string;
  summary: GradCamSummary;
};

export type Prediction = {
  analysis_id: string | null;
  saved: boolean;
  filename: string | null;
  predicted_class: string;
  predicted_label: string;
  confidence: number;
  low_confidence: boolean;
  warning: string | null;
  top_predictions: TopPrediction[];
  distribution: TopPrediction[];
  model_id: string;
  model_name: string;
  model_version: string;
  image_width: number;
  image_height: number;
  timings: Timings;
  created_at: string;
  gradcam: GradCam | null;
  gradcam_url: string | null;
  thumbnail_url: string | null;
};

export type ModelMetrics = {
  model_id: string;
  test_images: number;
  test_accuracy: number;
  top5_accuracy: number;
  macro_precision: number;
  macro_recall: number;
  macro_f1: number;
  params_total: number;
  model_size_mb: number;
  train_seconds: number | null;
  latency: { median_ms: number; p95_ms: number; runs: number; batch_size: number; device: string };
  selective_prediction: {
    min_confidence: number;
    min_margin: number;
    flagged_uncertain_fraction: number;
    accuracy_on_confident: number | null;
    accuracy_on_uncertain: number | null;
  };
  evaluated_at: string;
};

export type ModelSummary = {
  id: string;
  display_name: string;
  available: boolean;
  loaded: boolean;
  is_default: boolean;
  version?: string | null;
  image_size?: number | null;
  num_classes?: number | null;
  params_total?: number | null;
  gradcam_layer?: string | null;
  metrics?: ModelMetrics | null;
};

export type HistoryRow = { epoch: number; phase: string; loss: number; accuracy: number; val_loss: number; val_accuracy: number };

export type ModelDetail = {
  info: Record<string, string | number>;
  metrics: ModelMetrics | null;
  history: HistoryRow[] | null;
  classification_report: Record<string, { precision: number; recall: number; "f1-score": number; support: number } | number> | null;
  confusion_matrix: { labels: string[]; matrix: number[][] } | null;
  model_summary: string | null;
};

export type MetricsResponse = {
  models: Record<string, ModelDetail>;
  dataset: {
    source: string;
    license: string;
    files_valid: number;
    near_duplicate_pairs: number;
    images_after_dedup: number;
    num_classes: number;
    split_totals: Record<string, number>;
  } | null;
};

export type Component = {
  id: string;
  name: string;
  system: string;
  system_label: string;
  description: string;
  function: string;
  location: string;
  related: string[];
  maintenance: string;
  symptoms: string[];
  supported: boolean;
};

export type ComponentsResponse = {
  version: string;
  systems: Record<string, string>;
  supported_count: number;
  components: Component[];
};

export type HistoryItem = {
  id: string;
  created_at: string;
  source: string;
  filename: string | null;
  model_id: string;
  model_version: string;
  predicted_class: string;
  predicted_label: string;
  confidence: number;
  low_confidence: boolean;
  inference_ms: number;
  image_width: number;
  image_height: number;
  thumbnail_url: string | null;
  gradcam_url: string | null;
};

export type HistoryDetail = HistoryItem & {
  top_predictions: TopPrediction[];
  preprocess_ms: number;
  gradcam_ms: number | null;
  gradcam_summary: GradCamSummary | null;
};

export type BatchItem = { filename: string | null; ok: boolean; error: string | null; result: Prediction | null };
export type BatchResponse = { batch_id: string; model_id: string; total: number; succeeded: number; failed: number; items: BatchItem[] };
export type CompareResponse = { filename: string | null; image_width: number; image_height: number; results: Prediction[]; unavailable_models: string[] };

export type AnalyticsData = {
      total: number;
      average_confidence: number;
      average_inference_ms: number;
      low_confidence_count: number;
      top_components: { class_id: string; label: string; count: number }[];
      model_usage: { model_id: string; count: number; avg_inference_ms: number; avg_confidence: number }[];
      sources: { source: string; count: number }[];
      daily: { date: string; count: number }[];
      weekly: { week: string; count: number }[];
      category_distribution: { category: string; count: number }[];
      confidence_histogram: { bucket: string; count: number }[];
      window_days: number;
    };
export type Analytics = { total: 0 } | AnalyticsData;

export type StreamEvent =
  | { stage: "validating" | "inference" | "explain" }
  | { stage: "validated"; validate_ms: number; width: number; height: number }
  | { stage: "preprocessing"; image_size: number; mode: string }
  | { stage: "inference_done"; inference_ms: number }
  | { stage: "explain_done"; gradcam_ms: number }
  | { stage: "done"; result: Prediction }
  | { stage: "error"; status: number; detail: string };

export interface RobustnessVariant {
  id: string;
  label: string;
  description: string;
  predicted_class: string;
  predicted_label: string;
  confidence: number;
  clean_class_probability: number;
  changed: boolean;
  ms: number;
  image: string;
}
export interface RobustnessResult {
  model_id: string;
  model_name: string;
  severity: number;
  clean: { predicted_class: string; predicted_label: string; confidence: number; image: string };
  variants: RobustnessVariant[];
  stable_count: number;
  total: number;
}
export interface RobustnessBenchmark {
  severity: number | null;
  corruptions: { id: string; label: string; description: string }[];
  models: Record<string, Record<string, number>>;
  evaluated_at?: string;
}
export interface SimilarResult {
  model: string;
  layer: string;
  split: string;
  indexed_images: number;
  items: { id: number; class_id: string; label: string; similarity: number; thumbnail_url: string }[];
  majority_class: string;
  majority_label: string;
  majority_votes: number;
  ms: number;
}
export interface ChallengeRound {
  round_id: string;
  image_url: string;
  options: { class_id: string; label: string }[];
  pool_size: number;
}
export interface ChallengeAnswer {
  true_class: string;
  true_label: string;
  your_choice: string;
  you_correct: boolean;
  model_id: string;
  model_name: string;
  model_top1: string;
  model_top1_label: string;
  model_confidence: number;
  model_choice_among_options: string;
  model_correct: boolean;
  inference_ms: number;
}

export interface Lookalike { class_id: string; label: string; count: number; this_as_that: number; that_as_this: number }
export interface Passport {
  model_id: string; class_id: string; label: string; test_images: number; test_correct: number;
  precision: number | null; recall: number | null; f1: number | null; lookalikes: Lookalike[]; total_test_images: number;
}
export interface TeachPrototypes { model: string; layer: string; split: string; dim: number; classes: { class_id: string; label: string }[]; prototypes_b64: string }
export interface TeachEmbedding { dim: number; embedding_b64: string; ms: number }
export interface TeachCheck { indexed_images: number; false_matches: number; rate: number; by_class: { class_id: string; label: string; count: number }[] }
