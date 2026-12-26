import io

import numpy as np
import pytest
from PIL import Image

from app.services.preprocessing import ImageValidationError, decode_upload, resize_rgb, to_model_input

LIMITS = dict(max_bytes=2_000_000, min_side=32, max_side=4000)


def encode(img: Image.Image, fmt: str, **kw) -> bytes:
    buf = io.BytesIO()
    img.save(buf, format=fmt, **kw)
    return buf.getvalue()


@pytest.mark.parametrize("fmt,mime", [("JPEG", "image/jpeg"), ("PNG", "image/png"), ("WEBP", "image/webp")])
def test_accepts_supported_formats(fmt, mime):
    img = Image.new("RGB", (120, 80), (200, 10, 10))
    d = decode_upload(encode(img, fmt), mime, **LIMITS)
    assert d.rgb.shape == (80, 120, 3) and d.rgb.dtype == np.uint8
    assert d.format == fmt


def test_rejects_non_image_bytes():
    with pytest.raises(ImageValidationError, match="could not be decoded"):
        decode_upload(b"definitely not an image", "image/jpeg", **LIMITS)


def test_rejects_disallowed_mime():
    with pytest.raises(ImageValidationError, match="Unsupported file type"):
        decode_upload(encode(Image.new("RGB", (64, 64)), "PNG"), "application/pdf", **LIMITS)


def test_rejects_disallowed_real_format_even_with_image_mime():
    with pytest.raises(ImageValidationError, match="Unsupported image format"):
        decode_upload(encode(Image.new("RGB", (64, 64)), "GIF"), "image/jpeg", **LIMITS)


def test_rejects_empty_and_oversize():
    with pytest.raises(ImageValidationError, match="empty"):
        decode_upload(b"", "image/png", **LIMITS)
    with pytest.raises(ImageValidationError, match="limit"):
        decode_upload(b"x" * 2_000_001, "image/png", **LIMITS)


def test_dimension_limits():
    with pytest.raises(ImageValidationError, match="at least"):
        decode_upload(encode(Image.new("RGB", (20, 200)), "PNG"), "image/png", **LIMITS)
    with pytest.raises(ImageValidationError, match="at most"):
        decode_upload(encode(Image.new("RGB", (4100, 40)), "PNG"), "image/png", **LIMITS)


def test_exif_orientation_applied_and_metadata_dropped():
    img = Image.new("RGB", (100, 50), (0, 0, 255))
    exif = Image.Exif()
    exif[0x0112] = 6  # rotate 90° CW on display
    exif[0x010F] = "SecretCam"
    d = decode_upload(encode(img, "JPEG", exif=exif.tobytes()), "image/jpeg", **LIMITS)
    assert (d.width, d.height) == (50, 100)
    assert isinstance(d.rgb, np.ndarray)  # bare pixels: no EXIF travels further


def test_alpha_composited_on_white():
    img = Image.new("RGBA", (40, 40), (0, 0, 0, 0))
    d = decode_upload(encode(img, "PNG"), "image/png", **LIMITS)
    assert d.rgb.min() == 255


def test_model_input_modes():
    rgb = np.full((10, 10, 3), 255, np.uint8)
    r = resize_rgb(rgb, 224)
    assert r.shape == (224, 224, 3)
    assert to_model_input(r, "raw_0_255").max() == 255
    assert to_model_input(r, "scale_0_1").max() == 1.0
    caffe = to_model_input(r, "caffe")
    assert np.allclose(caffe[0, 0, 0], [255 - 103.939, 255 - 116.779, 255 - 123.68])
    with pytest.raises(ValueError):
        to_model_input(r, "nope")
