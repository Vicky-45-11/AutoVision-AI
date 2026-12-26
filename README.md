<div align="center">

# AUTOVISION AI

**See Beyond the Surface.**

Automobile component recognition with convolutional neural networks and Grad-CAM explanations.
TensorFlow/Keras models · FastAPI inference service · Next.js engineering workspace.

**[Try it live](https://vicky-45-11.github.io/AutoVision-AI/)**: the in-browser edition on GitHub Pages. Three of the trained models run in your browser with ONNX Runtime Web, so photos never leave your device.

</div>

![Vision Studio](docs/images/screenshot-studio.jpg)

| Model lab | Grad-CAM | Explorer |
|---|---|---|
| ![Models](docs/images/screenshot-models.jpg) | ![Grad-CAM](docs/images/screenshot-gradcam.jpg) | ![Explorer](docs/images/screenshot-explorer.jpg) |
| **Batch** | **Dashboard** | **Landing** |
| ![Batch](docs/images/screenshot-batch.jpg) | ![Dashboard](docs/images/screenshot-dashboard.jpg) | ![Landing](docs/images/screenshot-landing.jpg) |
| **Robustness Lab** | **Human vs AI** | **Similar training images** |
| ![Robustness](docs/images/screenshot-robustness.jpg) | ![Challenge](docs/images/screenshot-challenge.jpg) | ![Similar](docs/images/screenshot-similar.jpg) |

## What it does

Upload a photo of a car part and AutoVision AI names it, shows how confident it is, flags uncertain cases instead of guessing silently, and draws a Grad-CAM heatmap of the image regions behind the prediction. Four trained models (a scratch-built CNN baseline and three transfer-learning backbones) can be compared side by side on the same image.

It recognises the **50 component classes** of its training dataset (alternator, brake caliper, spark plug, radiator, torque converter, …). It is a classifier: it does **not** detect wear or faults and must not be used to judge whether a vehicle is safe.

## Features

| Area | What is real |
| --- | --- |
| **Vision Studio** `/studio` | Drag-and-drop, file picker, live webcam capture, paste from clipboard, rotate, square crop, sample images. Server-side validation. Live stage progress streamed from the server as each step actually completes. Top-5, full probability distribution, model/version, measured inference time, image size, timestamp. |
| **Similar training images** | Under every prediction: the 8 nearest of 7,337 training photos in EfficientNetB0's pooled feature space (cosine similarity), and whether their majority label agrees with the prediction. |
| **Robustness Lab** `/robustness` | Ten deterministic corruptions (blur, sensor noise, low light, overexposure, low contrast, rotation, occlusion, JPEG, low resolution, mirror) at a chosen severity, each classified by the real model. Plus a benchmark of every model on the whole test split under each corruption (`ml/evaluation/robustness.py`, same code as the API). |
| **Human vs AI** `/challenge` | Guessing game on held-out test photos. Distractors are the classes EfficientNetB0 confuses most with the right answer; after you answer, the model takes the same four-way test live. Score kept in the browser. |
| **Ensemble** | Probability average of the members chosen on the validation split (MobileNetV3 + EfficientNetB0 + ResNet50), selectable everywhere a model is, with its own measured test metrics. |
| **Command palette** | Ctrl/⌘ + K: jump to any page, open any of the 50 components, or analyse a sample. |
| **In-browser edition** `web-demo/` | Static build in which EfficientNetB0, MobileNetV3 and the custom CNN run in the browser through ONNX Runtime Web. Studio with class activation maps, Robustness Lab, Human vs AI, model metrics and the parts catalogue, with no server. The ONNX exports were re-scored on the full test split (identical accuracy and top-1 to Keras). |
| **Explainability** | Grad-CAM from the last convolutional layer of each architecture, on pre-softmax class scores. Overlay with opacity control, before/after slider, side-by-side, raw heatmap, PNG download, explanation of the hot region, and Grad-CAM for any of the top-5 classes. |
| **Uncertainty** | Predictions with top-1 < 0.55 or a margin < 0.15 to the runner-up are flagged with a plain-language warning. Effect on the test set is reported per model. |
| **Model laboratory** `/models` | Measured accuracy, macro P/R/F1, top-5, parameters, size, CPU latency, training time; training/validation curves; interactive 50×50 confusion matrix; per-class report; Keras architecture summaries; run one image through every model. |
| **Explorer** `/explorer` | Original side-elevation technical diagram with a hotspot for every class, system filters, zoom/pan, reference notes and links back to recognition. (A licensed, part-separated 3D vehicle was not available, so a 2D diagram is used instead of a fake 3D one.) |
| **Batch** `/batch` | Up to 24 images, chunked requests with bounded server concurrency, per-file failures, search/filter, confidence histogram, CSV/JSON export. |
| **History** `/history` | Search, filter by model or component, sort, reopen, text/JSON report download, delete. Images are kept only if the user opts in. |
| **Dashboard** `/dashboard` | Totals, average confidence and latency, low-confidence count, daily/weekly trends, top components, model usage, category and confidence distributions — all computed from the database, with empty states. |

## Results

<!-- RESULTS:START -->
Held-out test split: 919 images, 50 classes, never used for training, early stopping or model selection. Generated from `ml/artifacts/*/metrics.json` by `python -m ml.evaluation.report`.

| Model | Test accuracy | Top-5 | Macro precision | Macro recall | Macro F1 | Params | Size | CPU latency p50 / p95 | Training time | Epochs |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Custom CNN (baseline) | 77.48% | 94.34% | 0.782 | 0.775 | **0.772** | 1.19 M | 4.85 MB | 7.4 / 9.4 ms | 44.0 min | 40 |
| MobileNetV3-Large | 93.69% | 99.35% | 0.941 | 0.936 | **0.936** | 3.04 M | 12.85 MB | 26.3 / 29.8 ms | 12.0 min | 31 |
| EfficientNetB0 | 95.76% | 99.56% | 0.961 | 0.958 | **0.957** | 4.11 M | 17.29 MB | 33.7 / 35.7 ms | 20.9 min | 31 |
| ResNet50 | 92.82% | 98.80% | 0.937 | 0.929 | **0.929** | 23.69 M | 95.41 MB | 68.8 / 83.0 ms | 32.9 min | 19 |

Latency: batch size 1, median / 95th percentile of 40 forward passes after warm-up on a 4-vCPU cloud container **without a GPU**. Training time is wall-clock on the same CPU.

**Takeaways.** Transfer learning lifts accuracy from 77.5% (scratch CNN) to 92.8–95.8%. EfficientNetB0 is the most accurate and is the default model; MobileNetV3 is within ~2 points at a smaller size and lower latency. ResNet50 is 5.5× larger than EfficientNetB0 and less accurate on this data.

Uncertainty gate on the same test split (top-1 < 0.55 or margin < 0.15):

| Model | Flagged uncertain | Accuracy when confident | Accuracy when flagged |
| --- | --- | --- | --- |
| Custom CNN (baseline) | 24.9% | 90.6% | 38.0% |
| MobileNetV3-Large | 2.0% | 94.9% | 33.3% |
| EfficientNetB0 | 1.6% | 96.5% | 53.3% |
| ResNet50 | 4.7% | 95.0% | 48.8% |

![Grad-CAM from every model on held-out test images](docs/images/gradcam_grid.jpg)

*Grad-CAM overlays from each model on six held-out test images. Labels show each model's prediction (green = correct, orange = wrong). The baseline CNN's maps are visibly less focused; on the spark-plug and side-mirror images several models are wrong or uncertain, which the app surfaces rather than hides.*

More: [docs/RESULTS.md](docs/RESULTS.md) (weakest classes per model), validation curves in `docs/images/validation_curves.png`, per-class reports and confusion matrices in the Model Laboratory.
<!-- RESULTS:END -->

### Ensemble

Chosen on the validation split among every 2-, 3- and 4-model combination: **mobilenet_v3 + efficientnet_b0 + resnet50**. Test accuracy **96.08%**, macro F1 **0.961**, median CPU latency 199 ms (members run one after another).

### Robustness (test split, severity 0.5)

| Model | Clean | Blur | Noise | Rotation | Occlusion | Low resolution |
| --- | --- | --- | --- | --- | --- | --- |
| custom_cnn | 77.5% | 24.5% | 47.2% | 45.3% | 56.3% | 75.7% |
| mobilenet_v3 | 93.7% | 78.0% | 77.0% | 63.7% | 82.2% | 73.8% |
| efficientnet_b0 | 95.8% | 75.9% | 84.3% | 80.6% | 86.9% | 69.5% |
| resnet50 | 92.8% | 73.1% | 70.4% | 70.5% | 79.0% | 57.3% |

All ten corruptions are in `ml/artifacts/robustness.json` and on the Robustness Lab page. Low resolution and blur hurt every model most; brightness, JPEG and mirroring barely matter.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[Next.js app<br/>Studio · Models · Batch · History · Dashboard · Explorer]
  end
  subgraph API[FastAPI service]
    V[Upload validation<br/>MIME · decode · size · EXIF strip]
    R[Model registry<br/>lazy load once per model]
    I[Inference<br/>softmax over 50 classes]
    G[Grad-CAM<br/>last conv layer]
    K[(Component<br/>knowledge base)]
    DB[(SQLite / PostgreSQL<br/>analyses)]
    FS[(Opt-in image store)]
  end
  subgraph ML[ml/ pipeline - offline]
    D[Dataset prep<br/>dedup · split] --> T[Training<br/>CNN · MobileNetV3 · EfficientNetB0 · ResNet50]
    T --> E[Evaluation<br/>metrics · confusion · latency]
    E --> A[(ml/artifacts<br/>.keras · class map · metrics)]
  end
  UI -- multipart upload / NDJSON stream --> V --> I
  R --> I --> G
  A --> R
  I --> DB
  G --> FS
  K --> UI
```

### Inference pipeline

```mermaid
sequenceDiagram
  participant U as User
  participant W as Web app
  participant A as API
  participant M as Keras model
  U->>W: drop photo, crop/rotate
  W->>A: POST /api/predict/stream
  A-->>W: validating → validated (size, ms)
  A->>A: resize to 128/224 px, model-specific preprocessing
  A->>M: forward pass
  M-->>A: class probabilities
  A-->>W: inference_done (ms)
  A->>M: gradient of class score w.r.t. last conv maps
  A-->>W: explain_done (ms)
  A->>A: uncertainty gate, optional DB record
  A-->>W: done (prediction, top-5, distribution, heatmap, overlay)
```

## Dataset

*50 Types of Car Parts – Image Classification* by Gerry (gpiosenka) on Kaggle, listed under **Apache 2.0**: 9,239 photos (224×224) in 50 classes. The pipeline merges the original splits, removes exact and perceptual near-duplicates (union-find over pHash, Hamming ≤ 4), drops two cross-label duplicate groups, and re-splits per class into **7,337 / 919 / 919** so no near-duplicate pair crosses train and test. Full details and limitations: [DATASET_CARD.md](DATASET_CARD.md).

## Training methodology

- **Baseline:** VGG-style CNN trained from scratch at 128 px with augmentation.
- **Transfer learning** (ImageNet weights, 224 px): MobileNetV3-Large, EfficientNetB0, ResNet50.
  1. *Head phase:* backbone frozen, features computed once, softmax head trained with early stopping.
  2. *Fine-tuning:* top backbone layers unfrozen (BatchNorm kept frozen), trained end to end with flips, rotation, zoom, translation and contrast augmentation at LR 1e-4.
- Early stopping on validation loss with best-weight restore, checkpointing, ReduceLROnPlateau, balanced class weights, fixed seeds (42), exported history.
- Exports per model: `model.keras` (optimizer state stripped), `class_mapping.json`, `preprocessing.json`, `model_info.json`, `history.json`, `metrics.json`, `classification_report.json`, `confusion_matrix.json`, `model_summary.txt`.
- All runs in this repository were done on a 4-vCPU machine without a GPU. A Colab notebook is provided for GPU training: [ml/notebooks/train_colab.ipynb](ml/notebooks/train_colab.ipynb).

See [MODEL_CARD.md](MODEL_CARD.md) for intended use and limitations.

## Repository layout

```
autovision-ai/
├── frontend/          Next.js 16 · React 19 · TypeScript · Tailwind 4 · Radix/shadcn-style UI · Framer Motion · GSAP · R3F · Recharts
├── backend/           FastAPI · Pydantic · SQLAlchemy · OpenCV · Pillow · TensorFlow (inference)
│   ├── app/{api,core,services,schemas,database,data}
│   └── tests/         pytest: preprocessing, inference, Grad-CAM, API
├── ml/
│   ├── configs/       train_config.yaml
│   ├── datasets/      download + prepare (validate, dedup, split)
│   ├── training/      data pipeline, model builders, two-phase trainer, export
│   ├── evaluation/    metrics, plots, results report
│   ├── explainability/ Grad-CAM checks and figure, similarity index + challenge set
│   ├── notebooks/     Colab training notebook
│   └── artifacts/     trained models + metrics (weights committed)
├── web-demo/          in-browser edition: index.html + build.py (ONNX Runtime Web)
├── docs/              API, deployment, results, images
├── .github/workflows/ CI
└── docker-compose.yml
```

## Local development

Requirements: Python 3.13, Node 22. Commands assume the repository root.

```bash
# 1. Python environment
python -m venv .venv && source .venv/bin/activate
pip install -r backend/requirements-dev.txt -r ml/requirements.txt

# 2. Data + models (optional: the trained weights are already in ml/artifacts/; this retrains from scratch)
bash ml/datasets/download_dataset.sh
python -m ml.datasets.prepare_dataset
PYTHON=python bash ml/train_all.sh            # trains + evaluates all four models (CPU: a few hours)
python -m ml.explainability.gradcam_check
python -m ml.evaluation.plots && python -m ml.evaluation.report

# 3. API  → http://localhost:8000/docs
cd backend && uvicorn app.main:app --reload --port 8000

# 4. Web  → http://localhost:3000
cd frontend && cp .env.example .env.local && npm ci && npm run dev
```

Or run everything with Docker (API + PostgreSQL + web):

```bash
docker compose up --build
```

### Tests

```bash
cd backend && python -m pytest -q                  # unit + API tests on real images and real models
cd frontend && npm run lint && npx tsc --noEmit && npm test
cd frontend && npm run build && npx playwright test --trace off   # starts API + web, desktop and mobile
```

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `AUTOVISION_DATABASE_URL` | SQLite in `backend/storage/` | `postgresql+psycopg://…` for PostgreSQL/Supabase |
| `AUTOVISION_ARTIFACTS_DIR` | `ml/artifacts` | Where trained models are read from |
| `AUTOVISION_STORAGE_DIR` | `backend/storage` | Opt-in thumbnails and Grad-CAM images |
| `AUTOVISION_CORS_ORIGINS` | `["http://localhost:3000", …]` | Allowed browser origins (JSON list) |
| `AUTOVISION_MAX_UPLOAD_MB` | `8` | Upload size limit |
| `AUTOVISION_MAX_BATCH_FILES` / `AUTOVISION_BATCH_CONCURRENCY` | `24` / `2` | Batch limits |
| `AUTOVISION_RATE_LIMIT_PER_MINUTE` | `60` | POST requests per IP per minute (0 disables) |
| `AUTOVISION_REQUEST_TIMEOUT_S` | `60` | Per-request analysis timeout |
| `AUTOVISION_MIN_CONFIDENCE` / `AUTOVISION_MIN_MARGIN` | `0.55` / `0.15` | Uncertainty gate |
| `AUTOVISION_PRELOAD_MODELS` | `[]` | Models to load at startup |
| `NEXT_PUBLIC_API_URL` | `http://localhost:8000` | API base URL for the web app |
| `NEXT_PUBLIC_REPO_URL` | empty | Repository link shown on the site |

## API

Swagger UI at `/docs`. Summary in [docs/API.md](docs/API.md): `GET /health`, `GET /api/models`, `GET /api/components`, `GET /api/metrics`, `POST /api/predict`, `POST /api/predict/stream`, `POST /api/gradcam`, `POST /api/compare`, `POST /api/batch`, `GET /api/history`, `GET|DELETE /api/history/{id}`, `GET /api/analytics`.

## Deployment

Frontend on Vercel, API as a Docker service on Render/Railway (≥ 2 GB RAM recommended). Step-by-step: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). **Not deployed yet** — no live URL is claimed.

## Known limitations

- Closed set of 50 classes from one web-collected dataset; parts outside it still get one of the 50 labels (the uncertainty gate catches only some).
- Mostly clean catalogue photos. Accuracy on installed, dirty or occluded parts in real vehicles is unmeasured and likely lower.
- Some images contain watermarks or brand marks the models may partly rely on.
- Grad-CAM is coarse (7×7 to 8×8 maps upsampled) and correlational; it is not a segmentation or proof of reasoning.
- No authentication: one shared history per deployment.
- Latency figures are CPU-only measurements from one machine.
- The Robustness Lab uses synthetic corruptions; they approximate, but are not, real bad photos.
- The in-browser edition re-implements the corruptions in JavaScript, so its pixels can differ slightly from the server's; ResNet50 and the ensemble are server-only.

## Future improvements

- Collect in-situ (engine-bay, workshop) photos and evaluate domain shift.
- Open-set recognition (energy/Mahalanobis scores) to reject unknown parts more reliably than a softmax threshold.
- Separate YOLO detection module for multi-part images.
- Temperature-scaling calibration and reliability diagrams.
- Authenticated per-user history; Supabase Storage for opt-in images.
- A licensed, part-separated 3D vehicle model for the explorer.

## Licence and attribution

Code: MIT (see [LICENSE](LICENSE)).
Dataset: *50 Types of Car Parts – Image Classification* by Gerry (gpiosenka), Kaggle, Apache 2.0. Sample images in `frontend/public/samples/` come from its held-out test split.
Pretrained ImageNet weights: Keras Applications (MobileNetV3, EfficientNet, ResNet50).

Also see [MODEL_CARD.md](MODEL_CARD.md), [DATASET_CARD.md](DATASET_CARD.md), [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md), [CHANGELOG.md](CHANGELOG.md).
