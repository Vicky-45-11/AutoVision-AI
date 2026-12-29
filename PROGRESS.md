# Progress

## 2026-12-29: Phase 1
Done:
- Audit (AUDIT.md). All five reported accuracies re-measured and confirmed.
- `ml/evaluation/calibrate.py`: per-model temperature scaling fitted on validation, ECE/NLL before and after on test, a 99%-target reliability cut per model, and three router policies with thresholds chosen on validation and results on test. Output: `ml/artifacts/calibration.json`.
- Backend: `app/services/router.py` (calibration, reliability bands, Smart Model Router); `mode` form field on `/api/predict`, `/api/predict/stream` and `/api/batch`; new `GET /api/router`; responses gain `reliability`, `raw_softmax` and `routing`.
- Frontend: Studio "Model routing" picker with the measured policy for each mode, routing trail and reliability notice on every result.
- Tests: 7 new backend tests (`backend/tests/test_router.py`), updated ensemble test, new Playwright test for routing.

Next: persistent guest history in the browser (fixes the empty live History page), then router modes in Batch and calibration charts on the Models page.

How to resume: read AUDIT.md and IMPLEMENTATION_PLAN.md. Regenerate calibration with `python -m ml.evaluation.calibrate` after retraining any model.
