from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field


class TopPrediction(BaseModel):
    class_id: str
    label: str
    index: int
    probability: float


class Timings(BaseModel):
    validate_ms: float
    preprocess_ms: float
    inference_ms: float
    gradcam_ms: float | None = None
    total_ms: float


class GradCamPayload(BaseModel):
    class_id: str
    label: str
    layer: str
    heatmap_png: str = Field(description="data URL, colour-mapped heatmap at the original image size")
    overlay_png: str = Field(description="data URL, heatmap blended over the image (alpha 0.45)")
    summary: dict


class PredictionResponse(BaseModel):
    analysis_id: str | None
    saved: bool
    filename: str | None
    predicted_class: str
    predicted_label: str
    confidence: float
    low_confidence: bool
    warning: str | None
    top_predictions: list[TopPrediction]
    distribution: list[TopPrediction] = Field(description="probabilities for every class, sorted descending")
    model_id: str
    model_name: str
    model_version: str
    image_width: int
    image_height: int
    timings: Timings
    created_at: datetime
    gradcam: GradCamPayload | None = None
    gradcam_url: str | None = None
    thumbnail_url: str | None = None
    reliability: dict | None = Field(None, description="calibrated reliability band: high, review or unreliable")
    raw_softmax: float | None = Field(None, description="uncalibrated softmax score of the top class")
    routing: dict | None = Field(None, description="Smart Model Router decision trail")
    unknown: dict | None = Field(None, description="unknown-component gate: accepted, score, threshold, or why it was unavailable")


class BatchItem(BaseModel):
    filename: str | None
    ok: bool
    error: str | None = None
    result: PredictionResponse | None = None


class BatchResponse(BaseModel):
    batch_id: str
    model_id: str
    total: int
    succeeded: int
    failed: int
    items: list[BatchItem]


class CompareResponse(BaseModel):
    filename: str | None
    image_width: int
    image_height: int
    results: list[PredictionResponse]
    unavailable_models: list[str]


class ModelSummary(BaseModel):
    id: str
    display_name: str
    available: bool
    loaded: bool
    is_default: bool
    version: str | None = None
    image_size: int | None = None
    num_classes: int | None = None
    params_total: int | None = None
    gradcam_layer: str | None = None
    metrics: dict | None = None


class HistoryItem(BaseModel):
    id: str
    created_at: datetime
    source: str
    filename: str | None
    model_id: str
    model_version: str
    predicted_class: str
    predicted_label: str
    confidence: float
    low_confidence: bool
    inference_ms: float
    image_width: int
    image_height: int
    thumbnail_url: str | None
    gradcam_url: str | None


class HistoryDetail(HistoryItem):
    top_predictions: list[TopPrediction]
    preprocess_ms: float
    gradcam_ms: float | None
    gradcam_summary: dict | None


class HistoryPage(BaseModel):
    total: int
    items: list[HistoryItem]
