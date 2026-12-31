"""Unknown-component gate: decline to name a part the 50-class model cannot place reliably.

The gate is fitted offline by ml/evaluation/ood.py (logistic regression over five scores of
EfficientNetB0) and stored in ml/artifacts/ood.json. This module only applies that fitted gate.
It never refits anything and never tunes a threshold on a request.

Scores match ml/evaluation/ood.py exactly: calibrated maximum softmax probability, negative entropy,
energy (logsumexp of the raw logits), maximum logit, and the mean cosine similarity to the 5 nearest
training embeddings. If the gate file, the similarity index or the gate model is missing, the result
is reported as "unavailable" and the normal reliability bands apply unchanged.
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

import numpy as np

from app.services.preprocessing import resize_rgb, to_model_input

GATE_MODEL = "efficientnet_b0"
UNKNOWN_MESSAGE = "This component could not be identified reliably."
KNN_K = 5


@lru_cache(maxsize=2)
def _gate(path: str, mtime: float) -> dict | None:
    p = Path(path)
    if not p.exists():
        return None
    d = json.loads(p.read_text(encoding="utf-8"))
    g = d["gate"]
    return {
        "features": d["features"], "mean": np.asarray(g["standardise_mean"], dtype=np.float64),
        "std": np.asarray(g["standardise_std"], dtype=np.float64), "weights": np.asarray(g["weights"], dtype=np.float64),
        "bias": float(g["bias"]), "threshold": float(g["threshold"]), "tpr_target": float(g["tpr_target"]),
        "model": d["model"], "temperature": float(d["temperature"]),
    }


@lru_cache(maxsize=2)
def _train_embeddings(path: str, mtime: float) -> np.ndarray:
    emb = np.load(path).astype(np.float32)
    return emb / (np.linalg.norm(emb, axis=1, keepdims=True) + 1e-12)


def _scores(logits: np.ndarray, emb: np.ndarray, train_emb: np.ndarray, t: float) -> np.ndarray:
    z = logits / t
    z = z - z.max()
    p = np.exp(z)
    p = p / p.sum()
    zmax = logits.max()
    energy = zmax + np.log(np.exp(logits - zmax).sum())
    knn = np.sort(train_emb @ emb)[-KNN_K:].mean()
    # Same order as FEATURES in ood.json: msp, neg_entropy, energy, max_logit, knn
    return np.array([p.max(), float((p * np.log(p + 1e-12)).sum()), energy, logits.max(), knn], dtype=np.float64)


def assess(artifacts_dir: Path, entry, rgb: np.ndarray) -> dict:
    """Apply the fitted gate to one image. `entry` must be the gate model (EfficientNetB0) or None."""
    gate_path = artifacts_dir / "ood.json"
    emb_path = artifacts_dir / "similarity" / "embeddings.npy"
    base = {"model_id": GATE_MODEL, "status": "unavailable", "accepted": None, "score": None,
            "threshold": None, "tpr_target": None, "reason": None}
    g = _gate(str(gate_path), gate_path.stat().st_mtime) if gate_path.exists() else None
    if g is None:
        return {**base, "reason": "The unknown-component gate has not been fitted (ml/evaluation/ood.py)."}
    if entry is None or entry.id != GATE_MODEL or g["model"] != GATE_MODEL:
        return {**base, "reason": "The gate is fitted for EfficientNetB0; this result came from another model."}
    if not emb_path.exists():
        return {**base, "reason": "The similarity index is missing, so the nearest-neighbour score cannot be computed."}

    import tensorflow as tf

    train = _train_embeddings(str(emb_path), emb_path.stat().st_mtime)
    grad_model, dense = entry.grad_model()
    x = to_model_input(resize_rgb(rgb, entry.preprocessing["image_size"]), entry.preprocessing["mode"])
    _, pooled = grad_model(tf.constant(x), training=False)
    feats = pooled.numpy()[0].astype(np.float64)
    w, b = (np.asarray(a, dtype=np.float64) for a in dense)
    logits = feats @ w + b
    emb = (feats / (np.linalg.norm(feats) + 1e-12)).astype(np.float32)

    raw = _scores(logits, emb, train, g["temperature"])
    z = (raw - g["mean"]) / g["std"]
    score = float(z @ g["weights"] + g["bias"])
    return {**base, "status": "evaluated", "accepted": bool(score >= g["threshold"]), "score": round(score, 4),
            "threshold": round(g["threshold"], 4), "tpr_target": g["tpr_target"], "reason": None}
