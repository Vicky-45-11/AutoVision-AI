import os
import tempfile
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
_tmp = Path(tempfile.mkdtemp(prefix="autovision-test-"))
os.environ.setdefault("AUTOVISION_ARTIFACTS_DIR", str(ROOT / "ml" / "artifacts"))
os.environ["AUTOVISION_STORAGE_DIR"] = str(_tmp / "storage")
os.environ["AUTOVISION_DATABASE_URL"] = f"sqlite:///{_tmp / 'test.db'}"
os.environ["AUTOVISION_RATE_LIMIT_PER_MINUTE"] = "0"
os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")

TEST_SPLIT = ROOT / "ml" / "datasets" / "processed" / "test"
SAMPLES = ROOT / "frontend" / "public" / "samples"


def real_images(n_classes: int = 10, per_class: int = 1) -> list[tuple[Path, str]]:
    """Real component photos with ground truth: held-out test split if present, else bundled samples."""
    out = []
    if TEST_SPLIT.exists():
        for d in sorted(TEST_SPLIT.iterdir())[:: max(1, 50 // n_classes)][:n_classes]:
            out += [(f, d.name) for f in sorted(d.iterdir())[:per_class]]
    else:
        out = [(f, f.stem) for f in sorted(SAMPLES.glob("*.jpg"))][:n_classes]
    return out


@pytest.fixture(scope="session")
def client():
    from fastapi.testclient import TestClient

    from app.main import app

    with TestClient(app) as c:
        yield c


@pytest.fixture(scope="session")
def registry(client):
    return client.app.state.registry


@pytest.fixture(scope="session")
def has_models(registry):
    if not registry.entries:
        pytest.skip("no trained model artifacts installed")
    return True
