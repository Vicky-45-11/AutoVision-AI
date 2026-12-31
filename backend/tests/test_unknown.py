"""Unknown-component gate: applied from the fitted ood.json, checked against the real model."""
import json

import numpy as np
import pytest

from app.services.unknown import GATE_MODEL, UNKNOWN_MESSAGE, assess
from tests.conftest import real_images


@pytest.fixture
def gate_file(registry):
    p = registry.artifacts_dir / "ood.json"
    if not p.exists():
        pytest.skip("ood.json not generated (python -m ml.evaluation.ood)")
    return json.loads(p.read_text())


def test_gate_file_is_consistent_with_its_config(gate_file):
    assert gate_file["model"] == GATE_MODEL
    assert gate_file["features"] == ["msp", "neg_entropy", "energy", "max_logit", "knn"]
    assert gate_file["gate"]["tpr_target"] == gate_file["tpr_target"] == 0.95
    assert len(gate_file["gate"]["weights"]) == len(gate_file["features"])
    assert gate_file["scores"]["combined"]["id_test_coverage"] >= 0.9


def test_gate_is_reported_unavailable_for_another_model(registry):
    other = registry.get("mobilenet_v3")
    out = assess(registry.artifacts_dir, other, _rgb(real_images(1, 1)[0][0]))
    assert out["status"] == "unavailable" and out["accepted"] is None
    assert "EfficientNetB0" in out["reason"]


def test_real_part_gets_a_reproducible_decision(registry, gate_file):
    entry = registry.get(GATE_MODEL)
    path, _ = real_images(1, 1)[0]
    rgb = _rgb(path)
    a = assess(registry.artifacts_dir, entry, rgb)
    b = assess(registry.artifacts_dir, entry, rgb)
    assert a["status"] == "evaluated" and a["score"] == b["score"]
    assert a["threshold"] == round(gate_file["gate"]["threshold"], 4)


def test_message_is_the_spec_wording():
    assert UNKNOWN_MESSAGE == "This component could not be identified reliably."


def _rgb(path):
    from PIL import Image
    return np.asarray(Image.open(path).convert("RGB"), dtype=np.uint8)
