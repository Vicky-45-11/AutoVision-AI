"""Evaluate probability-averaging ensembles of the trained models.

Candidates are compared on the validation split only; the winner is then
measured once on the held-out test split. Writes ml/artifacts/ensemble/.

Usage: python -m ml.evaluation.ensemble
"""
from __future__ import annotations

import itertools
import time
from datetime import datetime, timezone

import numpy as np
import tensorflow as tf
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, precision_recall_fscore_support

from ml.common import ARTIFACTS, load_config, preprocess_batch, read_json, resolve, write_json
from ml.training.data import load_split

MEMBERS = ["custom_cnn", "mobilenet_v3", "efficientnet_b0", "resnet50"]


def main() -> None:
    cfg = load_config()
    processed = resolve(cfg["dataset"]["processed_dir"])
    classes = [c["id"] for c in read_json(ARTIFACTS / "efficientnet_b0" / "class_mapping.json")["classes"]]
    probs: dict[str, dict[str, np.ndarray]] = {"val": {}, "test": {}}
    models, inputs = {}, {}
    y = {}
    for mid in MEMBERS:
        d = ARTIFACTS / mid
        info = read_json(d / "model_info.json")
        assert [c["id"] for c in read_json(d / "class_mapping.json")["classes"]] == classes
        m = tf.keras.models.load_model(d / "model.keras", compile=False)
        models[mid] = m
        for split in ("val", "test"):
            x, y[split] = load_split(processed, split, classes, info["image_size"])
            xp = preprocess_batch(x, info["preprocessing"])
            probs[split][mid] = m.predict(xp, batch_size=64, verbose=0)
            if split == "test":
                inputs[mid] = xp[:1]
        print("scored", mid, flush=True)

    def f1(split: str, combo: tuple[str, ...]) -> float:
        p = np.mean([probs[split][m] for m in combo], axis=0).argmax(1)
        return float(precision_recall_fscore_support(y[split], p, average="macro", zero_division=0)[2])

    candidates = []
    for r in range(2, len(MEMBERS) + 1):
        for combo in itertools.combinations(MEMBERS, r):
            candidates.append({"members": list(combo), "val_macro_f1": round(f1("val", combo), 4)})
    candidates.sort(key=lambda c: -c["val_macro_f1"])
    best = tuple(candidates[0]["members"])

    pt = np.mean([probs["test"][m] for m in best], axis=0)
    yt = y["test"]
    pred = pt.argmax(1)
    acc = accuracy_score(yt, pred)
    p, r, f, _ = precision_recall_fscore_support(yt, pred, average="macro", zero_division=0)
    top5 = float(np.mean([yt[i] in np.argsort(-pt[i])[:5] for i in range(len(yt))]))
    icfg = cfg["inference"]
    srt = np.sort(pt, axis=1)
    accepted = (srt[:, -1] >= icfg["min_confidence"]) & (srt[:, -1] - srt[:, -2] >= icfg["min_margin"])

    fns = {m: tf.function(lambda t, mm=models[m]: mm(t, training=False)) for m in best}
    ts = {m: tf.constant(inputs[m]) for m in best}
    for _ in range(5):
        for m in best:
            fns[m](ts[m])
    times = []
    for _ in range(40):
        s = time.perf_counter()
        for m in best:
            fns[m](ts[m]).numpy()
        times.append((time.perf_counter() - s) * 1000)

    out = ARTIFACTS / "ensemble"
    metrics = {
        "model_id": "ensemble",
        "members": list(best),
        "method": "mean of softmax probabilities",
        "selection": "highest validation macro F1 among all 2-, 3- and 4-model combinations",
        "candidates_val": candidates,
        "test_images": int(len(yt)),
        "test_accuracy": round(float(acc), 4),
        "top5_accuracy": round(top5, 4),
        "macro_precision": round(float(p), 4),
        "macro_recall": round(float(r), 4),
        "macro_f1": round(float(f), 4),
        "params_total": int(sum(read_json(ARTIFACTS / m / "model_info.json")["params_total"] for m in best)),
        "model_size_mb": round(sum((ARTIFACTS / m / "model.keras").stat().st_size for m in best) / 1e6, 2),
        "train_seconds": None,
        "latency": {"median_ms": round(float(np.median(times)), 2), "p95_ms": round(float(np.percentile(times, 95)), 2),
                    "runs": 40, "batch_size": 1, "device": "CPU (4 vCPU)", "note": "members run one after another"},
        "selective_prediction": {
            "min_confidence": icfg["min_confidence"], "min_margin": icfg["min_margin"],
            "flagged_uncertain_fraction": round(float(1 - accepted.mean()), 4),
            "accuracy_on_confident": round(float((pred[accepted] == yt[accepted]).mean()), 4) if accepted.any() else None,
            "accuracy_on_uncertain": round(float((pred[~accepted] == yt[~accepted]).mean()), 4) if (~accepted).any() else None,
        },
        "evaluated_at": datetime.now(timezone.utc).isoformat(),
    }
    write_json(out / "metrics.json", metrics)
    write_json(out / "classification_report.json", classification_report(
        yt, pred, labels=list(range(len(classes))), target_names=classes, output_dict=True, zero_division=0))
    write_json(out / "confusion_matrix.json", {"labels": classes, "matrix": confusion_matrix(yt, pred, labels=list(range(len(classes)))).tolist()})
    np.savez_compressed(out / "test_probs.npz", y=yt, **{m: probs["test"][m].astype(np.float16) for m in MEMBERS})
    print({k: metrics[k] for k in ("members", "test_accuracy", "macro_f1")}, metrics["latency"], candidates[:4])


if __name__ == "__main__":
    main()
