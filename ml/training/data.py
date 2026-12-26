"""Load the processed dataset into memory and build tf.data pipelines."""
from __future__ import annotations

from pathlib import Path

import numpy as np
import tensorflow as tf
from PIL import Image

from ml.common import preprocess_batch


def load_split(processed_dir: Path, split: str, classes: list[str], size: int) -> tuple[np.ndarray, np.ndarray]:
    xs, ys = [], []
    for idx, cls in enumerate(classes):
        for f in sorted((processed_dir / split / cls).iterdir()):
            with Image.open(f) as im:
                im = im.convert("RGB")
                if im.size != (size, size):
                    im = im.resize((size, size), Image.BILINEAR)
                xs.append(np.asarray(im, dtype=np.uint8))
            ys.append(idx)
    return np.stack(xs), np.array(ys, dtype=np.int32)


def augmenter(aug_cfg: dict) -> tf.keras.Sequential:
    L = tf.keras.layers
    return tf.keras.Sequential(
        [
            L.RandomFlip(aug_cfg["flip"]),
            L.RandomRotation(aug_cfg["rotation"], fill_mode="reflect"),
            L.RandomZoom(aug_cfg["zoom"], fill_mode="reflect"),
            L.RandomTranslation(aug_cfg["translation"], aug_cfg["translation"], fill_mode="reflect"),
            L.RandomContrast(aug_cfg["contrast"]),
        ],
        name="augmentation",
    )


def make_dataset(x: np.ndarray, y: np.ndarray, mode: str, batch: int, augment: tf.keras.Sequential | None = None,
                 shuffle: bool = False, seed: int = 42) -> tf.data.Dataset:
    ds = tf.data.Dataset.from_tensor_slices((x, y))
    if shuffle:
        ds = ds.shuffle(len(x), seed=seed, reshuffle_each_iteration=True)
    ds = ds.batch(batch)

    def _map(img, label):
        img = tf.cast(img, tf.float32)
        if augment is not None:
            img = augment(img, training=True)
            img = tf.clip_by_value(img, 0.0, 255.0)
        img = tf.numpy_function(lambda a: preprocess_batch(a, mode), [img], tf.float32)
        img.set_shape([None, x.shape[1], x.shape[2], 3])
        return img, label

    return ds.map(_map, num_parallel_calls=tf.data.AUTOTUNE).prefetch(tf.data.AUTOTUNE)
