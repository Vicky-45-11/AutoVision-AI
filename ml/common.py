"""Shared helpers for the AutoVision AI training pipeline."""
from __future__ import annotations

import json
import os
import random
from pathlib import Path
from typing import Any

import numpy as np
import yaml

ROOT = Path(__file__).resolve().parents[1]
CONFIG_PATH = ROOT / "ml" / "configs" / "train_config.yaml"
ARTIFACTS = ROOT / "ml" / "artifacts"


def load_config(path: Path | str = CONFIG_PATH) -> dict[str, Any]:
    with open(path, "r", encoding="utf-8") as fh:
        return yaml.safe_load(fh)


def resolve(rel: str) -> Path:
    p = Path(rel)
    return p if p.is_absolute() else ROOT / p


def set_seed(seed: int) -> None:
    os.environ["PYTHONHASHSEED"] = str(seed)
    random.seed(seed)
    np.random.seed(seed)
    try:
        import tensorflow as tf

        tf.keras.utils.set_random_seed(seed)
    except ImportError:  # dataset prep does not need TF
        pass


def write_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(data, fh, indent=2)


def read_json(path: Path) -> Any:
    with open(path, "r", encoding="utf-8") as fh:
        return json.load(fh)


def pretty_label(raw: str) -> str:
    """'BRAKE CALIPER' -> 'Brake Caliper'; fixes the dataset's 'CARBERATOR' typo."""
    fixed = {"CARBERATOR": "CARBURETOR"}.get(raw.upper(), raw)
    return " ".join(w.capitalize() for w in fixed.split())


def slugify(raw: str) -> str:
    return pretty_label(raw).lower().replace(" ", "_")


def preprocess_batch(images_uint8: np.ndarray, mode: str) -> np.ndarray:
    """Model-specific input transform. Input: N x H x W x 3 RGB uint8.

    Kept in sync with backend/app/services/preprocessing.py.
    """
    x = images_uint8.astype("float32")
    if mode == "raw_0_255":  # MobileNetV3 / EfficientNet include their own rescaling
        return x
    if mode == "scale_0_1":
        return x / 255.0
    if mode == "caffe":  # ResNet50: RGB->BGR, subtract ImageNet means
        x = x[..., ::-1]
        return x - np.array([103.939, 116.779, 123.68], dtype="float32")
    raise ValueError(f"unknown preprocessing mode: {mode}")
