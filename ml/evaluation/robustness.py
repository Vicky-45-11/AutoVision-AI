"""Measure test-split accuracy under each Robustness Lab corruption.

Uses backend/app/services/perturbations.py so the offline numbers and the live
API results come from the same code. Writes ml/artifacts/robustness.json.

Usage: python -m ml.evaluation.robustness [--severity 0.5] [--models a,b]
"""
from __future__ import annotations

import argparse
import sys
from datetime import datetime, timezone

import numpy as np
import tensorflow as tf

from ml.common import ARTIFACTS, ROOT, load_config, preprocess_batch, read_json, resolve, write_json
from ml.training.data import load_split

sys.path.insert(0, str(ROOT / "backend"))
from app.services.perturbations import CORRUPTIONS, apply  # noqa: E402
from app.services.preprocessing import resize_rgb  # noqa: E402


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--severity", type=float, default=0.5)
    ap.add_argument("--models", default="custom_cnn,mobilenet_v3,efficientnet_b0,resnet50")
    args = ap.parse_args()
    cfg = load_config()
    processed = resolve(cfg["dataset"]["processed_dir"])
    path = ARTIFACTS / "robustness.json"
    result = read_json(path) if path.exists() else {"models": {}}
    result.update({"severity": args.severity, "test_split": "held-out test split",
                   "corruptions": [{"id": c.id, "label": c.label, "description": c.description} for c in CORRUPTIONS]})
    for mid in args.models.split(","):
        d = ARTIFACTS / mid
        info = read_json(d / "model_info.json")
        classes = [c["id"] for c in read_json(d / "class_mapping.json")["classes"]]
        model = tf.keras.models.load_model(d / "model.keras", compile=False)
        # Corrupt at the full 224 px dataset resolution, then resize like the API does.
        x, y = load_split(processed, "test", classes, 224)

        def acc_of(batch: np.ndarray) -> float:
            if info["image_size"] != 224:
                batch = np.stack([resize_rgb(im, info["image_size"]) for im in batch])
            p = model.predict(preprocess_batch(batch, info["preprocessing"]), batch_size=64, verbose=0).argmax(1)
            return round(float((p == y).mean()), 4)

        row = {"clean": acc_of(x)}
        for c in CORRUPTIONS:
            row[c.id] = acc_of(np.stack([apply(c.id, im, args.severity) for im in x]))
            print(mid, c.id, row[c.id], flush=True)
        result["models"][mid] = row
        result["evaluated_at"] = datetime.now(timezone.utc).isoformat()
        write_json(path, result)


if __name__ == "__main__":
    main()
