"""Multi-View Consensus: quality measurement, aggregation arithmetic (hand-set inputs), and the real endpoint."""
import numpy as np
import pytest

from app.services.consensus import MAX_VIEWS, aggregate, quality
from tests.conftest import real_images

IDS = ["a", "b"]


def _view(i, probs, usable=True, weight=1.0):
    q = {"usable": usable, "weight": weight if usable else 0.0, "flags": [] if usable else ["blurry"]}
    return {"index": i, "filename": f"v{i}.jpg", "probs": np.array(probs) if probs is not None else None, "quality": q, "error": None}


def test_flat_grey_image_is_blurry_and_unusable():
    out = quality(np.full((64, 64, 3), 128, dtype=np.uint8))
    assert "blurry" in out["flags"] and "low_contrast" in out["flags"] and out["usable"] is False and out["weight"] == 0.0


def test_textured_mid_grey_image_is_usable_at_full_weight():
    y, x = np.indices((128, 128))
    pattern = (((x // 8) + (y // 8)) % 2 * 200 + 27).astype(np.uint8)
    out = quality(np.stack([pattern] * 3, axis=-1))
    assert out["usable"] is True and out["weight"] == 1.0 and out["sharpness"] > 50


def test_weighted_average_is_exactly_the_documented_formula():
    views = [_view(0, [0.9, 0.1], weight=1.0), _view(1, [0.2, 0.8], weight=0.5)]
    out = aggregate(views, IDS, "efficientnet_b0", None)
    assert out["status"] == "conflicting" and out["answer_withheld"] is True
    assert out["combined"]["probability"] == pytest.approx(2 / 3, abs=1e-6)
    assert out["combined"]["class_id"] == "a"
    assert out["agreement"] == 0.5
    assert [c["index"] for c in out["conflicting_views"]] == [1]
    assert out["combined"]["reliability"]["band"] == "unreliable"
    assert out["suggest_another_angle"] is True


def test_agreeing_but_close_classes_are_not_reliable():
    views = [_view(0, [0.52, 0.48]), _view(1, [0.51, 0.49])]
    out = aggregate(views, IDS, "efficientnet_b0", None)
    assert out["status"] == "consensus" and out["answer_withheld"] is False
    assert out["combined"]["reliability"]["band"] == "unreliable"


def test_unusable_view_is_kept_but_never_combined():
    views = [_view(0, [0.9, 0.1]), _view(1, [0.1, 0.9], usable=False)]
    out = aggregate(views, IDS, "efficientnet_b0", None)
    assert out["views_usable"] == 1 and out["status"] == "single_view"
    assert out["combined"]["class_id"] == "a" and out["suggest_another_angle"] is True


def test_no_usable_view_gives_no_answer():
    out = aggregate([_view(0, None, usable=False)], IDS, "efficientnet_b0", None)
    assert out["status"] == "none" and out["combined"] is None and out["suggest_another_angle"] is True


def test_agreeing_views_need_no_extra_angle_when_confident():
    views = [_view(0, [0.97, 0.03]), _view(1, [0.95, 0.05])]
    out = aggregate(views, IDS, "efficientnet_b0", None)
    assert out["agreement"] == 1.0 and out["conflicting_views"] == []


@pytest.mark.usefixtures("has_models")
def test_endpoint_returns_per_view_results_and_rejects_bad_files(client):
    photos = real_images(2, 1)  # two classes, one photo each: the processed split locally, the bundled samples on CI
    assert len(photos) == 2
    files = [("files", (p.name, p.read_bytes(), "image/jpeg")) for p, _ in photos]
    files.append(("files", ("notes.txt", b"not an image", "text/plain")))
    r = client.post("/api/consensus", files=files, data={"model_id": "efficientnet_b0"})
    assert r.status_code == 200, r.text
    body = r.json()
    n = len(photos) + 1
    assert body["views_received"] == n and len(body["per_view"]) == n
    assert body["per_view"][-1]["error"] is not None
    assert body["status"] in ("consensus", "conflicting", "single_view", "none")  # two different classes: conflicting
    if body["combined"]:
        assert 0 < body["combined"]["probability"] <= 1


def test_endpoint_limit_is_enforced(client):
    files = [("files", (f"{i}.jpg", b"x", "image/jpeg")) for i in range(MAX_VIEWS + 1)]
    assert client.post("/api/consensus", files=files).status_code == 422
