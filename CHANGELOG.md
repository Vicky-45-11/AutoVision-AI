# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [2.0.0-alpha.1] - 2026-12-29
### Added
- Calibrated confidence: per-model temperature scaling fitted on the validation split (`ml/evaluation/calibrate.py`), with reliability bands (high, review, unreliable) chosen on validation.
- Smart Model Router: Auto/Balanced, Fast, Max accuracy, Research and Manual modes (`mode` field on the predict and batch endpoints, `GET /api/router`), shown in the Studio with a routing trail.
- Browser-kept analysis history (IndexedDB): the History page now works on the hosted site, under "This browser".
- AUDIT.md, IMPLEMENTATION_PLAN.md and PROGRESS.md.

### Changed
- The Studio's confidence is now the calibrated value; the raw softmax score is still returned as `raw_softmax`.

## [1.2.0] - 2026-12-25
### Added (in-browser edition)
- Live camera mode: continuous on-device classification with live class activation map, smoothing and throughput stats.
- Batch mode: classify up to 100 photos, filter uncertain results, export CSV.
- On-device benchmark on 100 labelled test photos, checked against the same ONNX graphs run in Python.
- Second opinion: runs all three browser models and reports agreement, with agreement statistics measured on the test split.
- Occlusion sensitivity map as an independent cross-check of Grad-CAM (logit drop, correlation reported).
- Per-class F1 explorer and browser-consensus statistics on the Models page.

## [1.1.0] – 2026-12-25

### Added
- Robustness Lab (`/robustness`, `POST /api/robustness`) with ten deterministic corruptions, and a test-split benchmark for every model (`ml/evaluation/robustness.py`).
- Visual similarity search under each prediction (`POST /api/similar`), backed by an EfficientNetB0 embedding index of the training split (`ml/explainability/similarity_index.py`).
- Human vs AI challenge (`/challenge`) on held-out test photos with confusion-matrix distractors.
- Probability-averaging ensemble, members chosen on the validation split (`ml/evaluation/ensemble.py`), available as `model_id=ensemble`.
- Webcam capture, clipboard paste and a Ctrl/⌘+K command palette in the web app.
- ONNX export with full test-split verification (`ml/training/export_onnx.py`) and a static in-browser edition (`web-demo/`).

## [1.0.0] – 2026-12-25

### Added
- Dataset pipeline: validation, SHA-256 and perceptual-hash de-duplication, group-aware stratified 80/10/10 split.
- Training for a custom CNN baseline and transfer-learning MobileNetV3-Large, EfficientNetB0 and ResNet50 (two-phase: frozen-feature head, then fine-tuning), with early stopping, checkpointing, LR decay, class weights and fixed seeds.
- Evaluation: accuracy, top-5, macro precision/recall/F1, per-class report, confusion matrix, CPU latency, selective-prediction statistics.
- Grad-CAM explainability on pre-softmax class scores for every architecture.
- FastAPI inference service: predict (plain and streamed stages), Grad-CAM for any class, multi-model comparison, bounded-concurrency batch, history, analytics.
- Next.js web app: landing page, Vision Studio, model laboratory, automotive explorer, batch analysis, history, analytics dashboard.
- Docker images, docker-compose stack with PostgreSQL, GitHub Actions CI, Colab training notebook.
