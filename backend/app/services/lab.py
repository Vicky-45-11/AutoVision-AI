"""Robustness Lab, visual similarity search and the Human vs AI challenge."""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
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

    def embed(self, entry, rgb: np.ndarray) -> np.ndarray:
        """L2-normalised global-average-pool features of EfficientNetB0, the same space as the index."""
        import tensorflow as tf

        from app.services.preprocessing import to_model_input

        grad_model, _ = entry.grad_model()
        x = to_model_input(resize_rgb(rgb, entry.preprocessing["image_size"]), entry.preprocessing["mode"])
        _, pooled = grad_model(tf.constant(x), training=False)
        q = pooled.numpy()[0].astype(np.float32)
        return q / (np.linalg.norm(q) + 1e-12)

    @lru_cache(maxsize=1)
    def prototypes(self) -> tuple[list[str], np.ndarray, np.ndarray]:
        """Mean training embedding per class (re-normalised), and each indexed image's best match among them."""
        emb, meta = self._load()
        ids = np.array([it["class_id"] for it in meta["items"]])
        classes = sorted(set(ids.tolist()), key=lambda c: next(it["class_index"] for it in meta["items"] if it["class_id"] == c))
        protos = np.stack([emb[ids == c].mean(axis=0) for c in classes]).astype(np.float32)
        protos /= np.linalg.norm(protos, axis=1, keepdims=True) + 1e-12
        best_known = (emb @ protos.T).max(axis=1)
        return classes, protos, best_known

    def false_matches(self, proto: np.ndarray, label_of) -> dict:
        """How many indexed training images (none of which are the new part) the custom prototype would steal."""
        emb, meta = self._load()
        _, _, best_known = self.prototypes()
        p = proto.astype(np.float32)
        p /= np.linalg.norm(p) + 1e-12
        hit = (emb @ p) > best_known
        counts: dict[str, int] = {}
        for i in np.flatnonzero(hit):
            c = meta["items"][int(i)]["class_id"]
            counts[c] = counts.get(c, 0) + 1
        worst = sorted(counts.items(), key=lambda kv: -kv[1])[:5]
        return {"indexed_images": int(len(emb)), "false_matches": int(hit.sum()), "rate": round(float(hit.mean()), 6),
                "by_class": [{"class_id": c, "label": label_of(c, c), "count": n} for c, n in worst]}

    def search(self, entry, rgb: np.ndarray, k: int, label_of) -> dict:
        emb, meta = self._load()
        t = time.perf_counter()
        q = self.embed(entry, rgb)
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
def passport(artifacts: Path, model_id: str, class_id: str, label_of) -> dict | None:
    """Test-set facts for one class from a model's saved evaluation: its per-class scores and the classes it is
    most often mixed up with (both directions of the confusion matrix)."""
    d = artifacts / model_id
    cm, rep = _read(d / "confusion_matrix.json"), _read(d / "classification_report.json")
    if not cm or class_id not in cm["labels"]:
        return None
    i = cm["labels"].index(class_id)
    m = np.array(cm["matrix"], dtype=int)
    as_other, from_other = m[i].copy(), m[:, i].copy()  # true class -> predicted other; other -> predicted this
    as_other[i] = from_other[i] = 0
    both = as_other + from_other
    looks = [{"class_id": cm["labels"][j], "label": label_of(cm["labels"][j], cm["labels"][j]), "count": int(both[j]),
              "this_as_that": int(as_other[j]), "that_as_this": int(from_other[j])} for j in np.argsort(-both)[:3] if both[j] > 0]
    r = (rep or {}).get(class_id) or {}
    support = int(m[i].sum())
    return {"model_id": model_id, "class_id": class_id, "label": label_of(class_id, class_id), "test_images": support,
            "test_correct": int(m[i, i]), "precision": r.get("precision"), "recall": r.get("recall"), "f1": r.get("f1-score"),
            "lookalikes": looks, "total_test_images": int(m.sum())}


class Challenge:
    """Each round is a sealed token: the image index, the four options and the start time, encrypted and signed.

    Any server instance can open it, so the game works on serverless hosts (Vercel) where the round request and
    the answer request usually reach different instances and in-memory state is lost. The true answer is never
    readable by the client before it guesses. Set AUTOVISION_CHALLENGE_SECRET in production so the key is private;
    without it a fixed development key is used. Rounds expire after 30 minutes, and each instance also remembers
    the rounds it has answered so a token cannot be replayed on it.
    """

    TTL = 1800

    def __init__(self, artifacts: Path, secret: str | None = None):
        self.dir = artifacts / "challenge"
        self.artifacts = artifacts
        key = secret or os.getenv("AUTOVISION_CHALLENGE_SECRET") or "autovision-dev-challenge-key"
        self._key = hashlib.sha256(key.encode()).digest()
        self._used: dict[str, float] = {}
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

    # -- sealed round tokens (stdlib only: SHA-256 keystream + HMAC-SHA256 tag)
    def _stream(self, nonce: bytes, n: int) -> bytes:
        out = b"".join(hashlib.sha256(self._key + nonce + i.to_bytes(4, "big")).digest() for i in range(n // 32 + 1))
        return out[:n]

    def _seal(self, payload: dict) -> str:
        raw = json.dumps(payload, separators=(",", ":")).encode()
        nonce = secrets.token_bytes(12)
        ct = bytes(a ^ b for a, b in zip(raw, self._stream(nonce, len(raw))))
        tag = hmac.new(self._key, nonce + ct, hashlib.sha256).digest()[:16]
        return base64.urlsafe_b64encode(nonce + tag + ct).decode().rstrip("=")

    def _open(self, rid: str) -> tuple[int, list[str], float] | None:
        try:
            blob = base64.urlsafe_b64decode(rid + "=" * (-len(rid) % 4))
        except (ValueError, TypeError):
            return None
        if len(blob) < 29:
            return None
        nonce, tag, ct = blob[:12], blob[12:28], blob[28:]
        if not hmac.compare_digest(tag, hmac.new(self._key, nonce + ct, hashlib.sha256).digest()[:16]):
            return None
        try:
            p = json.loads(bytes(a ^ b for a, b in zip(ct, self._stream(nonce, len(ct)))))
            idx, options, started = int(p["i"]), [str(o) for o in p["o"]], float(p["t"])
        except (ValueError, KeyError, TypeError):
            return None
        if not 0 <= idx < len(self._items()) or time.time() - started > self.TTL:
            return None
        with self._lock:
            if rid in self._used:
                return None
        return idx, options, started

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
        rid = self._seal({"i": idx, "o": [str(o) for o in options], "t": round(time.time(), 1)})
        return {"round_id": rid, "image_url": f"/api/challenge/image/{rid}",
                "options": [{"class_id": o, "label": label_of(o, o)} for o in options], "pool_size": len(items)}

    def image_path(self, rid: str) -> Path | None:
        r = self._open(rid)
        return self.dir / "images" / f"{r[0]}.jpg" if r else None

    def answer(self, rid: str, choice: str, entry, label_of) -> dict | None:
        r = self._open(rid)
        if not r:
            return None
        now = time.time()
        with self._lock:
            if rid in self._used:
                return None
            self._used = {k: t for k, t in self._used.items() if now - t < self.TTL}
            self._used[rid] = now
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
