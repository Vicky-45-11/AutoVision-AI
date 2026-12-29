"""Re-verify reported accuracy, calibrate confidence and fit the Smart Model Router.

Everything here is fitted on the VALIDATION split and reported on the held-out TEST split,
so no number in the output was tuned on the data it is measured on.

Steps
1. Run every trained model on val and test (cached in ml/artifacts/calibration/probs_<split>.npz).
2. Re-compute test accuracy and compare it with the stored metrics.json (audit check).
3. Temperature scaling per model: T minimises validation negative log-likelihood.
   The models end in softmax, so log p = logits + c and softmax(log p / T) is exact temperature scaling.
4. Expected Calibration Error (15 equal-width bins) on test, before and after.
5. Rejection threshold per model: the lowest calibrated-confidence cut whose accepted VALIDATION
   predictions reach the target accuracy (default 99%). Reported on test as coverage and accuracy.
6. Router policies: start with a fast model and escalate to a stronger one only when the calibrated
   confidence is below a threshold chosen on validation. Test accuracy and expected latency are reported
   with the per-model latencies measured by evaluate.py.

Usage: python -m ml.evaluation.calibrate
Writes ml/artifacts/calibration.json
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone

import numpy as np
from scipy.optimize import minimize_scalar

from ml.common import ARTIFACTS, load_config, preprocess_batch, read_json, resolve, write_json

MODELS = ["custom_cnn", "mobilenet_v3", "efficientnet_b0", "resnet50"]
ENSEMBLE = ["mobilenet_v3", "efficientnet_b0", "resnet50"]
CACHE = ARTIFACTS / "calibration"
EPS = 1e-12


def predict_all(split: str) -> tuple[dict[str, np.ndarray], np.ndarray]:
    path = CACHE / f"probs_{split}.npz"
    if path.exists():
        d = np.load(path)
        return {m: d[m] for m in MODELS if m in d}, d["y"]
    import tensorflow as tf

    from ml.training.data import load_split

    cfg = load_config()
    out, y_ref = {}, None
    for m in MODELS:
        info = read_json(ARTIFACTS / m / "model_info.json")
        classes = [c["id"] for c in read_json(ARTIFACTS / m / "class_mapping.json")["classes"]]
        x, y = load_split(resolve(cfg["dataset"]["processed_dir"]), split, classes, info["image_size"])
        if y_ref is not None and not np.array_equal(y, y_ref):
            raise RuntimeError("models disagree on label order")
        y_ref = y
        model = tf.keras.models.load_model(ARTIFACTS / m / "model.keras", compile=False)
        out[m] = model.predict(preprocess_batch(x, info["preprocessing"]), batch_size=64, verbose=0).astype("float64")
        print(split, m, "done", flush=True)
        del model
        tf.keras.backend.clear_session()
    CACHE.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(path, y=y_ref, **out)
    return out, y_ref


def with_ensemble(p: dict[str, np.ndarray]) -> dict[str, np.ndarray]:
    return {**p, "ensemble": np.mean([p[m] for m in ENSEMBLE], axis=0)}


def scale(probs: np.ndarray, t: float) -> np.ndarray:
    z = np.log(probs + EPS) / t
    z -= z.max(1, keepdims=True)
    e = np.exp(z)
    return e / e.sum(1, keepdims=True)


def nll(probs: np.ndarray, y: np.ndarray) -> float:
    return float(-np.mean(np.log(probs[np.arange(len(y)), y] + EPS)))


def fit_temperature(probs: np.ndarray, y: np.ndarray) -> float:
    res = minimize_scalar(lambda t: nll(scale(probs, t), y), bounds=(0.05, 10.0), method="bounded")
    return float(res.x)


def ece(probs: np.ndarray, y: np.ndarray, bins: int = 15) -> float:
    conf, pred = probs.max(1), probs.argmax(1)
    edges = np.linspace(0, 1, bins + 1)
    total = 0.0
    for lo, hi in zip(edges[:-1], edges[1:]):
        m = (conf > lo) & (conf <= hi)
        if m.any():
            total += m.mean() * abs((pred[m] == y[m]).mean() - conf[m].mean())
    return float(total)


def reliability(probs: np.ndarray, y: np.ndarray, bins: int = 10) -> list[dict]:
    conf, pred = probs.max(1), probs.argmax(1)
    edges = np.linspace(0, 1, bins + 1)
    rows = []
    for lo, hi in zip(edges[:-1], edges[1:]):
        m = (conf > lo) & (conf <= hi)
        if m.any():
            rows.append({"lo": round(float(lo), 2), "hi": round(float(hi), 2), "count": int(m.sum()),
                         "confidence": round(float(conf[m].mean()), 4), "accuracy": round(float((pred[m] == y[m]).mean()), 4)})
    return rows


def pick_threshold(probs: np.ndarray, y: np.ndarray, target: float) -> float:
    """Lowest confidence cut whose accepted predictions reach `target` accuracy (on the data given)."""
    conf, ok = probs.max(1), probs.argmax(1) == y
    for c in np.unique(np.round(conf, 4)):
        acc = ok[conf >= c].mean() if (conf >= c).any() else 1.0
        if acc >= target:
            return float(c)
    return 1.0


def selective(probs: np.ndarray, y: np.ndarray, thr: float) -> dict:
    conf, ok = probs.max(1), probs.argmax(1) == y
    acc_mask = conf >= thr
    return {"coverage": round(float(acc_mask.mean()), 4),
            "accuracy_accepted": round(float(ok[acc_mask].mean()), 4) if acc_mask.any() else None,
            "accuracy_rejected": round(float(ok[~acc_mask].mean()), 4) if (~acc_mask).any() else None,
            "rejected": int((~acc_mask).sum())}


def route(first: np.ndarray, second: np.ndarray, thr: float) -> tuple[np.ndarray, np.ndarray]:
    esc = first.max(1) < thr
    return np.where(esc[:, None], second, first), esc


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--target", type=float, default=0.99, help="accuracy target for accepted predictions")
    args = ap.parse_args()

    pv, yv = predict_all("val")
    pt, yt = predict_all("test")
    pv, pt = with_ensemble(pv), with_ensemble(pt)

    latency = {m: read_json(ARTIFACTS / m / "metrics.json")["latency"]["median_ms"] for m in MODELS}
    latency["ensemble"] = round(sum(latency[m] for m in ENSEMBLE), 2)

    models, temps = {}, {}
    for m in [*MODELS, "ensemble"]:
        stored_path = ARTIFACTS / m / "metrics.json"
        stored = read_json(stored_path)["test_accuracy"] if stored_path.exists() else None
        acc = float((pt[m].argmax(1) == yt).mean())
        t = fit_temperature(pv[m], yv)
        temps[m] = t
        cal_v, cal_t = scale(pv[m], t), scale(pt[m], t)
        thr = pick_threshold(cal_v, yv, args.target)
        models[m] = {
            "test_accuracy_recomputed": round(acc, 4),
            "test_accuracy_stored": stored,
            "matches_stored": stored is None or abs(acc - stored) < 5e-4,
            "val_accuracy": round(float((pv[m].argmax(1) == yv).mean()), 4),
            "temperature": round(t, 4),
            "test_nll": {"before": round(nll(pt[m], yt), 4), "after": round(nll(cal_t, yt), 4)},
            "test_ece": {"before": round(ece(pt[m], yt), 4), "after": round(ece(cal_t, yt), 4)},
            "reliability_test_after": reliability(cal_t, yt),
            "reject_threshold": round(thr, 4),
            "reject_threshold_target": args.target,
            "selective_test": selective(cal_t, yt, thr),
            "latency_ms": latency[m],
        }
        print(m, {k: models[m][k] for k in ("test_accuracy_recomputed", "matches_stored", "temperature", "test_ece", "reject_threshold")})

    # Router: fast model first, escalate to the ensemble when calibrated confidence is low.
    policies = []
    for first, second in [("mobilenet_v3", "ensemble"), ("efficientnet_b0", "ensemble"), ("mobilenet_v3", "efficientnet_b0")]:
        fv, sv = scale(pv[first], temps[first]), scale(pv[second], temps[second])
        ft, st = scale(pt[first], temps[first]), scale(pt[second], temps[second])
        best = None
        for thr in np.round(np.arange(0.30, 0.999, 0.01), 2):
            out_v, esc_v = route(fv, sv, thr)
            acc_v = float((out_v.argmax(1) == yv).mean())
            cost_v = latency[first] + esc_v.mean() * latency[second]
            # smallest threshold that gets within 0.5 pt of the stronger model on validation
            if acc_v >= float((sv.argmax(1) == yv).mean()) - 0.005:
                best = (float(thr), acc_v, cost_v)
                break
        if best is None:
            continue
        thr = best[0]
        out_t, esc_t = route(ft, st, thr)
        policies.append({
            "first": first, "escalate_to": second, "threshold": thr,
            "val_accuracy": round(best[1], 4),
            "test_accuracy": round(float((out_t.argmax(1) == yt).mean()), 4),
            "test_escalation_rate": round(float(esc_t.mean()), 4),
            "expected_latency_ms": round(latency[first] + float(esc_t.mean()) * latency[second], 2),
            "baseline_first": {"test_accuracy": models[first]["test_accuracy_recomputed"], "latency_ms": latency[first]},
            "baseline_second": {"test_accuracy": models[second]["test_accuracy_recomputed"], "latency_ms": latency[second]},
        })
        print("router", policies[-1])

    write_json(ARTIFACTS / "calibration.json", {
        "method": "temperature scaling fitted on validation NLL; thresholds chosen on validation; all reported numbers on test",
        "val_images": int(len(yv)), "test_images": int(len(yt)),
        "ensemble_members": ENSEMBLE,
        "models": models,
        "router_policies": policies,
        "latency_note": "median single-image CPU latency from metrics.json (4 vCPU); ensemble = sum of members",
        "created_at": datetime.now(timezone.utc).isoformat(),
    })


if __name__ == "__main__":
    main()
