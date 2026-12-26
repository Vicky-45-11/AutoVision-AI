#!/usr/bin/env bash
# Train every model in sequence, then evaluate it. Run from the repo root.
set -euo pipefail
PY=${PYTHON:-python}
export TF_CPP_MIN_LOG_LEVEL=2
for m in ${MODELS:-mobilenet_v3 efficientnet_b0 custom_cnn resnet50}; do
  echo "=== train $m $(date -u +%H:%M:%S)"
  $PY -m ml.training.train --model "$m"
  if [ -f ml/evaluation/evaluate.py ]; then $PY -m ml.evaluation.evaluate --model "$m"; fi
done
echo "=== done $(date -u +%H:%M:%S)"
