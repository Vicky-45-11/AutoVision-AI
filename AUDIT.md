# AutoVision AI: Phase 1 audit (2026-12-29)

Everything below was checked by running the code, not by reading it. Commands are listed so each check can be repeated.

## What exists and works

| Area | Status | How it was checked |
|---|---|---|
| Studio upload, drag and drop, paste, webcam capture, crop and rotate | Works | Playwright suite (`frontend/tests/e2e`), manual browser run |
| Real inference (TensorFlow/Keras, 4 trained CNNs + ensemble) | Works locally and live | `POST /api/predict` on a held-out test photo; live warm inference about 0.24 s, first request about 5 s (cold model load) |
| Grad-CAM on pre-softmax scores | Works for every model | `backend/tests`, live request returned an overlay |
| Invalid uploads rejected | Works | A text file sent as `image/jpeg` is refused: "The file could not be decoded as an image." |
| Robustness Lab, Human vs AI, Teach, Models, Explorer, Batch, History, Dashboard routes | Load and work locally | Playwright suite |
| Model metrics shown on the site | Genuine | Re-measured below |

## Reported accuracy re-measured on the held-out test split (919 images)

`python -m ml.evaluation.calibrate` re-runs every model on the test split. All five figures on the site match the stored evaluation files exactly:
Custom CNN 77.48%, MobileNetV3-Large 93.69%, EfficientNetB0 95.76%, ResNet50 92.82%, Ensemble 96.08%.

## Preprocessing and class mapping

- Training (`ml/common.py::preprocess_batch`) and serving (`backend/app/services/preprocessing.py::to_model_input`) use the same three modes: raw 0-255 for MobileNetV3/EfficientNet (rescaling is inside the model), 0-1 for the custom CNN, and Caffe BGR mean subtraction for ResNet50.
- Both resize with PIL bilinear to the model's own input size (224 px; 128 px for the custom CNN).
- Serving also applies EXIF orientation and flattens transparency on white; the dataset photos carry no orientation tags, so this changes nothing for evaluation.
- Labels come from each model's `class_mapping.json`; `backend/tests` checks that real test photos come back with their true label.

## Upload security (already in place)

Content is sniffed with PIL (the extension and declared type are not trusted), uploads are capped at 8 MB and 64 megapixels (decompression bombs are refused), metadata including GPS is dropped when the image is decoded to a pixel array, a rate limit applies (60 requests a minute per client), and images are not stored unless "Keep image thumbnails" is switched on.

## Problems found

| # | Problem | Severity | Status |
|---|---|---|---|
| 1 | The "uncertain" rule (top score under 55% or margin under 15%) was hand-picked, not fitted on data | High | **Fixed**: confidence is now calibrated by temperature scaling fitted on the validation split, and the reliability bands come from validation data (see below) |
| 2 | The confidence shown was a raw softmax score, which is not a calibrated probability | Medium | **Fixed**: the calibrated value is shown and the raw score is still returned (`raw_softmax`) and shown in small print |
| 3 | No automatic model selection | Medium | **Fixed**: Smart Model Router (Auto, Fast, Max accuracy, Research, Manual) |
| 4 | Live History is always empty. On Vercel the database is SQLite under `/tmp`, which each serverless instance has to itself and loses, so saved analyses disappear (`GET /api/history` on the live site returns 0 items) | High | **Fixed for History**: Studio and Batch results are now also kept in the browser (IndexedDB) and the History page shows them under "This browser". Cross-device sync still needs a hosted database (approval and credentials). The Dashboard still reads the server and stays empty on the hosted site |
| 5 | Vercel's "backend" preview deployment fails on every pull request (production deploys from main succeed) | Low | Open, pre-existing |
| 6 | No dataset of non-car-part images, so out-of-distribution rejection cannot be validated | Medium | Open. The "unreliable" band uses calibrated confidence under 50%; true OOD detection is not claimed |
| 7 | No trained detection, segmentation or damage models, and no licensed datasets for them in the project | n/a | Blocked; those modules are not built and are not advertised |
| 8 | No licensed 3D vehicle model; the Explorer uses an original procedural engine | Low | Open; needs a licensed GLB asset |

## Calibration and routing results (fitted on validation, measured on test)

| Model | Test acc. (re-measured) | Stored | T | ECE before → after | NLL before → after | High-reliability cut | Test coverage | Accuracy when accepted |
|---|---|---|---|---|---|---|---|---|
| custom_cnn | 77.48% | 77.48% | 1.01 | 0.027 → 0.029 | 0.782 → 0.782 | 0.95 | 39.7% | 98.9% |
| mobilenet_v3 | 93.69% | 93.69% | 1.44 | 0.032 → 0.013 | 0.241 → 0.208 | 0.92 | 83.4% | 99.2% |
| efficientnet_b0 | 95.76% | 95.76% | 1.36 | 0.020 → 0.012 | 0.180 → 0.167 | 0.90 | 86.1% | 98.9% |
| resnet50 | 92.82% | 92.82% | 1.22 | 0.035 → 0.033 | 0.292 → 0.281 | 0.95 | 72.9% | 98.8% |
| ensemble | 96.08% | 96.08% | 0.89 | 0.025 → 0.018 | 0.166 → 0.166 | 0.69 | 93.8% | 98.5% |

| Policy | Threshold | Test accuracy | Escalated | Avg latency | vs. second model alone |
|---|---|---|---|---|---|
| mobilenet_v3 → ensemble | 0.65 | 95.54% | 5.9% | 33.9 ms | 96.08% at 128.7 ms |
| efficientnet_b0 → ensemble | 0.67 | 96.19% | 5.3% | 40.5 ms | 96.08% at 128.7 ms |
| mobilenet_v3 → efficientnet_b0 | 0.51 | 94.67% | 2.9% | 27.3 ms | 95.76% at 33.7 ms |

Notes: temperature scaling barely changes the custom CNN and the ensemble, and helps MobileNetV3 and EfficientNetB0 most. "High-reliability cut" is the lowest calibrated confidence at which at least 99% of accepted validation predictions were correct; on the test split accepted predictions land between 98.5% and 99.2%. The EfficientNetB0 → ensemble policy matches the ensemble's accuracy (96.19% vs 96.08%, a difference of one image) at about a third of the CPU latency. Latencies are median single-image CPU times from `metrics.json` (4 vCPU).
