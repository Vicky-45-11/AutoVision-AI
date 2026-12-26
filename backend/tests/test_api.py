import io
import json

import pytest
from PIL import Image

from conftest import real_images


def jpg(path=None):
    if path is None:
        path = real_images(n_classes=1)[0][0]
    return path.read_bytes()


def test_health(client):
    r = client.get("/health")
    assert r.status_code == 200 and r.json()["status"] == "ok"


def test_models_lists_all_known(client):
    data = client.get("/api/models").json()
    assert {m["id"] for m in data} == {"custom_cnn", "mobilenet_v3", "efficientnet_b0", "resnet50", "ensemble"}
    for m in data:
        if m["available"]:
            assert m["num_classes"] > 1 and m["gradcam_layer"]


def test_components_match_trained_classes(client, registry):
    data = client.get("/api/components").json()
    supported = {c["id"] for c in data["components"] if c["supported"]}
    assert supported == {c["id"] for c in registry.class_union()}


@pytest.mark.usefixtures("has_models")
def test_predict_real_image(client):
    path, truth = real_images(n_classes=1)[0]
    r = client.post("/api/predict", files={"file": ("part.jpg", path.read_bytes(), "image/jpeg")})
    assert r.status_code == 200, r.text
    j = r.json()
    assert j["analysis_id"] and j["saved"]
    assert 0 <= j["confidence"] <= 1 and len(j["top_predictions"]) == 5
    assert len(j["distribution"]) == len(client.app.state.registry.get(None).classes)
    assert j["gradcam"]["overlay_png"].startswith("data:image/png;base64,")
    assert j["timings"]["inference_ms"] > 0


@pytest.mark.usefixtures("has_models")
def test_predict_rejects_bad_uploads(client):
    assert client.post("/api/predict", files={"file": ("x.jpg", b"garbage", "image/jpeg")}).status_code == 422
    assert client.post("/api/predict", files={"file": ("x.txt", b"hello", "text/plain")}).status_code == 422
    small = io.BytesIO()
    Image.new("RGB", (8, 8)).save(small, "PNG")
    assert client.post("/api/predict", files={"file": ("s.png", small.getvalue(), "image/png")}).status_code == 422
    big = b"\xff\xd8" + b"0" * 9_000_000
    assert client.post("/api/predict", files={"file": ("b.jpg", big, "image/jpeg")}).status_code == 413
    assert client.post("/api/predict", files={"file": ("ok.jpg", jpg(), "image/jpeg")}, data={"model_id": "nope"}).status_code == 404


@pytest.mark.usefixtures("has_models")
def test_stream_emits_real_stages_in_order(client):
    r = client.post("/api/predict/stream", files={"file": ("p.jpg", jpg(), "image/jpeg")}, data={"save": "false"})
    stages = [json.loads(l)["stage"] for l in r.text.splitlines()]
    assert stages == ["validating", "validated", "preprocessing", "inference", "inference_done", "explain", "explain_done", "done"]
    r = client.post("/api/predict/stream", files={"file": ("p.jpg", b"bad", "image/jpeg")})
    assert json.loads(r.text.splitlines()[-1])["stage"] == "error"


@pytest.mark.usefixtures("has_models")
def test_gradcam_endpoint_specific_class(client, registry):
    entry = registry.get(None)
    cls = entry.classes[3]["id"]
    r = client.post("/api/gradcam", files={"file": ("p.jpg", jpg(), "image/jpeg")}, data={"model_id": entry.id, "class_id": cls})
    assert r.status_code == 200 and r.json()["class_id"] == cls
    r = client.post("/api/gradcam", files={"file": ("p.jpg", jpg(), "image/jpeg")}, data={"class_id": "not_a_class"})
    assert r.status_code == 422


@pytest.mark.usefixtures("has_models")
def test_compare_runs_every_available_model(client, registry):
    r = client.post("/api/compare", files={"file": ("p.jpg", jpg(), "image/jpeg")}, data={"explain": "false"})
    j = r.json()
    assert {x["model_id"] for x in j["results"]} == set(registry.entries)
    assert set(j["unavailable_models"]) == {"custom_cnn", "mobilenet_v3", "efficientnet_b0", "resnet50"} - set(registry.entries)


@pytest.mark.usefixtures("has_models")
def test_batch_handles_failures_per_file(client):
    files = [("files", (f"{i}.jpg", p.read_bytes(), "image/jpeg")) for i, (p, _) in enumerate(real_images(n_classes=3))]
    files.append(("files", ("broken.jpg", b"nope", "image/jpeg")))
    j = client.post("/api/batch", files=files).json()
    assert j["total"] == 4 and j["succeeded"] == 3 and j["failed"] == 1
    assert j["items"][3]["ok"] is False and "decoded" in j["items"][3]["error"]


@pytest.mark.usefixtures("has_models")
def test_batch_limit(client):
    files = [("files", (f"{i}.jpg", b"x", "image/jpeg")) for i in range(25)]
    assert client.post("/api/batch", files=files).status_code == 413


@pytest.mark.usefixtures("has_models")
def test_history_crud_and_image_opt_in(client):
    r = client.post("/api/predict", files={"file": ("keep.jpg", jpg(), "image/jpeg")}, data={"save_images": "true"}).json()
    aid = r["analysis_id"]
    assert r["thumbnail_url"] and r["gradcam_url"]
    assert client.get(r["thumbnail_url"]).status_code == 200
    detail = client.get(f"/api/history/{aid}").json()
    assert detail["id"] == aid and detail["top_predictions"]
    listed = client.get("/api/history", params={"q": "keep.jpg"}).json()
    assert any(i["id"] == aid for i in listed["items"])
    assert client.delete(f"/api/history/{aid}").status_code == 204
    assert client.get(f"/api/history/{aid}").status_code == 404
    assert client.get(r["thumbnail_url"]).status_code == 404  # image removed too

    r2 = client.post("/api/predict", files={"file": ("nokeep.jpg", jpg(), "image/jpeg")}).json()
    assert r2["thumbnail_url"] is None  # images are not stored by default


def test_file_route_rejects_traversal(client):
    assert client.get("/api/files/..%2F..%2Fetc%2Fpasswd").status_code == 404


@pytest.mark.usefixtures("has_models")
def test_analytics_reflects_saved_records(client):
    client.post("/api/predict", files={"file": ("a.jpg", jpg(), "image/jpeg")}, data={"explain": "false"})
    a = client.get("/api/analytics").json()
    assert a["total"] >= 1
    assert sum(x["count"] for x in a["model_usage"]) == a["total"]
    assert sum(x["count"] for x in a["confidence_histogram"]) == a["total"]


def test_rate_limiter():
    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    from app.core.ratelimit import RateLimitMiddleware

    app = FastAPI()
    app.add_middleware(RateLimitMiddleware, per_minute=2)

    @app.post("/api/x")
    def x():
        return {}

    c = TestClient(app)
    assert [c.post("/api/x").status_code for _ in range(3)] == [200, 200, 429]
