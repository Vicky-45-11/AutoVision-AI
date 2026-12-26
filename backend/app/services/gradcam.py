"""Gradient-weighted Class Activation Mapping (Selvaraju et al., 2017).

For class c with pre-softmax score y_c and feature maps A^k of a chosen
convolutional layer:  alpha_k = mean_ij(d y_c / d A^k_ij),
L = ReLU(sum_k alpha_k A^k).  L is upsampled to the input size.
"""
from __future__ import annotations

import time
from dataclasses import dataclass

import cv2
import numpy as np

from app.services.model_registry import ModelEntry


@dataclass
class GradCamResult:
    cam: np.ndarray            # H x W float32 in [0, 1], at original image size
    heatmap_rgb: np.ndarray    # H x W x 3 uint8 colour map
    overlay_rgb: np.ndarray    # H x W x 3 uint8 blended with the image
    class_index: int
    layer: str
    ms: float
    summary: dict


def compute_cam(entry: ModelEntry, model_input: np.ndarray, class_index: int) -> np.ndarray:
    import tensorflow as tf

    grad_model, (W, b) = entry.grad_model()
    x = tf.constant(model_input)
    with tf.GradientTape() as tape:
        conv_out, pooled = grad_model(x, training=False)
        tape.watch(conv_out)
        logits = tf.matmul(pooled, tf.constant(W)) + tf.constant(b)
        score = logits[:, class_index]
    grads = tape.gradient(score, conv_out)
    weights = tf.reduce_mean(grads, axis=(1, 2))                    # 1 x K
    cam = tf.nn.relu(tf.reduce_sum(conv_out * weights[:, None, None, :], axis=-1))[0].numpy()
    peak = float(cam.max())
    return (cam / peak).astype("float32") if peak > 0 else np.zeros_like(cam, dtype="float32")


def describe(cam: np.ndarray) -> dict:
    """Plain description of where the activation sits, from the map itself."""
    h, w = cam.shape
    hot = cam >= 0.5
    area = float(hot.mean())
    if not hot.any():
        return {"hot_area_fraction": 0.0, "region": None, "bbox": None, "text": "No region stood out for this class."}
    ys, xs = np.nonzero(hot)
    weights = cam[hot]
    cy, cx = float(np.average(ys, weights=weights)) / h, float(np.average(xs, weights=weights)) / w
    vert = "upper" if cy < 0.36 else "lower" if cy > 0.64 else "middle"
    horiz = "left" if cx < 0.36 else "right" if cx > 0.64 else "centre"
    region = "centre" if (vert, horiz) == ("middle", "centre") else f"{vert} {horiz}".replace("middle ", "")
    bbox = [int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())]
    spread = "a compact area" if area < 0.15 else "a broad area" if area > 0.4 else "a moderate area"
    text = (f"The strongest evidence for this class sits in the {region} of the image and covers {spread} "
            f"({area:.0%} of the frame at 50% activation or more).")
    return {"hot_area_fraction": round(area, 4), "region": region, "centroid": [round(cx, 3), round(cy, 3)], "bbox": bbox, "text": text}


def gradcam(entry: ModelEntry, model_input: np.ndarray, original_rgb: np.ndarray, class_index: int, alpha: float = 0.45) -> GradCamResult:
    t = time.perf_counter()
    cam_small = compute_cam(entry, model_input, class_index)
    h, w = original_rgb.shape[:2]
    cam = cv2.resize(cam_small, (w, h), interpolation=cv2.INTER_CUBIC)
    cam = np.clip(cam, 0.0, 1.0)
    heat_bgr = cv2.applyColorMap((cam * 255).astype(np.uint8), cv2.COLORMAP_TURBO)
    heat = cv2.cvtColor(heat_bgr, cv2.COLOR_BGR2RGB)
    overlay = cv2.addWeighted(original_rgb, 1 - alpha, heat, alpha, 0)
    return GradCamResult(cam=cam, heatmap_rgb=heat, overlay_rgb=overlay, class_index=class_index,
                         layer=entry.info["gradcam_layer"], ms=(time.perf_counter() - t) * 1000, summary=describe(cam))
