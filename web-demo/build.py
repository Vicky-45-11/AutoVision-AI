"""Assemble the in-browser edition of AutoVision AI into web-demo/dist/.

Inputs (all produced by the training pipeline, nothing is invented here):
  ml/artifacts/onnx/<model>.onnx      python -m ml.training.export_onnx
  ml/artifacts/<model>/*.json         training + evaluation artefacts
  ml/artifacts/ensemble/metrics.json  python -m ml.evaluation.ensemble
  ml/artifacts/robustness.json        python -m ml.evaluation.robustness
  onnxruntime-web dist folder          npm pack onnxruntime-web@1.31.1 && tar xzf ...

Usage: python web-demo/build.py --ort-dist /path/to/package/dist
The page is static: open dist/ with any static file server.
"""
from __future__ import annotations

import argparse
import base64
import json
import shutil
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / "ml" / "artifacts"
WEB = Path(__file__).resolve().parent
BROWSER_MODELS = ["efficientnet_b0", "mobilenet_v3", "custom_cnn"]
ALL_MODELS = ["custom_cnn", "mobilenet_v3", "efficientnet_b0", "resnet50", "ensemble"]
CHALLENGE_PER_CLASS = 2


def rj(p: Path):
    return json.loads(p.read_text())


def b64(data: bytes) -> str:
    return base64.b64encode(data).decode("ascii")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--ort-dist", required=True)
    ap.add_argument("--out", default=str(WEB / "dist"))
    args = ap.parse_args()
    out = Path(args.out)
    if out.exists():
        shutil.rmtree(out)
    (out / "models").mkdir(parents=True)
    (out / "img").mkdir()

    ort = Path(args.ort_dist)
    for f in ("ort.wasm.min.js", "ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"):
        shutil.copyfile(ort / f, out / f)
    shutil.copyfile(WEB / "index.html", out / "index.html")

    import keras  # only to read the classifier weights for class activation maps

    classes = rj(ART / "efficientnet_b0" / "class_mapping.json")["classes"]
    ids = [c["id"] for c in classes]
    kb = rj(ROOT / "backend" / "app" / "data" / "components.json")
    cfg_inf = {"min_confidence": 0.55, "min_margin": 0.15}

    models = {}
    for mid in ALL_MODELS:
        d = ART / mid
        m = rj(d / "metrics.json") if (d / "metrics.json").exists() else None
        if not m:
            continue
        info = rj(d / "model_info.json") if (d / "model_info.json").exists() else {}
        entry = {"id": mid, "name": info.get("display_name") or "Ensemble (" + " + ".join(rj(ART / x / "model_info.json")["display_name"] for x in m["members"]) + ")",
                 "metrics": {k: m.get(k) for k in ("test_images", "test_accuracy", "top5_accuracy", "macro_precision", "macro_recall", "macro_f1",
                                                   "params_total", "model_size_mb", "train_seconds", "latency", "selective_prediction", "members")},
                 "in_browser": mid in BROWSER_MODELS}
        if mid in BROWSER_MODELS:
            onnx = ART / "onnx" / f"{mid}.onnx"
            check = rj(d / "onnx.json")
            assert [c["id"] for c in rj(d / "class_mapping.json")["classes"]] == ids
            (out / "models" / f"{mid}.txt").write_text(b64(onnx.read_bytes()))
            km = keras.models.load_model(d / "model.keras", compile=False)
            W, b = km.get_layer("predictions").get_weights()
            (out / "models" / f"{mid}.dense.txt").write_text(b64(np.ascontiguousarray(W, dtype="<f4").tobytes()))
            pre = rj(d / "preprocessing.json")
            entry.update({"file": f"models/{mid}.txt", "dense": f"models/{mid}.dense.txt", "bytes": (out / "models" / f"{mid}.txt").stat().st_size,
                          "image_size": pre["image_size"], "mode": pre["mode"], "gradcam_layer": info["gradcam_layer"],
                          "conv_output": check["outputs"][1 - check["outputs"].index(check["probs_output"])], "probs_output": check["probs_output"],
                          "dense_shape": list(W.shape), "onnx_check": {k: check[k] for k in ("onnx_test_accuracy", "keras_test_accuracy",
                                                                                                "top1_agreement_with_keras", "max_abs_prob_diff", "test_images")}})
        rep = d / "classification_report.json"
        if rep.exists():
            r = rj(rep)
            entry["per_class"] = {c: {"f1": round(r[c]["f1-score"], 4), "precision": round(r[c]["precision"], 4),
                                      "recall": round(r[c]["recall"], 4), "support": int(r[c]["support"])} for c in ids}
        models[mid] = entry

    cm = rj(ART / "efficientnet_b0" / "confusion_matrix.json")
    mat = np.array(cm["matrix"], dtype=float)
    np.fill_diagonal(mat, 0)
    sym = mat + mat.T
    confusers = {}
    for i, c in enumerate(cm["labels"]):
        order = [j for j in np.argsort(-sym[i]) if sym[i, j] > 0][:3]
        confusers[c] = [cm["labels"][j] for j in order]

    # Consensus of the three browser models: mean of their softmax outputs, scored on the
    # same 919 test photos from the probabilities saved by ml/evaluation/ensemble.py.
    tp = np.load(ART / "ensemble" / "test_probs.npz")
    y = tp["y"]
    pm = np.mean([tp[m] for m in BROWSER_MODELS], axis=0)
    pred = pm.argmax(1)
    srt = np.sort(pm, 1)
    flag = (srt[:, -1] < cfg_inf["min_confidence"]) | (srt[:, -1] - srt[:, -2] < cfg_inf["min_margin"])
    from sklearn.metrics import f1_score
    consensus = {"members": BROWSER_MODELS, "test_images": int(len(y)), "test_accuracy": round(float((pred == y).mean()), 4),
                 "macro_f1": round(float(f1_score(y, pred, average="macro")), 4),
                 "top5_accuracy": round(float(np.mean([y[i] in np.argsort(-pm[i])[:5] for i in range(len(y))])), 4),
                 "all_agree_fraction": round(float(np.mean([len({int(tp[m][i].argmax()) for m in BROWSER_MODELS}) == 1 for i in range(len(y))])), 4),
                 "accuracy_when_all_agree": None, "flagged_uncertain_fraction": round(float(flag.mean()), 4),
                 "accuracy_on_confident": round(float((pred == y)[~flag].mean()), 4)}
    agree = np.array([len({int(tp[m][i].argmax()) for m in BROWSER_MODELS}) == 1 for i in range(len(y))])
    consensus["accuracy_when_all_agree"] = round(float((pred == y)[agree].mean()), 4)
    consensus["accuracy_when_split"] = round(float((pred == y)[~agree].mean()), 4)

    test = ROOT / "ml" / "datasets" / "processed" / "test"
    challenge = []
    for c in ids:
        for f in sorted((test / c).iterdir())[:CHALLENGE_PER_CLASS]:
            name = f"c{len(challenge):03d}.jpg"
            shutil.copyfile(f, out / "img" / name)
            challenge.append({"file": f"img/{name}", "class_id": c})
    # Reference score for the in-browser 100-photo benchmark: the same exported ONNX
    # graphs, run in Python with onnxruntime on the same files.
    import onnxruntime as ort
    from PIL import Image
    bench_ref = {}
    for mid in BROWSER_MODELS:
        sess = ort.InferenceSession(str(ART / "onnx" / f"{mid}.onnx"))
        e = models[mid]
        k = 1 / 255 if e["mode"] == "scale_0_1" else 1.0
        hits = 0
        for c in challenge:
            im = Image.open(out / c["file"]).convert("RGB").resize((e["image_size"],) * 2, Image.BILINEAR)
            res = dict(zip([o.name for o in sess.get_outputs()], sess.run(None, {sess.get_inputs()[0].name: np.asarray(im, np.float32)[None] * k})))
            hits += ids[int(res[e["probs_output"]].argmax())] == c["class_id"]
        bench_ref[mid] = int(hits)
    samples = []
    for s in json.loads((ROOT / "frontend" / "lib" / "samples.ts").read_text().split("SAMPLES = ", 1)[1].split("] as const", 1)[0] + "]"):
        name = Path(s["file"]).name
        shutil.copyfile(ROOT / "frontend" / "public" / "samples" / name, out / "img" / name)
        samples.append({"file": f"img/{name}", "class_id": s["class_id"], "label": s["label"]})

    ds = rj(ROOT / "ml" / "datasets" / "processed" / "dataset_report.json")
    data = {
        "classes": [{"id": c, **{k: kb["components"][c][k] for k in ("name", "system", "system_label", "description", "function", "location", "maintenance")}}
                    for c in ids],
        "systems": kb["systems"],
        "models": models,
        "browser_models": BROWSER_MODELS,
        "inference": cfg_inf,
        "robustness": rj(ART / "robustness.json") if (ART / "robustness.json").exists() else None,
        "confusers": confusers,
        "consensus": consensus,
        "bench_ref": bench_ref,
        "challenge": challenge,
        "samples": samples,
        "dataset": {k: ds[k] for k in ("source", "license", "files_valid", "near_duplicate_pairs", "images_after_dedup", "num_classes", "split_totals")},
    }
    (out / "data.json").write_text(json.dumps(data, separators=(",", ":")))
    total = sum(p.stat().st_size for p in out.rglob("*") if p.is_file())
    print(f"built {out} · {total / 1e6:.1f} MB · {len(list(out.rglob('*')))} files")


if __name__ == "__main__":
    main()
