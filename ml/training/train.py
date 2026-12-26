"""Train one model and export it with its metadata.

Usage:
  python -m ml.training.train --model efficientnet_b0
  python -m ml.training.train --model custom_cnn

Transfer models train in two phases:
  1. Frozen backbone: features are computed once and a softmax head is trained
     on them (fast on CPU, identical maths to training the head in-graph
     without augmentation).
  2. Fine-tuning: the top of the backbone is unfrozen (BatchNorm stays frozen)
     and trained end to end with augmentation at a low learning rate.
"""
from __future__ import annotations

import argparse
import json
import time
from datetime import datetime, timezone

import numpy as np
import tensorflow as tf
from sklearn.utils.class_weight import compute_class_weight

from ml.common import ARTIFACTS, load_config, read_json, resolve, set_seed, write_json
from ml.training.export import strip_and_save
from ml.training.data import augmenter, load_split, make_dataset
from ml.training.models import custom_cnn, last_conv_layer, transfer_model

L = tf.keras.layers


def callbacks(ckpt_path, patience):
    return [
        tf.keras.callbacks.EarlyStopping(monitor="val_loss", patience=patience, restore_best_weights=True),
        tf.keras.callbacks.ModelCheckpoint(str(ckpt_path), monitor="val_loss", save_best_only=True),
        tf.keras.callbacks.ReduceLROnPlateau(monitor="val_loss", factor=0.3, patience=max(1, patience // 2), min_lr=1e-6),
    ]


def hist_rows(h: tf.keras.callbacks.History, phase: str, start_epoch: int) -> list[dict]:
    rows = []
    n = len(h.history["loss"])
    for e in range(n):
        rows.append({
            "epoch": start_epoch + e + 1,
            "phase": phase,
            "loss": float(h.history["loss"][e]),
            "accuracy": float(h.history["accuracy"][e]),
            "val_loss": float(h.history["val_loss"][e]),
            "val_accuracy": float(h.history["val_accuracy"][e]),
        })
    return rows


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True)
    ap.add_argument("--max-train", type=int, default=0, help="debug: cap training images")
    args = ap.parse_args()

    cfg = load_config()
    mcfg = cfg["models"][args.model]
    tcfg = cfg["training"]
    set_seed(cfg["seed"])
    processed = resolve(cfg["dataset"]["processed_dir"])
    report = read_json(processed / "dataset_report.json")
    classes = [c["id"] for c in report["classes"]]
    size, mode = mcfg["image_size"], mcfg["preprocessing"]
    out = ARTIFACTS / args.model
    out.mkdir(parents=True, exist_ok=True)

    t_load = time.time()
    x_tr, y_tr = load_split(processed, "train", classes, size)
    x_va, y_va = load_split(processed, "val", classes, size)
    if args.max_train:
        idx = np.random.default_rng(0).permutation(len(x_tr))[: args.max_train]
        x_tr, y_tr = x_tr[idx], y_tr[idx]
    print(f"loaded train {x_tr.shape} val {x_va.shape} in {time.time()-t_load:.1f}s")

    cw = None
    if tcfg["class_weighting"]:
        w = compute_class_weight("balanced", classes=np.arange(len(classes)), y=y_tr)
        cw = {i: float(v) for i, v in enumerate(w)}

    aug = augmenter(tcfg["augmentation"])
    bs = tcfg["batch_size"]
    ckpt = out / "checkpoint.keras"
    history: list[dict] = []
    t0 = time.time()

    if args.model == "custom_cnn":
        model = custom_cnn(len(classes), size)
        model.compile(tf.keras.optimizers.Adam(mcfg["learning_rate"]), loss="sparse_categorical_crossentropy", metrics=["accuracy"])
        h = model.fit(make_dataset(x_tr, y_tr, mode, bs, aug, shuffle=True, seed=cfg["seed"]),
                      validation_data=make_dataset(x_va, y_va, mode, bs), epochs=mcfg["epochs"],
                      class_weight=cw, callbacks=callbacks(ckpt, mcfg["patience"]), verbose=2)
        history += hist_rows(h, "scratch", 0)
    else:
        hc, fc = tcfg["head"], tcfg["finetune"]
        model = transfer_model(args.model, len(classes), size, hc["dropout"])
        feat = tf.keras.Model(model.input, model.get_layer("gap").output)
        f_tr = feat.predict(make_dataset(x_tr, y_tr, mode, 64), verbose=0)
        f_va = feat.predict(make_dataset(x_va, y_va, mode, 64), verbose=0)
        print(f"features {f_tr.shape} in {time.time()-t0:.1f}s")
        fi = tf.keras.Input((f_tr.shape[1],))
        head = tf.keras.Model(fi, L.Dense(len(classes), activation="softmax")(L.Dropout(hc["dropout"])(fi)))
        head.compile(tf.keras.optimizers.Adam(hc["learning_rate"]), loss="sparse_categorical_crossentropy", metrics=["accuracy"])
        h1 = head.fit(f_tr, y_tr, validation_data=(f_va, y_va), epochs=hc["epochs"], batch_size=bs, class_weight=cw,
                      callbacks=[tf.keras.callbacks.EarlyStopping(monitor="val_loss", patience=hc["patience"], restore_best_weights=True)],
                      verbose=2)
        history += hist_rows(h1, "head", 0)
        model.get_layer("predictions").set_weights(head.layers[-1].get_weights())

        start = mcfg["finetune_from_layer"]
        for i, layer in enumerate(model.layers):
            layer.trainable = i >= start and not isinstance(layer, L.BatchNormalization)
        n_train = sum(1 for l in model.layers if l.trainable and l.weights)
        print(f"fine-tuning {n_train} layers from index {start}")
        model.compile(tf.keras.optimizers.Adam(fc["learning_rate"]), loss="sparse_categorical_crossentropy", metrics=["accuracy"])
        h2 = model.fit(make_dataset(x_tr, y_tr, mode, bs, aug, shuffle=True, seed=cfg["seed"]),
                       validation_data=make_dataset(x_va, y_va, mode, bs), epochs=fc["epochs"], class_weight=cw,
                       callbacks=callbacks(ckpt, fc["patience"]), verbose=2)
        history += hist_rows(h2, "finetune", len(history))

    train_seconds = time.time() - t0
    # Unfreeze everything and save without optimizer state (inference export).
    for layer in model.layers:
        layer.trainable = True
    strip_and_save(model, out / "model.keras")
    if ckpt.exists():
        ckpt.unlink()

    write_json(out / "history.json", history)
    write_json(out / "class_mapping.json", {"classes": report["classes"]})
    write_json(out / "preprocessing.json", {
        "image_size": size, "mode": mode, "color": "RGB", "resize": "bilinear",
        "notes": "Input is RGB uint8 resized to image_size x image_size, then transformed per mode.",
    })
    lines: list[str] = []
    model.summary(print_fn=lambda s, **_: lines.append(s), line_length=110)
    (out / "model_summary.txt").write_text("\n".join(lines), encoding="utf-8")
    write_json(out / "model_info.json", {
        "id": args.model,
        "display_name": mcfg["display_name"],
        "version": datetime.now(timezone.utc).strftime("%Y.%m.%d"),
        "framework": f"tensorflow {tf.__version__} / keras {tf.keras.__version__}",
        "image_size": size,
        "preprocessing": mode,
        "gradcam_layer": last_conv_layer(model),
        "params_total": int(model.count_params()),
        "train_seconds": round(train_seconds, 1),
        "train_images": int(len(x_tr)),
        "val_images": int(len(x_va)),
        "epochs_run": len(history),
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "hardware": "CPU (4 vCPU, no GPU)",
    })
    print(json.dumps({"model": args.model, "train_seconds": round(train_seconds, 1), "epochs": len(history)}))


if __name__ == "__main__":
    main()
