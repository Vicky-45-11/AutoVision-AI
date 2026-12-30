# Demo and release QA checklist

Use this checklist before a project review, faculty demonstration, or deployment. It covers the Next.js/FastAPI workspace and the separate GitHub Pages in-browser edition. These are proposed manual checks, not a record of tests already passed.

## Before the demo

- [ ] Record the commit SHA, deployment URL, browser version and device.
- [ ] Prepare a known automobile component photo, a difficult photo (blur or occlusion), and a non-component photo.
- [ ] Use held-out or independently collected images rather than training examples when discussing model quality.
- [ ] Keep images free of people, number plates and other identifying details.

## Vision Studio

| Test | Expected result |
| --- | --- |
| Upload a valid JPEG or PNG | A prediction appears with model identity, confidence and elapsed inference time. |
| Upload a corrupt or non-image file | A clear error is shown; the next valid upload still works. |
| Run one photo using two different models | Results identify the selected model and preserve the same input image. |
| Inspect the top-five predictions | Labels are distinct, scores are ordered, and the top prediction matches the displayed result. |
| Try a blurred or unfamiliar photo | Uncertainty is visible when triggered; the interface does not claim that an unfamiliar object is guaranteed to belong to the training classes. |
| Toggle Grad-CAM or change overlay opacity | Heatmap stays aligned with the analysed image; the original remains available for comparison. |
| Repeat after a reload | The studio can run a fresh analysis without stale loading or error state. |

## Cross-feature checks

- [ ] Model Laboratory: compare accuracy, macro F1, model size and CPU latency; identify the dataset split and avoid presenting test metrics as real-world guarantees.
- [ ] Robustness Lab: apply at least two corruptions at the same severity and compare predictions against the unmodified image.
- [ ] Batch workspace: submit multiple valid images and one invalid file; verify a single failure does not discard successful results, then inspect the export.
- [ ] History: create an analysis, reload and reopen it; verify deletion and image-retention behavior in the selected edition.
- [ ] Explorer: select a component and verify its reference information and navigation.
- [ ] Human vs AI: complete a round and verify the answer, score and next-round state.
- [ ] At mobile widths, check upload controls, result cards, readable charts and keyboard navigation.

## In-browser edition

- [ ] Open the GitHub Pages build and check model loading and prediction with a supported model.
- [ ] Verify that uploaded image data remains on-device (inspect network requests during inference).
- [ ] Document any unavailable server-only feature as not applicable, rather than marking it as passed.

## Evaluation and reporting

Use the same test split, preprocessing and model artifact for comparisons. Select models and confidence thresholds on the validation split, not the test split. Report overall accuracy, macro F1, per-class recall and confusion pairs; when reporting uncertainty, include both retained coverage and accuracy among accepted predictions. For latency, keep hardware, batch size and warm-up conditions fixed.

Grad-CAM highlights image regions associated with a class score; it does not establish causal reasoning, part authenticity, mechanical condition or vehicle safety.

See [results](RESULTS.md), [model card](../MODEL_CARD.md), [dataset card](../DATASET_CARD.md) and [deployment guide](DEPLOYMENT.md).

## Test run log

| Date | Commit | Edition/device | Check | Pass / Fail / N/A | Evidence or issue |
| --- | --- | --- | --- | --- | --- |
| | | | | | |

Record actual observations, including failures and skipped checks. Re-run affected checks after a fix before calling a release ready.
