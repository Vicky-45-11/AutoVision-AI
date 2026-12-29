"""Calibration and Smart Model Router: real models, real images, numbers checked against the calibration file."""
import json

import numpy as np
import pytest

from app.services.router import UNRELIABLE_MESSAGE, calibrate, reliability, route
from tests.conftest import real_images


@pytest.fixture
def cal(registry):
    p = registry.artifacts_dir / "calibration.json"
    if not p.exists():
        pytest.skip("calibration.json not generated")
    return json.loads(p.read_text())


def test_calibration_was_fitted_on_val_and_reproduces_stored_accuracy(cal):
    assert cal["val_images"] > 0 and cal["test_images"] > 0
    for mid, m in cal["models"].items():
        assert m["matches_stored"], mid
        assert 0.05 < m["temperature"] < 10
        assert 0 < m["reject_threshold"] <= 1


def test_temperature_scaling_preserves_ranking_and_sums_to_one():
    p = np.array([0.7, 0.2, 0.1])
    for t in (0.5, 1.0, 2.0):
        q = calibrate(p, t)
        assert abs(q.sum() - 1) < 1e-9 and list(np.argsort(q)) == list(np.argsort(p))
    assert calibrate(p, 2.0).max() < p.max() < calibrate(p, 0.5).max()


def test_reliability_bands(cal):
    mid = "efficientnet_b0"
    thr = cal["models"][mid]["reject_threshold"]
    hi = reliability(cal, mid, np.array([thr + 0.01, 1 - thr - 0.01]), min_conf=0.55, min_margin=0.15)
    mid_band = reliability(cal, mid, np.array([0.6, 0.4]), min_conf=0.55, min_margin=0.15)
    low = reliability(cal, mid, np.array([0.34, 0.33, 0.33]), min_conf=0.55, min_margin=0.15)
    assert hi.band == "high" and hi.message is None
    assert mid_band.band == "review"
    assert low.band == "unreliable" and low.message.startswith(UNRELIABLE_MESSAGE)


def test_balanced_mode_keeps_confident_first_model(registry, cal, has_models):
    from PIL import Image
    path, label = real_images(1)[0]
    rgb = np.asarray(Image.open(path).convert("RGB"))
    r = route(registry, "balanced", rgb)
    first = r.steps[0]
    thr = next(p["threshold"] for p in cal["router_policies"] if p["first"] == "efficientnet_b0" and p["escalate_to"] == "ensemble")
    assert first["model_id"] == "efficientnet_b0"
    if first["confidence"] >= thr:
        assert r.entry.id == "efficientnet_b0" and len(r.steps) == 1
    else:
        assert r.entry.id == "ensemble" and r.steps[0]["action"] == "escalated"


def test_research_mode_reports_agreement(client, has_models):
    path, label = real_images(1)[0]
    j = client.post("/api/predict", files={"file": (path.name, path.read_bytes(), "image/jpeg")},
                    data={"mode": "research", "save": "false", "explain": "false"}).json()
    assert j["routing"]["mode"] == "research" and j["routing"]["agreement"]["models"] >= 3
    assert sum(j["routing"]["agreement"]["votes"].values()) == j["routing"]["agreement"]["models"]
    assert j["reliability"]["band"] in ("high", "review", "unreliable")


def test_unknown_mode_is_rejected(client, has_models):
    path, _ = real_images(1)[0]
    r = client.post("/api/predict", files={"file": (path.name, path.read_bytes(), "image/jpeg")}, data={"mode": "turbo"})
    assert r.status_code == 422


def test_router_endpoint(client, cal):
    j = client.get("/api/router").json()
    assert j["available"] and "auto" in j["modes"] and j["policies"]
