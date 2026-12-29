"""Robustness Lab, similarity search, Human vs AI challenge and the ensemble."""
import json

import numpy as np
import pytest

from app.services.perturbations import CORRUPTIONS, apply
from conftest import ROOT, real_images

TRAIN = ROOT / "ml" / "datasets" / "processed" / "train"


def _img(seed=0):
    rng = np.random.default_rng(seed)
    return rng.integers(0, 255, (224, 224, 3), dtype=np.uint8)


@pytest.mark.parametrize("c", [c.id for c in CORRUPTIONS])
def test_corruptions_keep_shape_and_are_deterministic(c):
    img = _img()
    a, b = apply(c, img, 0.7), apply(c, img, 0.7)
    assert a.shape == img.shape and a.dtype == np.uint8
    assert np.array_equal(a, b)
    if c != "mirror":
        assert not np.array_equal(apply(c, img, 0.0), apply(c, img, 1.0))


def test_unknown_corruption_raises():
    with pytest.raises(KeyError):
        apply("nope", _img(), 0.5)


def test_robustness_endpoint_runs_every_corruption(client, has_models):
    path, label = real_images(1)[0]
    r = client.post("/api/robustness", files={"file": (path.name, path.read_bytes(), "image/jpeg")}, data={"severity": "0.4"})
    assert r.status_code == 200, r.text
    j = r.json()
    assert len(j["variants"]) == len(CORRUPTIONS)
    assert j["stable_count"] == sum(not v["changed"] for v in j["variants"])
    for v in j["variants"]:
        assert 0 <= v["confidence"] <= 1 and v["image"].startswith("data:image/jpeg;base64,")
    assert j["clean"]["predicted_class"] == label  # held-out image the default model gets right


def test_robustness_rejects_unknown_corruption_and_bad_severity(client, has_models):
    path, _ = real_images(1)[0]
    f = {"file": (path.name, path.read_bytes(), "image/jpeg")}
    assert client.post("/api/robustness", files=f, data={"corruptions": "blur,laser"}).status_code == 422
    assert client.post("/api/robustness", files=f, data={"severity": "1.5"}).status_code == 422


def test_robustness_benchmark_is_measured(client):
    j = client.get("/api/robustness/benchmark").json()
    if not j["models"]:
        pytest.skip("benchmark not generated")
    ids = {c["id"] for c in j["corruptions"]}
    for row in j["models"].values():
        assert set(row) == ids | {"clean"}
        assert all(0 <= v <= 1 for v in row.values())


def test_similar_finds_the_training_image_itself(client, has_models):
    if not client.app.state.similarity.available:
        pytest.skip("similarity index not built")
    if TRAIN.exists():
        # full-resolution training photo: it must find itself almost exactly
        cls = sorted(TRAIN.iterdir())[3]
        f = sorted(cls.iterdir())[0]
        data, want_cls, min_sim = f.read_bytes(), cls.name, 0.99
    else:
        # fresh clone without the dataset: query with the index's own 112 px thumbnail,
        # which is a downscaled, re-encoded copy, so the match is close but not exact
        sim_dir = ROOT / "ml" / "artifacts" / "similarity"
        items = json.loads((sim_dir / "index.json").read_text())["items"]
        i = 1000
        data, want_cls, min_sim = (sim_dir / "thumbs" / f"{i}.jpg").read_bytes(), items[i]["class_id"], 0.9
    r = client.post("/api/similar", files={"file": ("q.jpg", data, "image/jpeg")}, data={"k": "5"})
    assert r.status_code == 200, r.text
    j = r.json()
    sims = [i["similarity"] for i in j["items"]]
    assert len(sims) == 5 and sims == sorted(sims, reverse=True)
    assert sims[0] > min_sim and j["items"][0]["class_id"] == want_cls
    assert client.get(j["items"][0]["thumbnail_url"]).headers["content-type"] == "image/jpeg"
    assert client.get("/api/similar/thumb/99999999").status_code == 404


def test_challenge_round_trip(client, has_models):
    if not client.app.state.challenge.available:
        pytest.skip("challenge images not installed")
    rnd = client.post("/api/challenge/round").json()
    ids = [o["class_id"] for o in rnd["options"]]
    assert len(ids) == 4 and len(set(ids)) == 4
    img = client.get(rnd["image_url"])
    assert img.status_code == 200 and img.headers["content-type"] == "image/jpeg"
    a = client.post("/api/challenge/answer", data={"round_id": rnd["round_id"], "choice": ids[0]}).json()
    assert a["true_class"] in ids and a["model_choice_among_options"] in ids
    assert a["you_correct"] == (ids[0] == a["true_class"])
    assert 0 <= a["model_confidence"] <= 1
    # a round can be answered once, and its image is gone afterwards
    assert client.post("/api/challenge/answer", data={"round_id": rnd["round_id"], "choice": ids[0]}).status_code == 404
    assert client.get(rnd["image_url"]).status_code == 404


def test_ensemble_is_listed_and_averages_members(client, registry, has_models):
    if "ensemble" not in registry.entries:
        pytest.skip("ensemble not evaluated")
    ens = registry.entries["ensemble"]
    listed = {m["id"]: m for m in client.get("/api/models").json()}
    assert listed["ensemble"]["available"] and listed["ensemble"]["metrics"]["members"] == [m.id for m in ens.members]
    path, label = real_images(1)[0]
    j = client.post("/api/predict", files={"file": (path.name, path.read_bytes(), "image/jpeg")},
                    data={"model_id": "ensemble", "save": "false"}).json()
    assert j["model_id"] == "ensemble" and j["predicted_class"] == label
    assert abs(sum(d["probability"] for d in j["distribution"]) - 1) < 1e-3
    # equals the mean of the members' own probabilities
    from app.services.inference import classify
    from PIL import Image
    rgb = np.asarray(Image.open(path).convert("RGB"))
    mean = np.mean([classify(m, rgb).probs for m in ens.members], axis=0)
    assert abs(float(mean.max()) - j["raw_softmax"]) < 1e-4
    # the displayed confidence is the same distribution after the validation-fitted temperature
    from app.services.router import calibrate, calibration, temperature
    cal = calibrate(mean, temperature(calibration(registry.artifacts_dir), "ensemble"))
    assert abs(float(cal.max()) - j["confidence"]) < 1e-4


def test_challenge_round_survives_another_instance(client, has_models):
    """Serverless hosts answer from a different process than the one that made the round."""
    from app.services.lab import Challenge

    ch = client.app.state.challenge
    if not ch.available:
        pytest.skip("challenge images not installed")
    rnd = client.post("/api/challenge/round").json()
    fresh = Challenge(ch.artifacts)  # a new instance with no memory of the round
    client.app.state.challenge = fresh
    try:
        assert client.get(rnd["image_url"]).status_code == 200
        ids = [o["class_id"] for o in rnd["options"]]
        a = client.post("/api/challenge/answer", data={"round_id": rnd["round_id"], "choice": ids[1]})
        assert a.status_code == 200 and a.json()["true_class"] in ids
        # a tampered token, or one sealed with another key, is refused
        bad = rnd["round_id"][:-2] + ("AA" if rnd["round_id"][-2:] != "AA" else "BB")
        assert client.get(f"/api/challenge/image/{bad}").status_code == 404
        other = Challenge(ch.artifacts, secret="another-key").new_round(lambda c, d: d, ids)
        assert client.post("/api/challenge/answer", data={"round_id": other["round_id"], "choice": ids[0]}).status_code == 404
    finally:
        client.app.state.challenge = ch


def test_passport_reports_real_test_set_facts(client, has_models):
    j = client.get("/api/passport/brake_caliper?model_id=efficientnet_b0").json()
    cm = json.loads((ROOT / "ml" / "artifacts" / "efficientnet_b0" / "confusion_matrix.json").read_text())
    i = cm["labels"].index("brake_caliper")
    assert j["test_images"] == sum(cm["matrix"][i]) and j["test_correct"] == cm["matrix"][i][i]
    assert len(j["lookalikes"]) <= 3 and all(x["count"] == x["this_as_that"] + x["that_as_this"] > 0 for x in j["lookalikes"])
    # the ensemble has no saved matrix of its own: falls back to EfficientNetB0 and says so
    assert client.get("/api/passport/brake_caliper?model_id=ensemble").json()["model_id"] in ("ensemble", "efficientnet_b0")
    assert client.get("/api/passport/not_a_part").status_code == 404


def test_teach_prototypes_embed_and_check(client, has_models):
    import base64

    if not client.app.state.similarity.available:
        pytest.skip("similarity index not built")
    p = client.get("/api/teach/prototypes").json()
    dim, n = p["dim"], len(p["classes"])
    protos = np.frombuffer(base64.b64decode(p["prototypes_b64"]), dtype="<f4").reshape(n, dim)
    assert np.allclose(np.linalg.norm(protos, axis=1), 1, atol=1e-4)

    f, cls = real_images(5, 1)[2]
    e = client.post("/api/teach/embed", files={"file": ("x.jpg", f.read_bytes(), "image/jpeg")})
    assert e.status_code == 200, e.text
    v = np.frombuffer(base64.b64decode(e.json()["embedding_b64"]), dtype="<f4")
    assert v.shape == (dim,) and abs(np.linalg.norm(v) - 1) < 1e-4
    # a real photo's nearest class prototype is its own class
    assert p["classes"][int(np.argmax(protos @ v))]["class_id"] == cls

    # the check counts training images the photo's vector would claim over their best known class, exactly
    c = client.post("/api/teach/check", json={"embedding_b64": e.json()["embedding_b64"]}).json()
    emb = np.load(ROOT / "ml" / "artifacts" / "similarity" / "embeddings.npy").astype(np.float32)
    want = int(((emb @ v) > (emb @ protos.T).max(axis=1)).sum())
    assert abs(c["false_matches"] - want) <= 2 and c["indexed_images"] == len(emb)
    assert sum(b["count"] for b in c["by_class"]) <= c["false_matches"]
    assert client.post("/api/teach/check", json={"embedding_b64": "AAAA"}).status_code == 422
