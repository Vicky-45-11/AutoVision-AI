"""Evaluate a trained model on the held-out test split.

Writes metrics.json, classification_report.json and confusion_matrix.json next
to the model, and refreshes ml/artifacts/registry.json.

Usage: python -m ml.evaluation.evaluate --model efficientnet_b0
"""
from __future__ import annotations

import argparse
import time
from datetime import datetime, timezone

import numpy as np
import tensorflow as tf
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, precision_recall_fscore_support

from ml.common import ARTIFACTS, load_config, preprocess_batch, read_json, resolve, write_json
from ml.training.data import load_split


def measure_latency(model: tf.keras.Model, x1: np.ndarray, runs: int = 40) -> dict:
    fn = tf.function(lambda t: model(t, training=False))
    t = tf.constant(x1)
    for _ in range(5):
        fn(t)
    times = []
    for _ in range(runs):
        s = time.perf_counter()
        fn(t).numpy()
        times.append((time.perf_counter() - s) * 1000)
    return {"median_ms": round(float(np.median(times)), 2), "p95_ms": round(float(np.percentile(times, 95)), 2), "runs": runs,
            "batch_size": 1, "device": "CPU (4 vCPU)"}


def refresh_registry() -> None:
    models = []
    for d in sorted(p for p in ARTIFACTS.iterdir() if p.is_dir()):
        if (d / "model.keras").exists() and (d / "metrics.json").exists():
            info = read_json(d / "model_info.json")
            m = read_json(d / "metrics.json")
            models.append({"id": info["id"], "display_name": info["display_name"], "version": info["version"],
                           "test_accuracy": m["test_accuracy"], "macro_f1": m["macro_f1"]})
    best = max(models, key=lambda m: m["macro_f1"])["id"] if models else None
    write_json(ARTIFACTS / "registry.json", {"default_model": best, "models": models,
                                              "updated_at": datetime.now(timezone.utc).isoformat()})


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True)
    args = ap.parse_args()
    cfg = load_config()
    out = ARTIFACTS / args.model
    info = read_json(out / "model_info.json")
    classes = [c["id"] for c in read_json(out / "class_mapping.json")["classes"]]
    model = tf.keras.models.load_model(out / "model.keras", compile=False)

    x, y = load_split(resolve(cfg["dataset"]["processed_dir"]), "test", classes, info["image_size"])
    xp = preprocess_batch(x, info["preprocessing"])
    probs = model.predict(xp, batch_size=64, verbose=0)
    pred = probs.argmax(1)

    acc = accuracy_score(y, pred)
    p, r, f1, _ = precision_recall_fscore_support(y, pred, average="macro", zero_division=0)
    top5 = float(np.mean([y[i] in np.argsort(-probs[i])[:5] for i in range(len(y))]))
    rep = classification_report(y, pred, labels=list(range(len(classes))), target_names=classes, output_dict=True, zero_division=0)
    cm = confusion_matrix(y, pred, labels=list(range(len(classes))))

    icfg = cfg["inference"]
    srt = np.sort(probs, axis=1)
    conf, margin = srt[:, -1], srt[:, -1] - srt[:, -2]
    accepted = (conf >= icfg["min_confidence"]) & (margin >= icfg["min_margin"])
    selective = {
        "min_confidence": icfg["min_confidence"], "min_margin": icfg["min_margin"],
        "flagged_uncertain_fraction": round(float(1 - accepted.mean()), 4),
        "accuracy_on_confident": round(float((pred[accepted] == y[accepted]).mean()), 4) if accepted.any() else None,
        "accuracy_on_uncertain": round(float((pred[~accepted] == y[~accepted]).mean()), 4) if (~accepted).any() else None,
    }

    metrics = {
        "model_id": args.model,
        "test_images": int(len(y)),
        "test_accuracy": round(float(acc), 4),
        "top5_accuracy": round(top5, 4),
        "macro_precision": round(float(p), 4),
        "macro_recall": round(float(r), 4),
        "macro_f1": round(float(f1), 4),
        "params_total": info["params_total"],
        "model_size_mb": round((out / "model.keras").stat().st_size / 1e6, 2),
        "train_seconds": info["train_seconds"],
        "latency": measure_latency(model, xp[:1]),
        "selective_prediction": selective,
        "evaluated_at": datetime.now(timezone.utc).isoformat(),
    }
    write_json(out / "metrics.json", metrics)
    write_json(out / "classification_report.json", rep)
    write_json(out / "confusion_matrix.json", {"labels": classes, "matrix": cm.tolist()})
    refresh_registry()
    print({k: metrics[k] for k in ("test_accuracy", "macro_f1", "model_size_mb")}, metrics["latency"], selective)


if __name__ == "__main__":
    main()
