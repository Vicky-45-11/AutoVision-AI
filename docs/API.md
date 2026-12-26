# API reference

Interactive Swagger UI: `http://localhost:8000/docs` · ReDoc: `/redoc` · OpenAPI JSON: `/openapi.json`.

All upload endpoints take `multipart/form-data`. Errors return `{"detail": "..."}` with a meaningful status:
`404` unknown model/record · `413` file or batch too large · `422` invalid image or parameter · `429` rate limited · `503` no trained models installed · `504` timeout.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health` | Liveness plus which models are installed and loaded |
| GET | `/api/models` | All four architectures plus the ensemble (`model_id=ensemble` works on every inference endpoint), with availability, version, parameters, Grad-CAM layer and test metrics |
| GET | `/api/components` | Curated knowledge base; `supported` marks classes present in a trained model |
| GET | `/api/metrics?model_id=` | Full evaluation artefacts: metrics, training history, per-class report, confusion matrix, Keras summary, dataset summary |
| POST | `/api/predict` | Classify one image. Fields: `file`, `model_id?`, `explain=true`, `save=true`, `save_images=false` |
| POST | `/api/predict/stream` | Same as above, streamed as NDJSON events when each real stage completes |
| POST | `/api/gradcam` | Grad-CAM for any class. Fields: `file`, `model_id?`, `class_id?` (default: predicted), `alpha=0.45` |
| POST | `/api/compare` | Run one image through several models. Fields: `file`, `model_ids?` (comma-separated), `explain=true` |
| POST | `/api/batch` | Up to `AUTOVISION_MAX_BATCH_FILES` images (`files` repeated), per-file success/failure |
| GET | `/api/history` | Saved analyses. Query: `q`, `model_id`, `component`, `low_confidence`, `sort=date_desc|date_asc|confidence_desc|confidence_asc`, `limit`, `offset` |
| GET | `/api/history/{id}` | One saved analysis with its top predictions and Grad-CAM summary |
| DELETE | `/api/history/{id}` | Delete a record and any stored images |
| GET | `/api/files/{name}` | Stored thumbnail / Grad-CAM image (only when the user opted in) |
| POST | `/api/robustness` | Ten corruptions of one image, each classified. Fields: `file`, `model_id?`, `severity=0.5` (0–1), `corruptions?` (comma-separated ids) |
| GET | `/api/robustness/benchmark` | Test-split accuracy of every model under each corruption |
| POST | `/api/similar` | Nearest training images in EfficientNetB0 feature space. Fields: `file`, `k=8` (1–24) |
| GET | `/api/similar/thumb/{i}` | 112 px thumbnail of training image `i` |
| POST | `/api/challenge/round` | New Human vs AI round: image URL and four options (answer kept server-side) |
| GET | `/api/challenge/image/{round_id}` | The round's held-out test photo (until answered) |
| POST | `/api/challenge/answer` | Fields: `round_id`, `choice`, `model_id?`. Returns the truth and the model's live answer; a round can be answered once |
| GET | `/api/analytics?days=30` | Database-derived totals, averages, top components, model usage, daily/weekly trends, category and confidence distributions |

## Prediction response

```jsonc
{
  "analysis_id": "6d0c…",            // null when save=false
  "saved": true,
  "predicted_class": "alternator",
  "predicted_label": "Alternator",
  "confidence": 0.9871,
  "low_confidence": false,
  "warning": null,                    // explanation when low_confidence is true
  "top_predictions": [{ "class_id": "alternator", "label": "Alternator", "index": 1, "probability": 0.9871 }, …],
  "distribution": [ … every class, sorted … ],
  "model_id": "efficientnet_b0", "model_name": "EfficientNetB0", "model_version": "2026.12.25",
  "image_width": 224, "image_height": 224,
  "timings": { "validate_ms": 2.1, "preprocess_ms": 0.4, "inference_ms": 41.3, "gradcam_ms": 96.0, "total_ms": 142.5 },
  "created_at": "2026-12-25T11:02:03Z",
  "gradcam": { "class_id": "alternator", "layer": "top_activation", "heatmap_png": "data:image/png;base64,…", "overlay_png": "data:…", "summary": { "text": "…", "hot_area_fraction": 0.21, "region": "centre", "bbox": [..] } },
  "gradcam_url": null, "thumbnail_url": null
}
```

## Streamed stages

`/api/predict/stream` emits one JSON object per line:

```
{"stage":"validating"}
{"stage":"validated","validate_ms":2.5,"width":224,"height":224}
{"stage":"preprocessing","image_size":224,"mode":"raw_0_255"}
{"stage":"inference"}
{"stage":"inference_done","inference_ms":38.2}
{"stage":"explain"}
{"stage":"explain_done","gradcam_ms":91.7}
{"stage":"done","result":{…prediction response…}}
```

or `{"stage":"error","status":422,"detail":"…"}`.

## Uncertainty

A prediction is flagged `low_confidence` when the top probability is below `AUTOVISION_MIN_CONFIDENCE` (default 0.55) or the gap to the runner-up is below `AUTOVISION_MIN_MARGIN` (default 0.15). The test-set effect of these thresholds is recorded per model under `selective_prediction` in `metrics.json`.
