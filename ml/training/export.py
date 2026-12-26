"""Re-save a trained model without optimizer state (inference-only export).

Keras 3 stores the optimizer's slot variables in .keras files of compiled
models, which roughly triples the file size. Inference never needs them.

Usage: python -m ml.training.export --model mobilenet_v3
"""
from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np
import tensorflow as tf

from ml.common import ARTIFACTS


def strip_and_save(model: tf.keras.Model, path: Path) -> None:
    """Save, reload uncompiled, clone and save again: the result holds weights only.

    Cloning a still-compiled training model was not enough to drop the
    optimizer variables in Keras 3.16, so the round trip goes through disk.
    """
    tmp = path.with_suffix(".tmp.keras")
    model.save(tmp)
    loaded = tf.keras.models.load_model(tmp, compile=False)
    clean = tf.keras.models.clone_model(loaded)
    clean.set_weights(loaded.get_weights())
    clean.save(tmp)
    tmp.replace(path)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True)
    args = ap.parse_args()
    path = ARTIFACTS / args.model / "model.keras"
    before = path.stat().st_size
    model = tf.keras.models.load_model(path, compile=False)
    x = np.random.default_rng(0).uniform(0, 255, (2, *model.input_shape[1:])).astype("float32")
    ref = model(x, training=False).numpy()
    strip_and_save(model, path)
    again = tf.keras.models.load_model(path, compile=False)
    assert np.allclose(ref, again(x, training=False).numpy(), atol=1e-5), "export changed predictions"
    print(f"{args.model}: {before/1e6:.1f} MB -> {path.stat().st_size/1e6:.1f} MB, outputs identical")


if __name__ == "__main__":
    main()
