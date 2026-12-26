"""Classification with real model inference."""
from __future__ import annotations

import time
from dataclasses import dataclass

import numpy as np

from app.services.model_registry import ModelEntry
from app.services.preprocessing import resize_rgb, to_model_input


@dataclass
class Prediction:
    probs: np.ndarray
    model_input: np.ndarray
    resized: np.ndarray
    preprocess_ms: float
    inference_ms: float


def classify(entry, rgb: np.ndarray) -> Prediction:
    members = getattr(entry, "members", None)
    if members:  # ensemble: average member probabilities, keep the explainer's input for Grad-CAM
        preds = [classify(m, rgb) for m in members]
        base = preds[members.index(entry.explainer)]
        return Prediction(probs=np.mean([p.probs for p in preds], axis=0), model_input=base.model_input, resized=base.resized,
                          preprocess_ms=sum(p.preprocess_ms for p in preds), inference_ms=sum(p.inference_ms for p in preds))
    model = entry.keras_model()
    t0 = time.perf_counter()
    size = entry.preprocessing["image_size"]
    resized = resize_rgb(rgb, size)
    x = to_model_input(resized, entry.preprocessing["mode"])
    t1 = time.perf_counter()
    probs = model(x, training=False).numpy()[0].astype("float64")
    t2 = time.perf_counter()
    return Prediction(probs=probs, model_input=x, resized=resized,
                      preprocess_ms=(t1 - t0) * 1000, inference_ms=(t2 - t1) * 1000)


def top_k(entry: ModelEntry, probs: np.ndarray, k: int = 5) -> list[dict]:
    k = min(k, len(probs))
    idx = np.argsort(-probs)[:k]
    return [{"class_id": entry.classes[i]["id"], "label": entry.classes[i]["label"], "index": int(i),
             "probability": round(float(probs[i]), 6)} for i in idx]


def uncertainty(probs: np.ndarray, min_conf: float, min_margin: float) -> tuple[bool, str | None]:
    srt = np.sort(probs)[::-1]
    conf = float(srt[0])
    margin = float(srt[0] - srt[1]) if len(srt) > 1 else conf
    if conf < min_conf:
        return True, (f"Top confidence is {conf:.0%}, below the {min_conf:.0%} threshold. The image may show a part the "
                      f"model was not trained on, several parts, or an unclear view.")
    if margin < min_margin:
        return True, (f"The top two classes are only {margin:.0%} apart, so the model cannot separate them reliably.")
    return False, None
