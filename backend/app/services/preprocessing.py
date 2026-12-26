"""Upload validation and model input preparation."""
from __future__ import annotations

import io
from dataclasses import dataclass

import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError

ALLOWED_FORMATS = {"JPEG": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp"}
ALLOWED_MIME = set(ALLOWED_FORMATS.values()) | {"image/jpg"}

# Refuse decompression bombs early (PIL raises above this many pixels).
Image.MAX_IMAGE_PIXELS = 64_000_000


class ImageValidationError(ValueError):
    """Raised for uploads that are not acceptable images."""


@dataclass
class DecodedImage:
    rgb: np.ndarray        # H x W x 3 uint8, EXIF-rotated, metadata stripped
    width: int
    height: int
    format: str
    size_bytes: int


def decode_upload(data: bytes, declared_mime: str | None, *, max_bytes: int, min_side: int, max_side: int) -> DecodedImage:
    if not data:
        raise ImageValidationError("The uploaded file is empty.")
    if len(data) > max_bytes:
        raise ImageValidationError(f"File is {len(data)/1e6:.1f} MB; the limit is {max_bytes/1e6:.0f} MB.")
    if declared_mime and declared_mime.lower() not in ALLOWED_MIME:
        raise ImageValidationError(f"Unsupported file type '{declared_mime}'. Use JPG, PNG or WEBP.")
    try:
        with Image.open(io.BytesIO(data)) as probe:
            fmt = probe.format
            probe.verify()
        if fmt not in ALLOWED_FORMATS:
            raise ImageValidationError(f"Unsupported image format '{fmt}'. Use JPG, PNG or WEBP.")
        with Image.open(io.BytesIO(data)) as im:
            im = ImageOps.exif_transpose(im)  # honour camera orientation
            if im.mode in ("RGBA", "LA", "P"):
                im = im.convert("RGBA")
                bg = Image.new("RGBA", im.size, (255, 255, 255, 255))
                im = Image.alpha_composite(bg, im)
            # Converting to a bare RGB array drops EXIF/GPS and other metadata.
            rgb = np.asarray(im.convert("RGB"), dtype=np.uint8).copy()
    except ImageValidationError:
        raise
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError, SyntaxError) as exc:
        raise ImageValidationError("The file could not be decoded as an image.") from exc
    h, w = rgb.shape[:2]
    if min(h, w) < min_side:
        raise ImageValidationError(f"Image is {w}x{h}px; each side must be at least {min_side}px.")
    if max(h, w) > max_side:
        raise ImageValidationError(f"Image is {w}x{h}px; each side must be at most {max_side}px.")
    return DecodedImage(rgb=rgb, width=w, height=h, format=fmt, size_bytes=len(data))


def resize_rgb(rgb: np.ndarray, size: int) -> np.ndarray:
    """Plain bilinear resize to size x size, matching the training pipeline."""
    im = Image.fromarray(rgb)
    if im.size != (size, size):
        im = im.resize((size, size), Image.BILINEAR)
    return np.asarray(im, dtype=np.uint8)


def to_model_input(rgb_resized: np.ndarray, mode: str) -> np.ndarray:
    """Same transform as ml/common.py::preprocess_batch, for one image."""
    x = rgb_resized.astype("float32")[None, ...]
    if mode == "raw_0_255":
        return x
    if mode == "scale_0_1":
        return x / 255.0
    if mode == "caffe":
        x = x[..., ::-1]
        return x - np.array([103.939, 116.779, 123.68], dtype="float32")
    raise ValueError(f"unknown preprocessing mode {mode}")


def encode_png(rgb: np.ndarray) -> bytes:
    buf = io.BytesIO()
    Image.fromarray(rgb).save(buf, format="PNG")
    return buf.getvalue()


def encode_jpeg(rgb: np.ndarray, quality: int = 85, max_side: int | None = None) -> bytes:
    im = Image.fromarray(rgb)
    if max_side:
        im.thumbnail((max_side, max_side), Image.BILINEAR)
    buf = io.BytesIO()
    im.save(buf, format="JPEG", quality=quality)
    return buf.getvalue()
