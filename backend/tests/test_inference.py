import numpy as np
import pytest

from app.services.gradcam import gradcam
from app.services.inference import classify, top_k, uncertainty
from app.services.preprocessing import decode_upload
from conftest import real_images

LIMITS = dict(max_bytes=8_000_000, min_side=32, max_side=8000)


def load(path):
    return decode_upload(path.read_bytes(), "image/jpeg", **LIMITS)


def test_uncertainty_rules():
    assert uncertainty(np.array([0.9, 0.05, 0.05]), 0.55, 0.15) == (False, None)
    low, msg = uncertainty(np.array([0.4, 0.35, 0.25]), 0.55, 0.15)
    assert low and "below" in msg
    low, msg = uncertainty(np.array([0.56, 0.44, 0.0]), 0.55, 0.15)
    assert low and "apart" in msg


@pytest.mark.usefixtures("has_models")
def test_every_model_classifies_real_images(registry):
    # 25 classes x 1 image: enough that a 77%-accurate baseline does not fail by chance
    images = real_images(n_classes=25)
    for entry in registry.entries.values():
        ids = [c["id"] for c in entry.classes]
        correct = 0
        for path, truth in images:
            pred = classify(entry, load(path).rgb)
            assert pred.probs.shape == (len(ids),)
            assert abs(pred.probs.sum() - 1) < 1e-3
            tops = top_k(entry, pred.probs, 5)
            assert [t["probability"] for t in tops] == sorted((t["probability"] for t in tops), reverse=True)
            correct += tops[0]["class_id"] == truth
        # Real models trained on this data should get most held-out samples right.
        assert correct >= 0.6 * len(images), f"{entry.id}: {correct}/{len(images)}"


@pytest.mark.usefixtures("has_models")
def test_model_loaded_once(registry):
    entry = next(iter(registry.entries.values()))
    m1 = entry.keras_model()
    m2 = entry.keras_model()
    assert m1 is m2


@pytest.mark.usefixtures("has_models")
def test_gradcam_for_every_model(registry):
    path, _ = real_images(n_classes=1)[0]
    img = load(path)
    for entry in registry.entries.values():
        pred = classify(entry, img.rgb)
        top = int(pred.probs.argmax())
        cam = gradcam(entry, pred.model_input, img.rgb, top)
        assert cam.cam.shape == (img.height, img.width)
        assert 0.0 <= cam.cam.min() and cam.cam.max() <= 1.0
        assert cam.cam.max() > 0.5, f"{entry.id}: empty Grad-CAM map"
        assert cam.heatmap_rgb.shape == cam.overlay_rgb.shape == (img.height, img.width, 3)
        other = int(np.argsort(pred.probs)[-2])
        cam2 = gradcam(entry, pred.model_input, img.rgb, other)
        assert not np.allclose(cam.cam, cam2.cam), "maps for different classes should differ"
        assert cam.summary["text"]
