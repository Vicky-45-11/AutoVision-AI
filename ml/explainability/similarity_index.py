"""Build the visual-similarity index used by "Similar training images".

Embeds every training image with EfficientNetB0's pooled features (the layer
named "gap", before the classifier), L2-normalises them and stores float16
vectors plus a small thumbnail per image. Also copies the held-out test split
into ml/artifacts/challenge/ for the Human vs AI challenge.

Usage: python -m ml.explainability.similarity_index
"""
from __future__ import annotations

import shutil

import numpy as np
import tensorflow as tf
from PIL import Image

from ml.common import ARTIFACTS, load_config, preprocess_batch, read_json, resolve, write_json

MODEL = "efficientnet_b0"
THUMB = 112


def main() -> None:
    cfg = load_config()
    processed = resolve(cfg["dataset"]["processed_dir"])
    d = ARTIFACTS / MODEL
    info = read_json(d / "model_info.json")
    classes = read_json(d / "class_mapping.json")["classes"]
    model = tf.keras.models.load_model(d / "model.keras", compile=False)
    embed = tf.keras.Model(model.inputs, model.get_layer("gap").output)

    out = ARTIFACTS / "similarity"
    if out.exists():
        shutil.rmtree(out)
    (out / "thumbs").mkdir(parents=True)
    items, vecs, batch, files = [], [], [], []

    def flush():
        if not batch:
            return
        x = preprocess_batch(np.stack(batch), info["preprocessing"])
        v = embed.predict(x, batch_size=64, verbose=0)
        vecs.append(v / np.linalg.norm(v, axis=1, keepdims=True))
        batch.clear()

    for ci, c in enumerate(classes):
        for f in sorted((processed / "train" / c["id"]).iterdir()):
            with Image.open(f) as im:
                im = im.convert("RGB")
                arr = np.asarray(im.resize((info["image_size"],) * 2, Image.BILINEAR) if im.size != (224, 224) else im, dtype=np.uint8)
                i = len(items)
                im.resize((THUMB, THUMB), Image.BILINEAR).save(out / "thumbs" / f"{i}.jpg", quality=82)
            items.append({"class_index": ci, "class_id": c["id"]})
            batch.append(arr)
            if len(batch) == 256:
                flush()
    flush()
    emb = np.concatenate(vecs).astype(np.float16)
    np.save(out / "embeddings.npy", emb)
    write_json(out / "index.json", {"model": MODEL, "layer": "gap", "dim": int(emb.shape[1]), "split": "train",
                                    "thumb_px": THUMB, "items": items})
    print("similarity index", emb.shape)

    ch = ARTIFACTS / "challenge"
    if ch.exists():
        shutil.rmtree(ch)
    (ch / "images").mkdir(parents=True)
    rows = []
    for ci, c in enumerate(classes):
        for f in sorted((processed / "test" / c["id"]).iterdir()):
            i = len(rows)
            shutil.copyfile(f, ch / "images" / f"{i}.jpg")
            rows.append({"class_index": ci, "class_id": c["id"]})
    write_json(ch / "manifest.json", {"split": "test", "items": rows})
    print("challenge images", len(rows))


if __name__ == "__main__":
    main()
