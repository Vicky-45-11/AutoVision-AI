# Model card: AutoVision AI component classifiers

## Overview

| | |
| --- | --- |
| Task | Single-label image classification of automobile components, 50 classes |
| Models | Custom CNN (baseline, from scratch), MobileNetV3-Large, EfficientNetB0, ResNet50 (ImageNet transfer learning) |
| Default model | The one with the highest test macro-F1 (recorded in `ml/artifacts/registry.json`) |
| Framework | TensorFlow 2.22 / Keras 3.16, `.keras` format, optimizer state stripped |
| Input | RGB photo, resized to 128×128 (custom CNN) or 224×224 (transfer models), bilinear; model-specific scaling in `preprocessing.json` |
| Output | Softmax over the 50 classes in `class_mapping.json` |
| Explainability | Grad-CAM on pre-softmax class scores; layer per model in `model_info.json` |
| Version | `2026.12.25` (training date) |

## Intended use

- Identifying which of the 50 supported component types appears in a photo, for cataloguing, teaching, triage of inspection photos, and computer-vision research.
- Comparing a scratch-built CNN with transfer-learning backbones, with Grad-CAM to inspect what each model attends to.

## Out of scope

- **Fault detection, wear assessment, or any vehicle-safety judgement.** The models were never trained on condition labels.
- Identifying part numbers, brands, compatibility or authenticity.
- Images with several parts, whole vehicles, or parts outside the 50 classes (they still receive one of the 50 labels).
- High-stakes automated decisions without a person reviewing the result.

## Training data

*50 Types of Car Parts* (Kaggle, Apache 2.0), de-duplicated and re-split into 7,337 train / 919 validation / 919 test images. See [DATASET_CARD.md](DATASET_CARD.md).

## Training procedure

- Seed 42 everywhere; class-balanced loss weights.
- Custom CNN: VGG-style (strided stem, conv/BN/ReLU blocks, max-pooling, 24→256 channels, global average pooling, dropout 0.4), Adam 1e-3, up to 40 epochs, augmentation, early stopping (patience 8), ReduceLROnPlateau.
- Transfer models: (1) frozen ImageNet backbone, features cached, softmax head (dropout 0.3) trained with Adam 1e-3 and early stopping; (2) top backbone layers unfrozen with BatchNorm frozen, 5 epochs at 1e-4 with augmentation (flip, ±6% rotation, 12% zoom, 8% translation, 15% contrast), early stopping on validation loss with best-weight restore.
- Hardware: 4-vCPU cloud container, no GPU. Wall-clock training times are in `model_info.json` and the results table.

## Evaluation

All metrics are computed on the 919-image test split, which was not used for training, early stopping or model selection. Full table, uncertainty-gate statistics and weakest classes: **[docs/RESULTS.md](docs/RESULTS.md)**. Per-class reports and confusion matrices are in each `ml/artifacts/<model>/` folder and in the web app's Model Laboratory.

<!-- METRICS:START -->
| Model | Test accuracy | Top-5 | Macro precision | Macro recall | Macro F1 | Params | Size | CPU latency p50 / p95 | Training time | Epochs |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Custom CNN (baseline) | 77.48% | 94.34% | 0.782 | 0.775 | **0.772** | 1.19 M | 4.85 MB | 7.4 / 9.4 ms | 44.0 min | 40 |
| MobileNetV3-Large | 93.69% | 99.35% | 0.941 | 0.936 | **0.936** | 3.04 M | 12.85 MB | 26.3 / 29.8 ms | 12.0 min | 31 |
| EfficientNetB0 | 95.76% | 99.56% | 0.961 | 0.958 | **0.957** | 4.11 M | 17.29 MB | 33.7 / 35.7 ms | 20.9 min | 31 |
| ResNet50 | 92.82% | 98.80% | 0.937 | 0.929 | **0.929** | 23.69 M | 95.41 MB | 68.8 / 83.0 ms | 32.9 min | 19 |

| Model | Flagged uncertain | Accuracy when confident | Accuracy when flagged |
| --- | --- | --- | --- |
| Custom CNN (baseline) | 24.9% | 90.6% | 38.0% |
| MobileNetV3-Large | 2.0% | 94.9% | 33.3% |
| EfficientNetB0 | 1.6% | 96.5% | 53.3% |
| ResNet50 | 4.7% | 95.0% | 48.8% |
<!-- METRICS:END -->

## Uncertainty handling

The API flags a prediction when top-1 probability < 0.55 or the margin to the second class < 0.15 (configurable). Softmax probabilities from these models are not calibrated; the gate reduces but does not eliminate confident mistakes, and it is not an out-of-distribution detector.

## Limitations and risks

- **Domain shift:** training images are mostly clean product photos. Real workshop photos (dirt, occlusion, installed parts, odd angles) will lower accuracy; this has not been measured.
- **Shortcut cues:** watermarks, brand logos and backgrounds can influence predictions. Check Grad-CAM when a result looks wrong.
- **Visually similar classes** (for example clutch plate vs pressure plate, radiator vs radiator fan, coil spring vs leaf spring) account for many of the remaining errors; see the confusion matrices.
- **Latency** numbers are CPU measurements on one machine and will differ elsewhere.

## Grad-CAM caveats

Maps are 7×7 (transfer models) or 8×8 (custom CNN) grids upsampled to the image, so they are coarse. They show regions correlated with the class score, not causal reasoning, and they do not segment the part.
