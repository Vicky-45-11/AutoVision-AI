"""End-to-end analysis of one image: validate, classify, explain, store."""
from __future__ import annotations

import base64
import json
import time
import uuid
from collections.abc import Callable
from datetime import datetime, timezone
from functools import lru_cache
from pathlib import Path

from sqlalchemy.orm import Session

from app.core.config import Settings
from app.database.models import Analysis
from app.services.gradcam import gradcam
from app.services.inference import top_k
from app.services.model_registry import ModelEntry
from app.services.preprocessing import DecodedImage, decode_upload, encode_jpeg, encode_png
from app.services.router import Reliability, calibration, reliability, route
from app.services.unknown import GATE_MODEL, UNKNOWN_MESSAGE, assess

DATA_DIR = Path(__file__).resolve().parents[1] / "data"


@lru_cache
def knowledge() -> dict:
    with open(DATA_DIR / "components.json", "r", encoding="utf-8") as fh:
        return json.load(fh)


def display_label(class_id: str, fallback: str) -> str:
    return knowledge()["components"].get(class_id, {}).get("name", fallback)


def data_url(png: bytes) -> str:
    return "data:image/png;base64," + base64.b64encode(png).decode("ascii")


def validate(settings: Settings, data: bytes, mime: str | None) -> tuple[DecodedImage, float]:
    t = time.perf_counter()
    img = decode_upload(data, mime, max_bytes=int(settings.max_upload_mb * 1e6),
                        min_side=settings.min_image_side, max_side=settings.max_image_side)
    return img, (time.perf_counter() - t) * 1000


def analyse(settings: Settings, entry: ModelEntry, img: DecodedImage, validate_ms: float, *,
            filename: str | None, explain: bool, save: bool, save_images: bool, db: Session | None,
            source: str = "studio", batch_id: str | None = None,
            on_stage: Callable[[str, dict], None] | None = None, reg=None, mode: str = "manual") -> dict:
    stage = on_stage or (lambda *_: None)
    t0 = time.perf_counter()
    stage("inference", {})
    if reg is None:  # callers without a registry keep the single-model path
        from types import SimpleNamespace
        reg = SimpleNamespace(artifacts_dir=settings.artifacts_dir, entries={entry.id: entry}, get=lambda _m: entry)
        mode = "manual"
    routed = route(reg, mode, img.rgb, manual_entry=entry)
    entry, pred, probs = routed.entry, routed.pred, routed.probs
    cal = calibration(settings.artifacts_dir)
    dist = top_k(entry, probs, len(entry.classes))  # full distribution, sorted (calibrated when available)
    for t in dist:
        t["label"] = display_label(t["class_id"], t["label"])
    tops = dist[:5]
    best = tops[0]
    rel = reliability(cal, entry.id, probs, min_conf=settings.min_confidence, min_margin=settings.min_margin)
    unknown = assess(settings.artifacts_dir, reg.entries.get(GATE_MODEL), img.rgb)
    if unknown["status"] == "evaluated" and not unknown["accepted"]:
        rel = Reliability("unreliable", rel.calibrated, rel.high_threshold, UNKNOWN_MESSAGE)
    low, warning = rel.band != "high", rel.message
    raw_top = round(float(pred.probs[best["index"]]), 6)
    stage("inference_done", {"inference_ms": round(pred.inference_ms, 2)})

    cam = None
    if explain:
        stage("explain", {})
        cam = gradcam(entry, pred.model_input, img.rgb, best["index"])
        stage("explain_done", {"gradcam_ms": round(cam.ms, 2)})

    created = datetime.now(timezone.utc)
    analysis_id = str(uuid.uuid4()) if save else None
    thumb_rel = cam_rel = None
    if save and save_images:
        folder = settings.storage_dir / "images"
        folder.mkdir(parents=True, exist_ok=True)
        thumb_rel = f"{analysis_id}_thumb.jpg"
        (folder / thumb_rel).write_bytes(encode_jpeg(img.rgb, max_side=384))
        if cam is not None:
            cam_rel = f"{analysis_id}_gradcam.jpg"
            (folder / cam_rel).write_bytes(encode_jpeg(cam.overlay_rgb, max_side=768))

    if save and db is not None:
        db.add(Analysis(
            id=analysis_id, created_at=created, source=source, batch_id=batch_id, filename=filename,
            model_id=entry.id, model_version=entry.info["version"], predicted_class=best["class_id"],
            predicted_label=best["label"], confidence=best["probability"], low_confidence=low, top_predictions=tops,
            inference_ms=round(pred.inference_ms, 2), preprocess_ms=round(pred.preprocess_ms, 2),
            gradcam_ms=round(cam.ms, 2) if cam else None, image_width=img.width, image_height=img.height,
            thumbnail_path=thumb_rel, gradcam_path=cam_rel, gradcam_summary=cam.summary if cam else None,
        ))
        db.commit()

    total_ms = validate_ms + (time.perf_counter() - t0) * 1000
    return {
        "analysis_id": analysis_id,
        "saved": bool(save and db is not None),
        "filename": filename,
        "predicted_class": best["class_id"],
        "predicted_label": best["label"],
        "confidence": best["probability"],
        "low_confidence": low,
        "warning": warning,
        "reliability": rel.as_dict(),
        "raw_softmax": raw_top,
        "routing": routed.as_dict(),
        "unknown": unknown,
        "top_predictions": tops,
        "distribution": dist,
        "model_id": entry.id,
        "model_name": entry.info["display_name"],
        "model_version": entry.info["version"],
        "image_width": img.width,
        "image_height": img.height,
        "timings": {
            "validate_ms": round(validate_ms, 2),
            "preprocess_ms": round(pred.preprocess_ms, 2),
            "inference_ms": round(pred.inference_ms, 2),
            "gradcam_ms": round(cam.ms, 2) if cam else None,
            "total_ms": round(total_ms, 2),
        },
        "created_at": created,
        "gradcam": {
            "class_id": best["class_id"], "label": best["label"], "layer": cam.layer,
            "heatmap_png": data_url(encode_png(cam.heatmap_rgb)), "overlay_png": data_url(encode_png(cam.overlay_rgb)),
            "summary": cam.summary,
        } if cam else None,
        "gradcam_url": f"/api/files/{cam_rel}" if cam_rel else None,
        "thumbnail_url": f"/api/files/{thumb_rel}" if thumb_rel else None,
    }
