"""Unknown-component recognition: evaluate out-of-distribution (OOD) scores and fit an abstention gate.

The 50-class classifiers always output one of their classes. This script measures how well several
scores separate real car-part photos (in-distribution, ID) from photos of other objects (OOD), and fits
the gate the API uses to answer "This component could not be identified reliably."

Data
- ID: the car-parts validation split (fitting) and test split (reporting).
- OOD: Caltech-101 (Kaggle mirror imbikramsaha/caltech-101, listed CC0), used for evaluation only and
  never for training. Vehicle-like classes (car_side, Motorbikes) and the BACKGROUND_Google clutter
  class are excluded. The remaining classes are split BY CLASS: even-numbered classes (sorted by name)
  for fitting, odd-numbered classes for reporting, so the reported OOD objects are object types the
  gate never saw. At most --per-class images per class.

Scores (all from one EfficientNetB0 forward pass, the model the default router starts with)
- msp: calibrated maximum softmax probability (temperature from calibration.json)
- neg_entropy: minus the entropy of the calibrated distribution
- energy: logsumexp of the real pre-softmax logits (GAP features x dense weights)
- max_logit: largest logit
- knn: mean cosine similarity of the L2-normalised GAP embedding to its 5 nearest training images
- combined: logistic regression on the standardised scores above, fitted on ID-val vs OOD-val

Threshold: chosen on the fitting data so that `ood.tpr_target` (train_config.yaml, default 95%) of ID-val
photos are accepted. Everything reported (AUROC, ID coverage and accuracy, OOD rejection) is measured on
ID-test and OOD-test.

Limits: Caltech-101 objects are "far" OOD. Car parts outside the 50 classes ("near" OOD) are not
represented, so the gate is not evidence that unsupported car parts will be rejected.

Usage: python -m ml.evaluation.ood --ood-dir /path/to/caltech-101
Writes ml/artifacts/ood.json
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
from pathlib import Path

import numpy as np

from ml.common import ARTIFACTS, load_config, preprocess_batch, read_json, resolve, write_json

MODEL = "efficientnet_b0"
EXCLUDE = {"car_side", "Motorbikes", "BACKGROUND_Google"}
CACHE = ARTIFACTS / "calibration"
FEATURES = ["msp", "neg_entropy", "energy", "max_logit", "knn"]
K = 5


def ood_files(root: Path, per_class: int) -> tuple[list[Path], list[Path], list[str], list[str]]:
    classes = sorted(d.name for d in root.iterdir() if d.is_dir() and d.name not in EXCLUDE)
    fit_c, rep_c = classes[0::2], classes[1::2]

    def pick(cs):
        out = []
        for c in cs:
            out += sorted(p for p in (root / c).iterdir() if p.suffix.lower() in {".jpg", ".jpeg", ".png"})[:per_class]
        return out

    return pick(fit_c), pick(rep_c), fit_c, rep_c


def load_images(files: list[Path], size: int) -> np.ndarray:
    from PIL import Image

    xs = []
    for f in files:
        with Image.open(f) as im:
            xs.append(np.asarray(im.convert("RGB").resize((size, size), Image.BILINEAR), dtype=np.uint8))
    return np.stack(xs)


def forward(model, w, b, x_uint8, mode) -> tuple[np.ndarray, np.ndarray]:
    """Return (logits, L2-normalised GAP embeddings)."""
    import tensorflow as tf

    gap = tf.keras.Model(model.inputs, model.get_layer("gap").output)
    feats = gap.predict(preprocess_batch(x_uint8, mode), batch_size=64, verbose=0).astype("float64")
    logits = feats @ w + b
    emb = feats / (np.linalg.norm(feats, axis=1, keepdims=True) + 1e-12)
    return logits, emb.astype("float32")


def softmax(z: np.ndarray) -> np.ndarray:
    z = z - z.max(1, keepdims=True)
    e = np.exp(z)
    return e / e.sum(1, keepdims=True)


def scores(logits: np.ndarray, emb: np.ndarray, train_emb: np.ndarray, t: float) -> dict[str, np.ndarray]:
    p = softmax(logits / t)
    zmax = logits.max(1, keepdims=True)
    energy = (zmax + np.log(np.exp(logits - zmax).sum(1, keepdims=True)))[:, 0]
    sims = emb @ train_emb.T
    knn = -np.sort(-sims, axis=1)[:, :K].mean(1)
    return {"msp": p.max(1), "neg_entropy": (p * np.log(p + 1e-12)).sum(1), "energy": energy,
            "max_logit": logits.max(1), "knn": knn}


def on_clutter(x: np.ndarray, backgrounds: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Paste parts photographed on near-white onto cluttered photos. Returns (images, indices used)."""
    from scipy.ndimage import binary_fill_holes

    out, used = [], []
    for i, im in enumerate(x):
        white = im.min(2) >= 235
        border = np.r_[white[0], white[-1], white[:, 0], white[:, -1]]
        if border.mean() < 0.95:
            continue
        part = binary_fill_holes(~white)
        if not 0.05 < part.mean() < 0.9:
            continue
        bg = backgrounds[len(used) % len(backgrounds)]
        out.append(np.where(part[..., None], im, bg))
        used.append(i)
    return np.stack(out), np.array(used)


def auroc(id_s: np.ndarray, ood_s: np.ndarray) -> float:
    from sklearn.metrics import roc_auc_score

    return float(roc_auc_score(np.r_[np.ones(len(id_s)), np.zeros(len(ood_s))], np.r_[id_s, ood_s]))


def threshold_at_tpr(id_s: np.ndarray, tpr: float) -> float:
    return float(np.quantile(id_s, 1 - tpr))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--ood-dir", required=True, type=Path)
    ap.add_argument("--per-class", type=int, default=10)
    args = ap.parse_args()

    import tensorflow as tf
    from sklearn.linear_model import LogisticRegression

    from ml.training.data import load_split

    cfg = load_config()
    info = read_json(ARTIFACTS / MODEL / "model_info.json")
    mode, size = info["preprocessing"], info["image_size"]
    classes = [c["id"] for c in read_json(ARTIFACTS / MODEL / "class_mapping.json")["classes"]]
    tpr_target = float(cfg["ood"]["tpr_target"])
    cal = read_json(ARTIFACTS / "calibration.json")
    t = float(cal["models"][MODEL]["temperature"])

    model = tf.keras.models.load_model(ARTIFACTS / MODEL / "model.keras", compile=False)
    w, b = (a.astype("float64") for a in model.get_layer("predictions").get_weights())
    train_emb = np.load(ARTIFACTS / "similarity" / "embeddings.npy").astype("float32")
    train_emb /= np.linalg.norm(train_emb, axis=1, keepdims=True) + 1e-12

    clutter_dir = args.ood_dir / "BACKGROUND_Google"
    clutter = load_images(sorted(p for p in clutter_dir.iterdir() if p.suffix.lower() == ".jpg")[:200], size)
    proc = resolve(cfg["dataset"]["processed_dir"])
    sets: dict[str, dict] = {}
    for split in ("val", "test"):
        x, y = load_split(proc, split, classes, size)
        logits, emb = forward(model, w, b, x, mode)
        stored = np.load(CACHE / f"probs_{split}.npz")[MODEL]
        gap = float(np.abs(softmax(logits) - stored).max())
        if gap > 1e-3:
            raise RuntimeError(f"logits from GAP x dense do not reproduce the model output on {split} (max diff {gap})")
        sets["id_" + split] = {"s": scores(logits, emb, train_emb, t), "y": y, "pred": logits.argmax(1), "n": len(y)}
        if split == "test":
            xc, used = on_clutter(x, clutter)
            logits_c, emb_c = forward(model, w, b, xc, mode)
            sets["id_clutter"] = {"s": scores(logits_c, emb_c, train_emb, t), "y": y[used], "pred": logits_c.argmax(1), "n": len(used)}
        print(split, "ID done; logit check max diff", gap, flush=True)

    fit_files, rep_files, fit_c, rep_c = ood_files(args.ood_dir, args.per_class)
    for name, files in (("ood_val", fit_files), ("ood_test", rep_files)):
        logits, emb = forward(model, w, b, load_images(files, size), mode)
        sets[name] = {"s": scores(logits, emb, train_emb, t), "n": len(files),
                      "top_class": [classes[i] for i in logits.argmax(1)]}
        print(name, len(files), "done", flush=True)

    def stack(name):
        return np.stack([sets[name]["s"][f] for f in FEATURES], axis=1)

    xv = np.r_[stack("id_val"), stack("ood_val")]
    yv = np.r_[np.ones(sets["id_val"]["n"]), np.zeros(sets["ood_val"]["n"])]
    mu, sd = xv.mean(0), xv.std(0) + 1e-12
    lr = LogisticRegression(max_iter=2000).fit((xv - mu) / sd, yv)

    def combined(name):
        return lr.decision_function((stack(name) - mu) / sd)

    for name in sets:
        sets[name]["s"]["combined"] = combined(name)

    report = {}
    for f in FEATURES + ["combined"]:
        thr = threshold_at_tpr(sets["id_val"]["s"][f], tpr_target)
        id_t, ood_t = sets["id_test"]["s"][f], sets["ood_test"]["s"][f]
        acc = id_t >= thr
        ok = sets["id_test"]["pred"] == sets["id_test"]["y"]
        clt = sets["id_clutter"]
        acc_c, ok_c = clt["s"][f] >= thr, clt["pred"] == clt["y"]
        report[f] = {
            "clutter_accepted": round(float(acc_c.mean()), 4),
            "clutter_correct_but_rejected": round(float((ok_c & ~acc_c).mean()), 4),
            "auroc_test": round(auroc(id_t, ood_t), 4),
            "auroc_val": round(auroc(sets["id_val"]["s"][f], sets["ood_val"]["s"][f]), 4),
            "threshold": round(thr, 6),
            "id_test_coverage": round(float(acc.mean()), 4),
            "id_test_accuracy_accepted": round(float(ok[acc].mean()), 4),
            "ood_test_rejected": round(float((ood_t < thr).mean()), 4),
            "ood_accepted_test": round(float((ood_t >= thr).mean()), 4),
        }
    best = max(report, key=lambda f: report[f]["auroc_val"])  # chosen on fitting data only
    ood_test_top = sets["ood_test"]["top_class"]
    common = sorted({c: ood_test_top.count(c) for c in set(ood_test_top)}.items(), key=lambda kv: -kv[1])[:5]

    out = {
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "model": MODEL,
        "temperature": t,
        "tpr_target": tpr_target,
        "knn_k": K,
        "features": FEATURES,
        "gate": {"score": best, "threshold": report[best]["threshold"], "tpr_target": tpr_target,
                 "standardise_mean": mu.round(6).tolist(), "standardise_std": sd.round(6).tolist(),
                 "weights": lr.coef_[0].round(6).tolist(), "bias": round(float(lr.intercept_[0]), 6)},
        "scores": report,
        "data": {
            "id_fit": f"car-parts val split ({sets['id_val']['n']} images)",
            "id_report": f"car-parts test split ({sets['id_test']['n']} images)",
            "ood_source": "Caltech-101 (Kaggle mirror imbikramsaha/caltech-101, listed CC0); evaluation only",
            "ood_excluded_classes": sorted(EXCLUDE),
            "ood_fit": {"images": sets["ood_val"]["n"], "classes": len(fit_c)},
            "ood_report": {"images": sets["ood_test"]["n"], "classes": len(rep_c), "class_names": rep_c},
            "clutter_stress": {"images": sets["id_clutter"]["n"], "model_accuracy": round(float((sets["id_clutter"]["pred"] == sets["id_clutter"]["y"]).mean()), 4),
                               "how": "test photos on near-white backgrounds, cut out and pasted onto BACKGROUND_Google photos (synthetic)"},
            "per_class_cap": args.per_class,
        },
        "ood_test_most_common_forced_class": [{"class_id": c, "count": n} for c, n in common],
        "limits": "Far-OOD only (everyday objects). Car parts outside the 50 classes were not available as a labelled set, "
                  "so rejection of unsupported car parts is not measured.",
    }
    write_json(ARTIFACTS / "ood.json", out)
    for f, r in report.items():
        print(f"{f:12s} AUROC test {r['auroc_test']:.3f}  ID cov {r['id_test_coverage']:.3f} acc {r['id_test_accuracy_accepted']:.3f}  OOD rejected {r['ood_test_rejected']:.3f}  clutter accepted {r['clutter_accepted']:.3f}, correct-but-rejected {r['clutter_correct_but_rejected']:.3f}")
    print(out["data"]["clutter_stress"])
    print("gate:", best)


if __name__ == "__main__":
    main()
