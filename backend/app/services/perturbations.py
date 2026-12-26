"""Deterministic image corruptions for the Robustness Lab.

Each corruption takes an H x W x 3 uint8 image and a severity in [0, 1] and
returns a new uint8 image of the same size. The same functions are used by the
API (one image, live) and by ml/evaluation/robustness.py (whole test split), so
the accuracy numbers shown next to the live results come from identical code.
"""
from __future__ import annotations

import io
from dataclasses import dataclass
from typing import Callable

import numpy as np
from PIL import Image, ImageFilter


def _blur(img: np.ndarray, s: float) -> np.ndarray:
    radius = 0.5 + 5.5 * s
    return np.asarray(Image.fromarray(img).filter(ImageFilter.GaussianBlur(radius)), dtype=np.uint8)


def _noise(img: np.ndarray, s: float) -> np.ndarray:
    rng = np.random.default_rng(1234)  # fixed seed: same image + severity -> same result
    sigma = 6 + 64 * s
    out = img.astype(np.int16) + rng.normal(0, sigma, img.shape).astype(np.int16)
    return np.clip(out, 0, 255).astype(np.uint8)


def _dark(img: np.ndarray, s: float) -> np.ndarray:
    factor = 1.0 - 0.85 * s
    return np.clip(img.astype(np.float32) * factor, 0, 255).astype(np.uint8)


def _bright(img: np.ndarray, s: float) -> np.ndarray:
    add = 30 + 150 * s
    return np.clip(img.astype(np.float32) + add, 0, 255).astype(np.uint8)


def _contrast(img: np.ndarray, s: float) -> np.ndarray:
    factor = 1.0 - 0.85 * s
    mean = img.reshape(-1, 3).mean(0)
    return np.clip((img.astype(np.float32) - mean) * factor + mean, 0, 255).astype(np.uint8)


def _rotate(img: np.ndarray, s: float) -> np.ndarray:
    angle = 10 + 80 * s
    im = Image.fromarray(img)
    return np.asarray(im.rotate(angle, resample=Image.BILINEAR, fillcolor=(0, 0, 0)), dtype=np.uint8)


def _occlude(img: np.ndarray, s: float) -> np.ndarray:
    h, w = img.shape[:2]
    frac = 0.15 + 0.45 * s  # side of the grey square as a fraction of the image side
    sh, sw = int(h * frac), int(w * frac)
    y0, x0 = (h - sh) // 2, (w - sw) // 2
    out = img.copy()
    out[y0:y0 + sh, x0:x0 + sw] = 128
    return out


def _jpeg(img: np.ndarray, s: float) -> np.ndarray:
    quality = int(round(40 - 37 * s))  # 40 .. 3
    buf = io.BytesIO()
    Image.fromarray(img).save(buf, format="JPEG", quality=max(2, quality))
    with Image.open(io.BytesIO(buf.getvalue())) as im:
        return np.asarray(im.convert("RGB"), dtype=np.uint8)


def _pixelate(img: np.ndarray, s: float) -> np.ndarray:
    h, w = img.shape[:2]
    side = max(6, int(round(min(h, w) * (0.5 - 0.44 * s))))
    small = Image.fromarray(img).resize((side, side), Image.BILINEAR)
    return np.asarray(small.resize((w, h), Image.NEAREST), dtype=np.uint8)


def _mirror(img: np.ndarray, s: float) -> np.ndarray:  # severity unused: a flip is a flip
    return img[:, ::-1].copy()


@dataclass(frozen=True)
class Corruption:
    id: str
    label: str
    description: str
    fn: Callable[[np.ndarray, float], np.ndarray]


CORRUPTIONS: list[Corruption] = [
    Corruption("blur", "Motion / focus blur", "Gaussian blur, radius 0.5 to 6 px", _blur),
    Corruption("noise", "Sensor noise", "Gaussian noise, sigma 6 to 70 levels", _noise),
    Corruption("dark", "Low light", "Brightness scaled down by up to 85%", _dark),
    Corruption("bright", "Overexposure", "Up to +180 added to every channel", _bright),
    Corruption("contrast", "Low contrast", "Contrast reduced by up to 85%", _contrast),
    Corruption("rotate", "Rotation", "Rotated 10 to 90 degrees, black corners", _rotate),
    Corruption("occlude", "Occlusion", "Grey square covering 2% to 36% of the image", _occlude),
    Corruption("jpeg", "JPEG compression", "Re-encoded at quality 40 down to 3", _jpeg),
    Corruption("pixelate", "Low resolution", "Downsampled to 50% .. 6% of the side", _pixelate),
    Corruption("mirror", "Mirror", "Horizontal flip (severity ignored)", _mirror),
]
BY_ID = {c.id: c for c in CORRUPTIONS}


def apply(corruption_id: str, img: np.ndarray, severity: float) -> np.ndarray:
    if corruption_id not in BY_ID:
        raise KeyError(corruption_id)
    s = float(min(1.0, max(0.0, severity)))
    return BY_ID[corruption_id].fn(img, s)
