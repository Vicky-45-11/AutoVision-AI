# Contributing

Thanks for helping improve AutoVision AI.

## Ground rules

- **No fabricated results.** Metrics, screenshots and examples must come from real runs. If something is not measured, say so.
- **Classification only.** Do not add features or copy that imply fault diagnosis or vehicle-safety judgements.
- **Licensed data only.** New data sources need a clear licence recorded in `DATASET_CARD.md`.

## Setup

See the README's *Local development* section. In short:

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r backend/requirements-dev.txt -r ml/requirements.txt
cd frontend && npm ci
```

## Before opening a pull request

```bash
# backend
cd backend && python -m pytest -q
# frontend
cd frontend && npm run lint && npx tsc --noEmit && npm test && npm run build
# end to end (starts both servers)
cd frontend && npx playwright test --trace off
```

If you retrain a model, commit the JSON artefacts (`metrics.json`, `history.json`, `classification_report.json`, `confusion_matrix.json`, `model_info.json`) and publish the `.keras` weights as a release asset. Update `MODEL_CARD.md` and `CHANGELOG.md`.

## Style

- Python: type hints, small functions, structured logging via `app.core.logging.log_event`.
- TypeScript: strict mode, components under `frontend/components/<area>/`, shared API types in `frontend/types/api.ts`.
- Keep the design system: graphite backgrounds, thin borders, monospaced data, cyan accent, amber for warnings.
