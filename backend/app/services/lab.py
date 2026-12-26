"""Robustness Lab, visual similarity search and the Human vs AI challenge."""
from __future__ import annotations

import base64
import json
import secrets
import threading
import time
from functools import lru_cache
from pathlib import Path

import numpy as np

from app.services.inference import classify
from app.services.perturbations import CORRUPTIONS, apply
from app.services.preprocessing import encode_jpeg, resize_rgb


def _jpeg_url(rgb: np.ndarray, side: int = 160) -> str:
    return "data:image/jpeg;base64," + base64.b64encode(encode_jpeg(rgb, max_side=side)).decode("ascii")


def _read(p: Path):
    return json.loads(p.read_text()) if p.exists() else None


# ----------------------------------------------------------------- robustness
def robustness(entry, rgb: np.ndarray, severity: float, corruption_ids: list[str] | None, label_of) -> dict:
    base = resize_rgb(rgb, 224)  # corrupt at the dataset's native resolution
    clean = classify(entry, base)
    c_idx = int(clean.probs.argmax())
    chosen = [c for c in CORRUPTIONS if not corruption_ids or c.id in corruption_ids]
    variants = []
    for c in chosen:
        t = time.perf_counter()
        img = apply(c.id, base, severity)
        pred = classify(entry, img)
        i = int(pred.probs.argmax())
        variants.append({
            "id": c.id, "label": c.label, "description": c.description,
            "predicted_class": entry.classes[i]["id"], "predicted_label": label_of(entry.classes[i]["id"], entry.classes[i]["label"]),
            "confidence": round(float(pred.probs[i]), 6),
            "clean_class_probability": round(float(pred.probs[c_idx]), 6),
            "changed": i != c_idx, "ms": round((time.perf_counter() - t) * 1000, 2), "image": _jpeg_url(img),
        })
    held = sum(not v["changed"] for v in variants)
    return {
        "model_id": entry.id, "model_name": entry.info["display_name"], "severity": severity,
        "clean": {"predicted_class": entry.classes[c_idx]["id"],
                  "predicted_label": label_of(entry.classes[c_idx]["id"], entry.classes[c_idx]["label"]),
                  "confidence": round(float(clean.probs[c_idx]), 6), "image": _jpeg_url(base)},
        "variants": variants, "stable_count": held, "total": len(variants),
    }


def robustness_benchmark(artifacts: Path) -> dict | None:
    return _read(artifacts / "robustness.json")


# ----------------------------------------------------------------- similarity
class SimilarityIndex:
    def __init__(self, artifacts: Path):
        self.dir = artifacts / "similarity"
        self._emb = None
        self._meta = None
        self._lock = threading.Lock()

    @property
    def available(self) -> bool:
        return (self.dir / "embeddings.npy").exists() and (self.dir / "index.json").exists()

    def _load(self):
        if self._emb is None:
            with self._lock:
                if self._emb is None:
                    self._meta = _read(self.dir / "index.json")
                    self._emb = np.load(self.dir / "embeddings.npy").astype(np.float32)
        return self._emb, self._meta

    def search(self, entry, rgb: np.ndarray, k: int, label_of) -> dict:
        import tensorflow as tf

        emb, meta = self._load()
        grad_model, _ = entry.grad_model()
        size = entry.preprocessing["image_size"]
        from app.services.preprocessing import to_model_input

        t = time.perf_counter()
        x = to_model_input(resize_rgb(rgb, size), entry.preprocessing["mode"])
        _, pooled = grad_model(tf.constant(x), training=False)
        q = pooled.numpy()[0]
        q = q / (np.linalg.norm(q) + 1e-12)
        sims = emb @ q
        top = np.argsort(-sims)[:k]
        items = []
        for i in top:
            it = meta["items"][int(i)]
            items.append({"id": int(i), "class_id": it["class_id"], "label": label_of(it["class_id"], it["class_id"]),
                          "similarity": round(float(sims[i]), 4), "thumbnail_url": f"/api/similar/thumb/{int(i)}"})
        labels = [it["class_id"] for it in items]
        majority = max(set(labels), key=labels.count)
        return {"model": meta["model"], "layer": meta["layer"], "split": meta["split"], "indexed_images": int(len(emb)),
                "items": items, "majority_class": majority, "majority_label": label_of(majority, majority),
                "majority_votes": labels.count(majority), "ms": round((time.perf_counter() - t) * 1000, 2)}

    def thumb_path(self, i: int) -> Path | None:
        p = self.dir / "thumbs" / f"{i}.jpg"
        return p if p.exists() else None


# ------------------------------------------------------------------ challenge
class Challenge:
    """Rounds are kept in memory for 30 minutes; the answer never reaches the client before it guesses."""

    def __init__(self, artifacts: Path):
        self.dir = artifacts / "challenge"
        self.artifacts = artifacts
        self.rounds: dict[str, tuple[int, list[str], float]] = {}
        self._lock = threading.Lock()

    @property
    def available(self) -> bool:
        return (self.dir / "manifest.json").exists()

    @lru_cache(maxsize=1)
    def _items(self) -> list[dict]:
        return _read(self.dir / "manifest.json")["items"]

    @lru_cache(maxsize=1)
    def _confusions(self) -> tuple[list[str], np.ndarray] | None:
        cm = _read(self.artifacts / "efficientnet_b0" / "confusion_matrix.json")
        if not cm:
            return None
        m = np.array(cm["matrix"], dtype=float)
        np.fill_diagonal(m, 0)
        return cm["labels"], m + m.T

    def new_round(self, label_of, all_classes: list[str]) -> dict:
        items = self._items()
        idx = secrets.randbelow(len(items))
        truth = items[idx]["class_id"]
        rng = np.random.default_rng(secrets.randbits(32))
        options = [truth]
        conf = self._confusions()
        if conf:  # distractors the model itself finds hardest to tell apart from the true class
            labels, sym = conf
            row = sym[labels.index(truth)]
            for j in np.argsort(-row):
                if row[j] <= 0 or len(options) == 3:
                    break
                options.append(labels[j])
        others = [c for c in all_classes if c not in options]
        while len(options) < 4 and others:
            options.append(others.pop(int(rng.integers(len(others)))))
        rng.shuffle(options)
        rid = secrets.token_urlsafe(12)
        now = time.time()
        with self._lock:
            self.rounds = {k: v for k, v in self.rounds.items() if now - v[2] < 1800}
            self.rounds[rid] = (idx, options, now)
        return {"round_id": rid, "image_url": f"/api/challenge/image/{rid}",
                "options": [{"class_id": o, "label": label_of(o, o)} for o in options], "pool_size": len(items)}

    def image_path(self, rid: str) -> Path | None:
        r = self.rounds.get(rid)
        return self.dir / "images" / f"{r[0]}.jpg" if r else None

    def answer(self, rid: str, choice: str, entry, label_of) -> dict | None:
        with self._lock:
            r = self.rounds.pop(rid, None)
        if not r:
            return None
        idx, options, _ = r
        truth = self._items()[idx]["class_id"]
        from PIL import Image

        with Image.open(self.dir / "images" / f"{idx}.jpg") as im:
            rgb = np.asarray(im.convert("RGB"), dtype=np.uint8)
        pred = classify(entry, rgb)
        i = int(pred.probs.argmax())
        model_choice = entry.classes[i]["id"]
        # The model's pick restricted to the four options shown, for a like-for-like comparison.
        opt_idx = [next(k for k, c in enumerate(entry.classes) if c["id"] == o) for o in options]
        among = options[int(np.argmax(pred.probs[opt_idx]))]
        return {"true_class": truth, "true_label": label_of(truth, truth), "your_choice": choice, "you_correct": choice == truth,
                "model_id": entry.id, "model_name": entry.info["display_name"],
                "model_top1": model_choice, "model_top1_label": label_of(model_choice, model_choice),
                "model_confidence": round(float(pred.probs[i]), 6),
                "model_choice_among_options": among, "model_correct": among == truth,
                "inference_ms": round(pred.inference_ms, 2)}
