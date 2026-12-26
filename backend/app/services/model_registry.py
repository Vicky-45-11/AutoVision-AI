"""Discovers trained model artifacts and loads each Keras model once."""
from __future__ import annotations

import json
import logging
import threading
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import numpy as np

log = logging.getLogger("autovision.models")

KNOWN_MODELS = {
    "custom_cnn": "Custom CNN (baseline)",
    "mobilenet_v3": "MobileNetV3-Large",
    "efficientnet_b0": "EfficientNetB0",
    "resnet50": "ResNet50",
    "ensemble": "Ensemble (probability average)",
}


def _read(path: Path) -> Any:
    with open(path, "r", encoding="utf-8") as fh:
        return json.load(fh)


@dataclass
class ModelEntry:
    id: str
    dir: Path
    info: dict
    classes: list[dict]
    preprocessing: dict
    metrics: dict | None
    _model: Any = None
    _grad_model: Any = None
    _dense: Any = None
    _lock: threading.Lock = field(default_factory=threading.Lock)

    @property
    def available(self) -> bool:
        return (self.dir / "model.keras").exists()

    def keras_model(self):
        if self._model is None:
            with self._lock:
                if self._model is None:
                    import tensorflow as tf

                    t = time.perf_counter()
                    model = tf.keras.models.load_model(self.dir / "model.keras", compile=False)
                    size = self.preprocessing["image_size"]
                    model(np.zeros((1, size, size, 3), dtype="float32"), training=False)  # warm-up
                    layer = model.get_layer(self.info["gradcam_layer"])
                    # Grad-CAM uses pre-softmax class scores: softmax saturates
                    # and would flatten the gradients of confident predictions.
                    self._grad_model = tf.keras.Model(model.inputs, [layer.output, model.get_layer("gap").output])
                    self._dense = model.get_layer("predictions").get_weights()
                    self._model = model
                    log.info("model loaded", extra={"extra_fields": {"model": self.id, "ms": round((time.perf_counter() - t) * 1000)}})
        return self._model

    def grad_model(self):
        self.keras_model()
        return self._grad_model, self._dense

    @property
    def loaded(self) -> bool:
        return self._model is not None


@dataclass
class EnsembleEntry:
    """Averages the softmax outputs of several trained models.

    Membership comes from ml/artifacts/ensemble/metrics.json (chosen on the
    validation split by ml/evaluation/ensemble.py). Grad-CAM is computed on the
    strongest member, which the response names.
    """
    id: str
    dir: Path
    members: list[ModelEntry]
    explainer: ModelEntry
    metrics: dict

    @property
    def classes(self) -> list[dict]:
        return self.explainer.classes

    @property
    def preprocessing(self) -> dict:
        return self.explainer.preprocessing

    @property
    def info(self) -> dict:
        names = " + ".join(m.info["display_name"] for m in self.members)
        return {"id": self.id, "display_name": f"Ensemble ({names})", "version": self.explainer.info["version"],
                "image_size": self.explainer.info["image_size"],
                "params_total": sum(m.info["params_total"] for m in self.members),
                "gradcam_layer": f"{self.explainer.info['gradcam_layer']} ({self.explainer.info['display_name']})",
                "members": [m.id for m in self.members]}

    available = True

    @property
    def loaded(self) -> bool:
        return all(m.loaded for m in self.members)

    def keras_model(self):
        for m in self.members:
            m.keras_model()
        return None

    def grad_model(self):
        return self.explainer.grad_model()


class ModelRegistry:
    def __init__(self, artifacts_dir: Path):
        self.artifacts_dir = artifacts_dir
        self.entries: dict[str, ModelEntry] = {}
        self.default_model: str | None = None
        self.refresh()

    def refresh(self) -> None:
        entries = {}
        for mid in KNOWN_MODELS:
            d = self.artifacts_dir / mid
            needed = ["model.keras", "model_info.json", "class_mapping.json", "preprocessing.json"]
            if not all((d / n).exists() for n in needed):
                continue
            metrics = _read(d / "metrics.json") if (d / "metrics.json").exists() else None
            entries[mid] = ModelEntry(id=mid, dir=d, info=_read(d / "model_info.json"),
                                      classes=_read(d / "class_mapping.json")["classes"],
                                      preprocessing=_read(d / "preprocessing.json"), metrics=metrics)
        ens = self.artifacts_dir / "ensemble" / "metrics.json"
        if ens.exists():
            m = _read(ens)
            members = [entries[i] for i in m.get("members", []) if i in entries]
            if len(members) == len(m.get("members", [])) >= 2:
                explainer = max(members, key=lambda e: (e.metrics or {}).get("macro_f1", 0))
                entries["ensemble"] = EnsembleEntry(id="ensemble", dir=ens.parent, members=members, explainer=explainer, metrics=m)
        self.entries = entries
        reg = self.artifacts_dir / "registry.json"
        default = _read(reg).get("default_model") if reg.exists() else None
        if default not in entries:
            evaluated = [e for e in entries.values() if e.metrics and e.id != "ensemble"]
            default = max(evaluated, key=lambda e: e.metrics["macro_f1"]).id if evaluated else next(iter(entries), None)
        self.default_model = default

    def get(self, model_id: str | None) -> ModelEntry:
        mid = model_id or self.default_model
        if not mid or mid not in self.entries:
            raise KeyError(model_id or "default")
        return self.entries[mid]

    def class_union(self) -> list[dict]:
        seen: dict[str, dict] = {}
        for e in self.entries.values():
            for c in e.classes:
                seen.setdefault(c["id"], c)
        return [seen[k] for k in sorted(seen)]
