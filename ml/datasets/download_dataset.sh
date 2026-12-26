#!/usr/bin/env bash
# Downloads the "50 Types of Car Parts – Image Classification" dataset
# (Kaggle: gpiosenka/car-parts-40-classes, listed as Apache 2.0).
# Review the dataset page and its licence before running:
#   https://www.kaggle.com/datasets/gpiosenka/car-parts-40-classes
# The archive also contains the author's pretrained .h5 files; they are deleted
# here and never loaded, because this project trains its own models.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p raw
echo "Downloading from kaggle.com (about 315 MB)..."
curl -fL --retry 3 -o raw/carparts.zip https://www.kaggle.com/api/v1/datasets/download/gpiosenka/car-parts-40-classes
python - <<'PY'
import zipfile, pathlib
z = zipfile.ZipFile("raw/carparts.zip")
root = pathlib.Path("raw").resolve()
for m in z.infolist():
    target = (root / m.filename).resolve()
    if not str(target).startswith(str(root)):
        raise SystemExit(f"unsafe path in archive: {m.filename}")
    if m.filename.lower().endswith((".jpg", ".jpeg", ".png", ".csv")) and m.filename.startswith("car parts 50/"):
        z.extract(m, root)
print("extracted 'car parts 50' images")
PY
rm raw/carparts.zip
echo "Done. Next: python -m ml.datasets.prepare_dataset"
