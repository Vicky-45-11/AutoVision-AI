"""Calibrated confidence and the Smart Model Router.

Both read ml/artifacts/calibration.json, written by ml/evaluation/calibrate.py:
  * a temperature per model, fitted on the validation split, that turns softmax scores into calibrated confidences;
  * a "high reliability" cut per model: the lowest calibrated confidence at which accepted VALIDATION
    predictions were at least 99% correct;
  * router policies (fast model first, escalate when unsure) whose thresholds were chosen on validation
    and whose accuracy and latency were measured on the held-out test split.

Without that file every function falls back to raw softmax and the router to the default model, and
the responses say so.
"""
from __future__ import annotations

import json
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path

import numpy as np

from app.services.inference import Prediction, classify

EPS = 1e-12
MODES = ("auto", "fast", "balanced", "accurate", "research", "manual")
# Which validated policy each mode uses: (first model, escalation target)
POLICY_FOR = {"auto": ("efficientnet_b0", "ensemble"), "balanced": ("efficientnet_b0", "ensemble"),
              "fast": ("mobilenet_v3", "efficientnet_b0")}
UNRELIABLE_BELOW = 0.5
UNRELIABLE_MESSAGE = "This image could not be reliably identified using the currently supported component classes."


@lru_cache(maxsize=4)
def _load(path: str, mtime: float) -> dict | None:
    with open(path, "r", encoding="utf-8") as fh:
        return json.load(fh)


def calibration(artifacts_dir: Path) -> dict | None:
    p = artifacts_dir / "calibration.json"
    return _load(str(p), p.stat().st_mtime) if p.exists() else None


def temperature(cal: dict | None, model_id: str) -> float | None:
    m = (cal or {}).get("models", {}).get(model_id)
    return float(m["temperature"]) if m else None


def calibrate(probs: np.ndarray, t: float | None) -> np.ndarray:
    if not t:
        return probs
    z = np.log(probs + EPS) / t
    z -= z.max()
    e = np.exp(z)
    return e / e.sum()


@dataclass
class Reliability:
    band: str                    # "high" | "review" | "unreliable"
    calibrated: bool
    high_threshold: float | None
    message: str | None

    def as_dict(self) -> dict:
        return {"band": self.band, "calibrated": self.calibrated, "high_threshold": self.high_threshold, "message": self.message}


def reliability(cal: dict | None, model_id: str, probs: np.ndarray, *, min_conf: float, min_margin: float) -> Reliability:
    srt = np.sort(probs)[::-1]
    conf = float(srt[0])
    m = (cal or {}).get("models", {}).get(model_id)
    if not m:  # no calibration: keep the original fixed-threshold rule
        margin = float(srt[0] - srt[1]) if len(srt) > 1 else conf
        if conf < min_conf:
            return Reliability("unreliable", False, None, UNRELIABLE_MESSAGE)
        if margin < min_margin:
            return Reliability("review", False, None, f"The top two classes are only {margin:.0%} apart, so the model cannot separate them reliably.")
        return Reliability("high", False, None, None)
    thr = float(m["reject_threshold"])
    target = m.get("reject_threshold_target", 0.99)
    if conf < UNRELIABLE_BELOW:
        return Reliability("unreliable", True, thr, f"{UNRELIABLE_MESSAGE} The calibrated confidence is {conf:.0%}, so the "
                                                    "image may show an unsupported part, several parts or an unclear view.")
    if conf < thr:
        return Reliability("review", True, thr, f"Probably right, but below the high-reliability band ({thr:.0%}, where "
                                                f"{target:.0%} of validation predictions were correct). Compare the alternatives.")
    return Reliability("high", True, thr, None)


@dataclass
class Routed:
    entry: object
    pred: Prediction
    probs: np.ndarray            # calibrated where possible
    mode: str
    reason: str
    steps: list[dict] = field(default_factory=list)
    agreement: dict | None = None
    policy: dict | None = None

    def as_dict(self) -> dict:
        return {"mode": self.mode, "final_model": self.entry.id, "reason": self.reason, "steps": self.steps,
                "agreement": self.agreement, "policy": self.policy}


def _policy(cal: dict | None, first: str, second: str) -> dict | None:
    for p in (cal or {}).get("router_policies", []):
        if p["first"] == first and p["escalate_to"] == second:
            return p
    return None


def _run(entry, rgb, cal):
    pred = classify(entry, rgb)
    return pred, calibrate(pred.probs, temperature(cal, entry.id))


def _step(entry, probs, pred, action: str) -> dict:
    i = int(np.argmax(probs))
    return {"model_id": entry.id, "model_name": entry.info["display_name"], "class_id": entry.classes[i]["id"],
            "confidence": round(float(probs[i]), 4), "inference_ms": round(pred.inference_ms, 2), "action": action}


def route(reg, mode: str, rgb: np.ndarray, manual_entry=None) -> Routed:
    cal = calibration(reg.artifacts_dir)
    if mode not in MODES:
        raise ValueError(f"unknown mode {mode}")

    if mode == "manual" or (mode in POLICY_FOR and cal is None):
        entry = manual_entry or reg.get(None)
        pred, probs = _run(entry, rgb, cal)
        why = "You picked this model." if mode == "manual" else "No calibration file found, so the default model was used."
        return Routed(entry, pred, probs, mode, why, [_step(entry, probs, pred, "final")])

    if mode == "accurate":
        entry = reg.get("ensemble") if "ensemble" in reg.entries else reg.get(None)
        pred, probs = _run(entry, rgb, cal)
        return Routed(entry, pred, probs, mode, f"Maximum accuracy always runs {entry.info['display_name']}, the most "
                      "accurate configuration on the test split.", [_step(entry, probs, pred, "final")])

    if mode == "research":
        runs = []
        for mid in ("custom_cnn", "mobilenet_v3", "efficientnet_b0", "resnet50"):
            if mid in reg.entries:
                e = reg.get(mid)
                p, pr = _run(e, rgb, cal)
                runs.append((e, p, pr))
        votes: dict[str, int] = {}
        for e, _, pr in runs:
            cid = e.classes[int(np.argmax(pr))]["id"]
            votes[cid] = votes.get(cid, 0) + 1
        entry = reg.get("ensemble") if "ensemble" in reg.entries else runs[-1][0]
        pred, probs = _run(entry, rgb, cal)
        top = max(votes.items(), key=lambda kv: kv[1])
        steps = [_step(e, pr, p, "compared") for e, p, pr in runs] + [_step(entry, probs, pred, "final")]
        label = {c["id"]: c["label"] for c in entry.classes}
        tally = ", ".join(f"{label.get(k, k)} {v}" for k, v in sorted(votes.items(), key=lambda kv: -kv[1]))
        final = label.get(entry.classes[int(np.argmax(probs))]["id"])
        verdict = "all agree" if top[1] == len(runs) else f"at most {top[1]} of {len(runs)} agree"
        return Routed(entry, pred, probs, mode, f"Research mode ran every model ({verdict}). Votes: {tally}. "
                      f"The final answer is the ensemble's: {final}.", steps,
                      agreement={"votes": votes, "agree": top[1], "models": len(runs)})

    first_id, second_id = POLICY_FOR[mode]
    policy = _policy(cal, first_id, second_id)
    if policy is None or first_id not in reg.entries or second_id not in reg.entries:
        entry = reg.get(None)
        pred, probs = _run(entry, rgb, cal)
        return Routed(entry, pred, probs, mode, "The validated routing policy is unavailable, so the default model was used.",
                      [_step(entry, probs, pred, "final")])
    first = reg.get(first_id)
    p1, pr1 = _run(first, rgb, cal)
    conf = float(pr1.max())
    thr = float(policy["threshold"])
    summary = {k: policy[k] for k in ("threshold", "test_accuracy", "test_escalation_rate", "expected_latency_ms")}
    if conf >= thr:
        return Routed(first, p1, pr1, mode, f"{first.info['display_name']} was {conf:.0%} sure (calibrated), at or above the "
                      f"{thr:.0%} escalation threshold, so its answer was kept.", [_step(first, pr1, p1, "final")], policy=summary)
    second = reg.get(second_id)
    p2, pr2 = _run(second, rgb, cal)
    return Routed(second, p2, pr2, mode, f"{first.info['display_name']} was only {conf:.0%} sure (calibrated), below the "
                  f"{thr:.0%} threshold, so the image was escalated to {second.info['display_name']}.",
                  [_step(first, pr1, p1, "escalated"), _step(second, pr2, p2, "final")], policy=summary)
