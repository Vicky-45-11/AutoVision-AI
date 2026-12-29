# Progress

## 2026-12-29: Phase 1
Done:
- Audit (AUDIT.md). All five reported accuracies re-measured and confirmed.
- `ml/evaluation/calibrate.py`: per-model temperature scaling fitted on validation, ECE/NLL before and after on test, a 99%-target reliability cut per model, and three router policies with thresholds chosen on validation and results on test. Output: `ml/artifacts/calibration.json`.
- Backend: `app/services/router.py` (calibration, reliability bands, Smart Model Router); `mode` form field on `/api/predict`, `/api/predict/stream` and `/api/batch`; new `GET /api/router`; responses gain `reliability`, `raw_softmax` and `routing`.
- Frontend: Studio "Model routing" picker with the measured policy for each mode, routing trail and reliability notice on every result.
- Tests: 7 new backend tests (`backend/tests/test_router.py`), updated ensemble test, new Playwright test for routing.

- Browser history: `frontend/lib/localHistory.ts` (IndexedDB, capped at 500 records, thumbnails only when the user opts in). Studio and Batch save there; History has "This browser" and "Server" tabs, with delete and clear-all. New Playwright test `local-history.spec.ts`.

Next: Dashboard from browser history, router modes in Batch, calibration charts on the Models page.

How to resume: read AUDIT.md and IMPLEMENTATION_PLAN.md. Regenerate calibration with `python -m ml.evaluation.calibrate` after retraining any model.
