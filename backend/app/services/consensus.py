"""Multi-View Consensus: several photographs of one component, combined into one answer.

Each view is validated, measured for quality and classified on its own. The per-view results are
kept as they were. The combined answer is a quality-weighted average of the calibrated probability
vectors of the usable views:

    P = sum_i w_i * p_i / sum_i w_i        (sum over usable views only)

Quality weights (measured from the pixels; the thresholds are heuristics and are NOT validated on data)
- blurry: variance of the Laplacian below MIN_SHARPNESS (image scaled to at most 512 px first)
- underexposed / overexposed: mean grey level below UNDER or above OVER
  These three make a view unusable: weight 0, still shown, never used in the combined answer.
- low_contrast: grey-level standard deviation below LOW_CONTRAST: usable, weight 0.5
- otherwise weight 1.0

Agreement and conflict
- agreement: share of usable views whose top class equals the combined top class
- conflicting view: usable, top class differs from the combined one, and its own confidence is at least CONFLICT_CONF

Limits: no multi-view labelled dataset exists in this project, so this module makes no accuracy claim
for multi-view use. The aggregation is a design choice, and it is tested for its arithmetic only.
"""
from __future__ import annotations

import numpy as np

from app.services.analysis import display_label
from app.services.router import calibration, reliability, route

MAX_VIEWS = 8
MIN_SHARPNESS = 50.0      # heuristic, Laplacian variance at <= 512 px
UNDER, OVER = 35.0, 225.0 # heuristic, mean grey level 0..255
LOW_CONTRAST = 18.0       # heuristic, grey-level standard deviation
CONFLICT_CONF = 0.5
HARD_FLAGS = {"blurry", "underexposed", "overexposed"}


def quality(rgb: np.ndarray) -> dict:
    import cv2

    h, w = rgb.shape[:2]
    scale = min(1.0, 512 / max(h, w))
    small = cv2.resize(rgb, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA) if scale < 1 else rgb
    gray = cv2.cvtColor(np.ascontiguousarray(small), cv2.COLOR_RGB2GRAY).astype(np.float64)
    sharp = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    mean, std = float(gray.mean()), float(gray.std())
    flags = []
    if sharp < MIN_SHARPNESS:
        flags.append("blurry")
    if mean < UNDER:
        flags.append("underexposed")
    if mean > OVER:
        flags.append("overexposed")
    if std < LOW_CONTRAST:
        flags.append("low_contrast")
    usable = not (set(flags) & HARD_FLAGS)
    weight = 0.0 if not usable else (0.5 if "low_contrast" in flags else 1.0)
    return {"sharpness": round(sharp, 2), "mean_luma": round(mean, 2), "contrast": round(std, 2),
            "flags": flags, "usable": usable, "weight": weight}


def _entropy(p: np.ndarray) -> float:
    return float(-(p * np.log(p + 1e-12)).sum())


def aggregate(views: list[dict], class_ids: list[str], model_id: str, cal: dict | None) -> dict:
    """Pure arithmetic over per-view results. Each view has: index, filename, probs (or None), quality, error."""
    usable = [v for v in views if v["probs"] is not None and v["quality"]["usable"]]
    base = {"views_received": len(views), "views_usable": len(usable)}
    if not usable:
        return {**base, "status": "none", "combined": None, "per_view": views, "agreement": None,
                "conflicting_views": [], "uncertainty_spread": None, "most_informative_view": None,
                "answer_withheld": False, "suggest_another_angle": True,
                "suggestion": "No view passed the quality checks. Try a brighter, sharper and closer photograph."}

    w = np.array([v["quality"]["weight"] for v in usable], dtype=np.float64)
    P = np.stack([v["probs"] for v in usable]).astype(np.float64)
    combined = (w[:, None] * P).sum(0) / w.sum()
    top = int(np.argmax(combined))
    conf = float(combined[top])

    for v in views:
        if v["probs"] is None or not v["quality"]["usable"]:
            v["top_class"] = None
            v["entropy"] = None
            continue
        p = v["probs"]
        i = int(np.argmax(p))
        v["top_class"] = class_ids[i]
        v["top_probability"] = round(float(p[i]), 6)
        v["entropy"] = round(_entropy(p), 6)
        v["in_combined"] = True

    agree = sum(1 for v in usable if int(np.argmax(v["probs"])) == top) / len(usable)
    conflicts = [
        {"index": v["index"], "filename": v["filename"], "class_id": v["top_class"], "probability": v["top_probability"]}
        for v in usable if int(np.argmax(v["probs"])) != top and float(v["probs"].max()) >= CONFLICT_CONF
    ]
    ent = [v["entropy"] for v in usable]
    most = min(usable, key=lambda v: v["entropy"])
    single = len(usable) == 1
    margin = float(np.sort(combined)[-1] - np.sort(combined)[-2]) if len(combined) > 1 else 1.0
    if conflicts:
        # Views of different components cannot be combined into one answer: withhold the label.
        status = "conflicting"
        rel = {"band": "unreliable", "calibrated": False, "high_threshold": None,
               "message": "The usable views point to different components, so there is no single answer. "
                          "Check that every photograph shows the same component."}
        note = "Add photographs of the same component, or remove the photograph that shows a different part."
    else:
        status = "single_view" if single else "consensus"
        r = reliability(cal, model_id, combined, min_conf=0.55, min_margin=0.15)
        rel = r.as_dict()
        if margin < 0.15 and not single:
            rel = {"band": "unreliable", "calibrated": r.calibrated, "high_threshold": r.high_threshold,
                   "message": "The two leading classes are too close to separate, so the combined answer is not reliable."}
        if single:
            note = "Only one view passed the quality checks. Add a second angle to check the answer."
        elif rel["band"] != "high":
            note = "The combined answer is not in the high band. Another angle may help."
        else:
            note = None
    suggest = status != "consensus" or rel["band"] != "high"
    return {
        **base, "status": status, "answer_withheld": status == "conflicting",
        "combined": {"class_id": class_ids[top], "probability": round(conf, 6), "margin": round(margin, 6),
                     "reliability": rel,
                     "distribution": [{"class_id": class_ids[i], "probability": round(float(combined[i]), 6)}
                                      for i in np.argsort(-combined)[:5]]},
        "per_view": views, "agreement": round(agree, 4), "conflicting_views": conflicts,
        "uncertainty_spread": round(max(ent) - min(ent), 6),
        "most_informative_view": {"index": most["index"], "filename": most["filename"], "entropy": most["entropy"]},
        "suggest_another_angle": suggest, "suggestion": note,
        "weights": [round(float(x), 3) for x in w],
    }


def run(settings, reg, entry, items: list[tuple[str, object, str | None]]) -> dict:
    """items: (filename, DecodedImage or None, error or None). Each usable view is classified by `entry`."""
    class_ids = [c["id"] for c in entry.classes]
    views = []
    for i, (name, img, err) in enumerate(items):
        if img is None:
            views.append({"index": i, "filename": name, "probs": None, "quality": {"usable": False, "weight": 0.0, "flags": [], "reason": err}, "error": err})
            continue
        q = quality(img.rgb)
        if not q["usable"]:
            views.append({"index": i, "filename": name, "probs": None, "quality": q, "error": None,
                          "width": img.width, "height": img.height})
            continue
        routed = route(reg, "manual", img.rgb, manual_entry=entry)
        views.append({"index": i, "filename": name, "probs": routed.probs, "quality": q, "error": None,
                      "width": img.width, "height": img.height})
    out = aggregate(views, class_ids, entry.id, _cal(settings))
    for v in out["per_view"]:
        v.pop("probs", None)
    if out["combined"]:
        out["combined"]["label"] = display_label(out["combined"]["class_id"], out["combined"]["class_id"])
        for d in out["combined"]["distribution"]:
            d["label"] = display_label(d["class_id"], d["class_id"])
    out["model_id"] = entry.id
    out["model_name"] = entry.info["display_name"]
    return out


def _cal(settings):
    return calibration(settings.artifacts_dir)
