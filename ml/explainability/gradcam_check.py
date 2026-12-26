"""Grad-CAM sanity checks and a figure for the documentation.

For each trained model, computes Grad-CAM for a few held-out test images and
checks that (1) maps are non-empty and normalised, (2) maps for the predicted
class differ from maps for an unrelated class. Writes docs/images/gradcam_grid.jpg.

Usage: python -m ml.explainability.gradcam_check
"""
from __future__ import annotations

import sys
from pathlib import Path

import cv2
import numpy as np
import tensorflow as tf
from PIL import Image, ImageDraw

from ml.common import ARTIFACTS, ROOT, preprocess_batch, read_json, resolve, load_config

CLASSES_TO_SHOW = ["alternator", "brake_caliper", "spark_plug", "radiator", "piston", "side_mirror"]


def cam_for(model, layer, x, idx):
    grad_model = tf.keras.Model(model.inputs, [model.get_layer(layer).output, model.get_layer("gap").output])
    W, b = model.get_layer("predictions").get_weights()
    with tf.GradientTape() as tape:
        conv, pooled = grad_model(x, training=False)
        score = (tf.matmul(pooled, W) + b)[:, idx]
    g = tape.gradient(score, conv)
    cam = tf.nn.relu(tf.reduce_sum(conv * tf.reduce_mean(g, axis=(1, 2))[:, None, None, :], -1))[0].numpy()
    return cam / cam.max() if cam.max() > 0 else cam


def main() -> int:
    cfg = load_config()
    test_dir = resolve(cfg["dataset"]["processed_dir"]) / "test"
    rows, failures = [], []
    model_ids = [d.name for d in sorted(ARTIFACTS.iterdir()) if (d / "model.keras").exists()]
    for mid in model_ids:
        info = read_json(ARTIFACTS / mid / "model_info.json")
        classes = [c["id"] for c in read_json(ARTIFACTS / mid / "class_mapping.json")["classes"]]
        model = tf.keras.models.load_model(ARTIFACTS / mid / "model.keras", compile=False)
        size = info["image_size"]
        tiles = []
        for cls in CLASSES_TO_SHOW:
            f = sorted((test_dir / cls).iterdir())[0]
            img = np.asarray(Image.open(f).convert("RGB").resize((size, size), Image.BILINEAR))
            x = preprocess_batch(img[None], info["preprocessing"])
            probs = model(x, training=False).numpy()[0]
            idx = int(probs.argmax())
            cam = cam_for(model, info["gradcam_layer"], x, idx)
            other = int(np.argsort(probs)[0])
            cam_other = cam_for(model, info["gradcam_layer"], x, other)
            if not (cam.max() > 0.99 and cam.min() >= 0):
                failures.append(f"{mid}/{cls}: map not normalised")
            if np.allclose(cam, cam_other):
                failures.append(f"{mid}/{cls}: class maps identical")
            heat = cv2.applyColorMap((cv2.resize(cam, (224, 224)) * 255).astype(np.uint8), cv2.COLORMAP_TURBO)[..., ::-1]
            base = np.asarray(Image.fromarray(img).resize((224, 224)))
            tile = Image.fromarray((0.55 * base + 0.45 * heat).astype(np.uint8))
            d = ImageDraw.Draw(tile)
            ok = classes[idx] == cls
            d.rectangle([0, 200, 224, 224], fill=(10, 11, 12))
            d.text((6, 206), f"{classes[idx][:22]} {probs[idx]:.0%}", fill=(111, 220, 140) if ok else (255, 138, 61))
            tiles.append(tile)
        rows.append((info["display_name"], tiles))
        print(f"{mid}: ok")
    if rows:
        W = 160 + 224 * len(CLASSES_TO_SHOW)
        grid = Image.new("RGB", (W, 224 * len(rows)), (10, 11, 12))
        d = ImageDraw.Draw(grid)
        for r, (name, tiles) in enumerate(rows):
            d.text((10, r * 224 + 104), name, fill=(232, 235, 238))
            for c, t in enumerate(tiles):
                grid.paste(t, (160 + c * 224, r * 224))
        out = ROOT / "docs" / "images" / "gradcam_grid.jpg"
        out.parent.mkdir(parents=True, exist_ok=True)
        grid.save(out, quality=88)
        print(f"wrote {out}")
    for f in failures:
        print("FAIL", f)
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
