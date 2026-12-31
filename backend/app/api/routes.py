from __future__ import annotations

import asyncio
import base64
import json
import time
import re
import uuid
from datetime import datetime, timedelta, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from pydantic import BaseModel, Field
import numpy as np
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.database.models import Analysis
from app.database.session import SessionLocal, get_db
from app.schemas.api import (BatchResponse, CompareResponse, HistoryDetail, HistoryItem, HistoryPage, ModelSummary,
                             PredictionResponse)
from app.services.router import MODES as ROUTER_MODES, POLICY_FOR, calibration
from app.services.analysis import analyse, knowledge, validate
from app.services.gradcam import gradcam
from app.services.inference import classify
from app.services.model_registry import KNOWN_MODELS, ModelRegistry
from app.services.preprocessing import ImageValidationError, encode_png
from app.services.analysis import data_url, display_label
from app.services import lab
from app.services import consensus as consensus_svc
from app.services.perturbations import BY_ID as CORRUPTION_IDS

router = APIRouter()
SettingsDep = Annotated[Settings, Depends(get_settings)]
DbDep = Annotated[Session, Depends(get_db)]


def registry(request: Request) -> ModelRegistry:
    return request.app.state.registry


RegistryDep = Annotated[ModelRegistry, Depends(registry)]


def _entry(reg: ModelRegistry, model_id: str | None):
    try:
        return reg.get(model_id)
    except KeyError:
        if not reg.entries:
            raise HTTPException(503, "No trained model artifacts are installed. Run the training pipeline in /ml.")
        raise HTTPException(404, f"Model '{model_id}' is not available. Available: {sorted(reg.entries)}")


def _check_mode(mode: str) -> None:
    if mode not in ROUTER_MODES:
        raise HTTPException(422, f"Unknown mode '{mode}'. Use one of: {', '.join(ROUTER_MODES)}.")


@router.get("/api/router", tags=["models"])
def router_info(reg: RegistryDep):
    """Calibration and Smart Model Router policies, as measured by ml/evaluation/calibrate.py."""
    cal = calibration(reg.artifacts_dir)
    if cal is None:
        return {"available": False, "modes": list(ROUTER_MODES), "detail": "Run python -m ml.evaluation.calibrate to create calibration.json."}
    models = {k: {f: v[f] for f in ("temperature", "test_ece", "test_nll", "reject_threshold", "reject_threshold_target",
                                    "selective_test", "latency_ms", "test_accuracy_recomputed", "test_accuracy_stored",
                                    "matches_stored", "reliability_test_after")}
              for k, v in cal["models"].items()}
    return {"available": True, "modes": list(ROUTER_MODES), "mode_policies": {k: list(v) for k, v in POLICY_FOR.items()},
            "method": cal["method"], "val_images": cal["val_images"], "test_images": cal["test_images"],
            "models": models, "policies": cal["router_policies"], "latency_note": cal["latency_note"]}


async def _read_upload(file: UploadFile, settings: Settings) -> bytes:
    limit = int(settings.max_upload_mb * 1e6)
    data = await file.read(limit + 1)
    if len(data) > limit:
        raise HTTPException(413, f"File exceeds the {settings.max_upload_mb:.0f} MB limit.")
    return data


def _safe_name(name: str | None) -> str | None:
    if not name:
        return None
    return re.sub(r"[^\w.\- ]", "_", name)[:200]


async def _timed(coro, settings: Settings):
    try:
        return await asyncio.wait_for(coro, timeout=settings.request_timeout_s)
    except asyncio.TimeoutError:
        raise HTTPException(504, "Analysis timed out.")


@router.get("/health", tags=["system"])
def health(reg: RegistryDep):
    return {"status": "ok", "models_available": sorted(reg.entries), "models_loaded": [m for m, e in reg.entries.items() if e.loaded],
            "default_model": reg.default_model}


@router.get("/api/models", response_model=list[ModelSummary], tags=["models"])
def list_models(reg: RegistryDep):
    out = []
    for mid, name in KNOWN_MODELS.items():
        e = reg.entries.get(mid)
        if not e:
            out.append(ModelSummary(id=mid, display_name=name, available=False, loaded=False, is_default=False))
            continue
        out.append(ModelSummary(id=mid, display_name=e.info["display_name"], available=True, loaded=e.loaded,
                                is_default=mid == reg.default_model, version=e.info["version"], image_size=e.info["image_size"],
                                num_classes=len(e.classes), params_total=e.info["params_total"],
                                gradcam_layer=e.info["gradcam_layer"], metrics=e.metrics))
    return out


@router.get("/api/components", tags=["knowledge"])
def components(reg: RegistryDep):
    kb = knowledge()
    supported = {c["id"] for c in reg.class_union()}
    items = [dict(v, supported=k in supported) for k, v in kb["components"].items()]
    return {"version": kb["version"], "systems": kb["systems"], "supported_count": len(supported), "components": items}


@router.get("/api/metrics", tags=["models"])
def metrics(reg: RegistryDep, model_id: str | None = None):
    """Full evaluation artefacts: metrics, per-class report, confusion matrix, history."""
    ids = [model_id] if model_id else list(reg.entries)
    out = {}
    for mid in ids:
        e = _entry(reg, mid)
        d = e.dir

        def read(name):
            p = d / name
            return json.loads(p.read_text()) if p.exists() else None

        summary = (d / "model_summary.txt").read_text() if (d / "model_summary.txt").exists() else None
        out[mid] = {"info": e.info, "metrics": e.metrics, "history": read("history.json"),
                    "classification_report": read("classification_report.json"),
                    "confusion_matrix": read("confusion_matrix.json"), "model_summary": summary}
    dataset = reg.artifacts_dir.parent / "datasets" / "processed" / "dataset_report.json"
    ds = json.loads(dataset.read_text()) if dataset.exists() else None
    if ds:
        ds = {k: ds[k] for k in ("source", "license", "files_valid", "near_duplicate_pairs", "images_after_dedup", "num_classes", "split_totals")}
    return {"models": out, "dataset": ds}


@router.post("/api/predict", response_model=PredictionResponse, tags=["inference"])
async def predict(settings: SettingsDep, reg: RegistryDep, db: DbDep, file: UploadFile = File(...),
                  model_id: str | None = Form(None), explain: bool = Form(True), save: bool = Form(True),
                  save_images: bool = Form(False), mode: str = Form("manual")):
    entry = _entry(reg, model_id)
    _check_mode(mode)
    data = await _read_upload(file, settings)
    try:
        img, vms = validate(settings, data, file.content_type)
    except ImageValidationError as exc:
        raise HTTPException(422, str(exc))
    return await _timed(run_in_threadpool(analyse, settings, entry, img, vms, filename=_safe_name(file.filename), explain=explain,
                                          save=save, save_images=save_images, db=db, reg=reg, mode=mode), settings)


@router.post("/api/consensus", tags=["inference"])
async def consensus(settings: SettingsDep, reg: RegistryDep, files: list[UploadFile] = File(...),
                    model_id: str | None = Form(None)):
    """Multi-View Consensus: 1 to 8 photographs of one component, classified per view and combined."""
    if not 1 <= len(files) <= consensus_svc.MAX_VIEWS:
        raise HTTPException(422, f"Send between 1 and {consensus_svc.MAX_VIEWS} photographs.")
    entry = _entry(reg, model_id)
    items = []
    for f in files:
        data = await _read_upload(f, settings)
        try:
            img, _ = validate(settings, data, f.content_type)
            items.append((_safe_name(f.filename), img, None))
        except ImageValidationError as exc:
            items.append((_safe_name(f.filename), None, str(exc)))
    return await _timed(run_in_threadpool(consensus_svc.run, settings, reg, entry, items), settings)


@router.post("/api/predict/stream", tags=["inference"])
async def predict_stream(settings: SettingsDep, reg: RegistryDep, file: UploadFile = File(...),
                         model_id: str | None = Form(None), explain: bool = Form(True), save: bool = Form(True),
                         save_images: bool = Form(False), mode: str = Form("manual")):
    """Same as /api/predict, streamed as NDJSON events as each real stage finishes."""
    entry = _entry(reg, model_id)
    _check_mode(mode)
    data = await _read_upload(file, settings)
    filename = _safe_name(file.filename)
    mime = file.content_type
    queue: asyncio.Queue = asyncio.Queue()
    loop = asyncio.get_running_loop()

    def emit(stage: str, payload: dict):
        loop.call_soon_threadsafe(queue.put_nowait, {"stage": stage, **payload})

    def work():
        db = SessionLocal()
        try:
            emit("validating", {})
            img, vms = validate(settings, data, mime)
            emit("validated", {"validate_ms": round(vms, 2), "width": img.width, "height": img.height})
            emit("preprocessing", {"image_size": entry.preprocessing["image_size"], "mode": entry.preprocessing["mode"]})
            result = analyse(settings, entry, img, vms, filename=filename, explain=explain, save=save,
                             save_images=save_images, db=db, on_stage=emit, reg=reg, mode=mode)
            emit("done", {"result": PredictionResponse(**result).model_dump(mode="json")})
        except ImageValidationError as exc:
            emit("error", {"status": 422, "detail": str(exc)})
        except Exception:  # noqa: BLE001
            import logging

            logging.getLogger("autovision.api").exception("stream analysis failed")
            emit("error", {"status": 500, "detail": "Analysis failed on the server."})
        finally:
            db.close()
            emit("_end", {})

    async def gen():
        task = loop.run_in_executor(None, work)
        while True:
            ev = await asyncio.wait_for(queue.get(), timeout=settings.request_timeout_s)
            if ev["stage"] == "_end":
                break
            yield json.dumps(ev) + "\n"
        await task

    return StreamingResponse(gen(), media_type="application/x-ndjson")


@router.post("/api/gradcam", tags=["explainability"])
async def gradcam_endpoint(settings: SettingsDep, reg: RegistryDep, file: UploadFile = File(...),
                           model_id: str | None = Form(None), class_id: str | None = Form(None),
                           alpha: float = Form(0.45)):
    """Grad-CAM for any class the model knows (defaults to the predicted class)."""
    entry = _entry(reg, model_id)
    data = await _read_upload(file, settings)
    try:
        img, _ = validate(settings, data, file.content_type)
    except ImageValidationError as exc:
        raise HTTPException(422, str(exc))
    if not 0.0 <= alpha <= 1.0:
        raise HTTPException(422, "alpha must be between 0 and 1")

    def work():
        pred = classify(entry, img.rgb)
        idx = int(pred.probs.argmax())
        if class_id:
            ids = [c["id"] for c in entry.classes]
            if class_id not in ids:
                raise HTTPException(422, f"class '{class_id}' is not in model '{entry.id}'")
            idx = ids.index(class_id)
        cam = gradcam(entry, pred.model_input, img.rgb, idx, alpha=alpha)
        cid = entry.classes[idx]["id"]
        return {"model_id": entry.id, "class_id": cid, "label": display_label(cid, entry.classes[idx]["label"]),
                "probability": round(float(pred.probs[idx]), 6), "layer": cam.layer, "gradcam_ms": round(cam.ms, 2),
                "heatmap_png": data_url(encode_png(cam.heatmap_rgb)), "overlay_png": data_url(encode_png(cam.overlay_rgb)),
                "summary": cam.summary}

    return await _timed(run_in_threadpool(work), settings)


@router.post("/api/compare", response_model=CompareResponse, tags=["inference"])
async def compare(settings: SettingsDep, reg: RegistryDep, file: UploadFile = File(...),
                  model_ids: str | None = Form(None, description="comma-separated; default all available"),
                  explain: bool = Form(True)):
    data = await _read_upload(file, settings)
    try:
        img, vms = validate(settings, data, file.content_type)
    except ImageValidationError as exc:
        raise HTTPException(422, str(exc))
    wanted = [m.strip() for m in model_ids.split(",") if m.strip()] if model_ids else list(KNOWN_MODELS)
    available = [m for m in wanted if m in reg.entries]
    if not available:
        raise HTTPException(503, "None of the requested models are available.")

    def work():
        return [analyse(settings, reg.entries[m], img, vms, filename=_safe_name(file.filename), explain=explain,
                        save=False, save_images=False, db=None, source="compare") for m in available]

    results = await _timed(run_in_threadpool(work), settings)
    return {"filename": _safe_name(file.filename), "image_width": img.width, "image_height": img.height,
            "results": results, "unavailable_models": [m for m in wanted if m not in reg.entries]}


@router.post("/api/batch", response_model=BatchResponse, tags=["inference"])
async def batch(settings: SettingsDep, reg: RegistryDep, files: list[UploadFile] = File(...),
                model_id: str | None = Form(None), explain: bool = Form(False), save: bool = Form(True),
                mode: str = Form("manual")):
    entry = _entry(reg, model_id)
    _check_mode(mode)
    if len(files) > settings.max_batch_files:
        raise HTTPException(413, f"At most {settings.max_batch_files} images per batch.")
    batch_id = str(uuid.uuid4())
    sem = asyncio.Semaphore(max(1, settings.batch_concurrency))

    async def one(f: UploadFile):
        name = _safe_name(f.filename)
        async with sem:
            try:
                data = await _read_upload(f, settings)
                img, vms = validate(settings, data, f.content_type)

                def work():
                    db = SessionLocal()
                    try:
                        return analyse(settings, entry, img, vms, filename=name, explain=explain, save=save,
                                       save_images=False, db=db, source="batch", batch_id=batch_id, reg=reg, mode=mode)
                    finally:
                        db.close()

                res = await run_in_threadpool(work)
                return {"filename": name, "ok": True, "result": res}
            except HTTPException as exc:
                return {"filename": name, "ok": False, "error": exc.detail}
            except ImageValidationError as exc:
                return {"filename": name, "ok": False, "error": str(exc)}
            except Exception:  # noqa: BLE001
                return {"filename": name, "ok": False, "error": "Analysis failed on the server."}

    items = await _timed(asyncio.gather(*(one(f) for f in files)), settings)
    ok = sum(1 for i in items if i["ok"])
    return {"batch_id": batch_id, "model_id": entry.id, "total": len(items), "succeeded": ok, "failed": len(items) - ok,
            "items": items}


def _history_item(a: Analysis) -> dict:
    return {"id": a.id, "created_at": a.created_at, "source": a.source, "filename": a.filename, "model_id": a.model_id,
            "model_version": a.model_version, "predicted_class": a.predicted_class, "predicted_label": a.predicted_label,
            "confidence": a.confidence, "low_confidence": a.low_confidence, "inference_ms": a.inference_ms,
            "image_width": a.image_width, "image_height": a.image_height,
            "thumbnail_url": f"/api/files/{a.thumbnail_path}" if a.thumbnail_path else None,
            "gradcam_url": f"/api/files/{a.gradcam_path}" if a.gradcam_path else None}


@router.get("/api/history", response_model=HistoryPage, tags=["history"])
def history(db: DbDep, q: str | None = None, model_id: str | None = None, component: str | None = None,
            low_confidence: bool | None = None, sort: str = Query("date_desc", pattern="^(date|confidence)_(asc|desc)$"),
            limit: int = Query(50, ge=1, le=500), offset: int = Query(0, ge=0)):
    stmt = select(Analysis)
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(func.lower(Analysis.predicted_label).like(like) | func.lower(func.coalesce(Analysis.filename, "")).like(like))
    if model_id:
        stmt = stmt.where(Analysis.model_id == model_id)
    if component:
        stmt = stmt.where(Analysis.predicted_class == component)
    if low_confidence is not None:
        stmt = stmt.where(Analysis.low_confidence == low_confidence)
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    col = Analysis.created_at if sort.startswith("date") else Analysis.confidence
    stmt = stmt.order_by(col.desc() if sort.endswith("desc") else col.asc()).limit(limit).offset(offset)
    return {"total": total, "items": [_history_item(a) for a in db.scalars(stmt)]}


@router.get("/api/history/{analysis_id}", response_model=HistoryDetail, tags=["history"])
def history_detail(analysis_id: str, db: DbDep):
    a = db.get(Analysis, analysis_id)
    if not a:
        raise HTTPException(404, "Analysis not found")
    return {**_history_item(a), "top_predictions": a.top_predictions, "preprocess_ms": a.preprocess_ms,
            "gradcam_ms": a.gradcam_ms, "gradcam_summary": a.gradcam_summary}


@router.delete("/api/history/{analysis_id}", status_code=204, tags=["history"])
def history_delete(analysis_id: str, db: DbDep, settings: SettingsDep):
    a = db.get(Analysis, analysis_id)
    if not a:
        raise HTTPException(404, "Analysis not found")
    for rel in (a.thumbnail_path, a.gradcam_path):
        if rel:
            (settings.storage_dir / "images" / rel).unlink(missing_ok=True)
    db.delete(a)
    db.commit()


@router.get("/api/files/{name}", tags=["history"])
def files(name: str, settings: SettingsDep):
    if not re.fullmatch(r"[0-9a-f\-]{36}_(thumb|gradcam)\.jpg", name):
        raise HTTPException(404, "Not found")
    p = settings.storage_dir / "images" / name
    if not p.exists():
        raise HTTPException(404, "Not found")
    return FileResponse(p, media_type="image/jpeg")


@router.get("/api/analytics", tags=["analytics"])
def analytics(db: DbDep, days: int = Query(30, ge=1, le=365)):
    total = db.scalar(select(func.count(Analysis.id))) or 0
    if total == 0:
        return {"total": 0}
    avg_conf = db.scalar(select(func.avg(Analysis.confidence)))
    avg_lat = db.scalar(select(func.avg(Analysis.inference_ms)))
    low = db.scalar(select(func.count(Analysis.id)).where(Analysis.low_confidence.is_(True)))
    top = db.execute(select(Analysis.predicted_class, Analysis.predicted_label, func.count().label("n"))
                     .group_by(Analysis.predicted_class, Analysis.predicted_label).order_by(func.count().desc()).limit(10)).all()
    models = db.execute(select(Analysis.model_id, func.count().label("n"), func.avg(Analysis.inference_ms), func.avg(Analysis.confidence))
                        .group_by(Analysis.model_id)).all()
    sources = db.execute(select(Analysis.source, func.count()).group_by(Analysis.source)).all()
    since = datetime.now(timezone.utc) - timedelta(days=days)
    rows = db.execute(select(Analysis.created_at, Analysis.predicted_class, Analysis.confidence).where(Analysis.created_at >= since)).all()
    daily: dict[str, int] = {}
    weekly: dict[str, int] = {}
    for created, _, _ in rows:
        d = created.date() if created.tzinfo else created.replace(tzinfo=timezone.utc).date()
        daily[d.isoformat()] = daily.get(d.isoformat(), 0) + 1
        y, w, _ = d.isocalendar()
        weekly[f"{y}-W{w:02d}"] = weekly.get(f"{y}-W{w:02d}", 0) + 1
    kb = knowledge()["components"]
    cat: dict[str, int] = {}
    all_classes = db.execute(select(Analysis.predicted_class, func.count()).group_by(Analysis.predicted_class)).all()
    for cid, n in all_classes:
        label = kb.get(cid, {}).get("system_label", "Other")
        cat[label] = cat.get(label, 0) + n
    buckets = [0] * 10
    for (c,) in db.execute(select(Analysis.confidence)).all():
        buckets[min(9, int(c * 10))] += 1
    return {
        "total": total, "average_confidence": round(avg_conf, 4), "average_inference_ms": round(avg_lat, 2),
        "low_confidence_count": low,
        "top_components": [{"class_id": c, "label": l, "count": n} for c, l, n in top],
        "model_usage": [{"model_id": m, "count": n, "avg_inference_ms": round(lat, 2), "avg_confidence": round(cf, 4)} for m, n, lat, cf in models],
        "sources": [{"source": s, "count": n} for s, n in sources],
        # every day in the window, zeros included, so gaps read as gaps
        "daily": [{"date": (since.date() + timedelta(days=i)).isoformat(), "count": daily.get((since.date() + timedelta(days=i)).isoformat(), 0)}
                  for i in range(1, days + 1)],
        "weekly": [{"week": k, "count": v} for k, v in sorted(weekly.items())],
        "category_distribution": [{"category": k, "count": v} for k, v in sorted(cat.items(), key=lambda x: -x[1])],
        "confidence_histogram": [{"bucket": f"{i*10}-{i*10+10}%", "count": n} for i, n in enumerate(buckets)],
        "window_days": days,
    }


# ------------------------------------------------------------------ labs
def _decoded(settings: Settings, data: bytes, mime: str | None):
    try:
        return validate(settings, data, mime)[0]
    except ImageValidationError as exc:
        raise HTTPException(422, str(exc))


@router.get("/api/robustness/benchmark", tags=["labs"])
def robustness_benchmark(reg: RegistryDep):
    """Test-split accuracy under each corruption, from ml/evaluation/robustness.py."""
    return lab.robustness_benchmark(reg.artifacts_dir) or {"models": {}, "corruptions": [], "severity": None}


@router.post("/api/robustness", tags=["labs"])
async def robustness(settings: SettingsDep, reg: RegistryDep, file: UploadFile = File(...),
                     model_id: str | None = Form(None), severity: float = Form(0.5, ge=0.0, le=1.0),
                     corruptions: str | None = Form(None, description="comma-separated ids; default all")):
    entry = _entry(reg, model_id)
    ids = [c.strip() for c in corruptions.split(",") if c.strip()] if corruptions else None
    if ids and any(i not in CORRUPTION_IDS for i in ids):
        raise HTTPException(422, f"Unknown corruption. Use any of {sorted(CORRUPTION_IDS)}.")
    img = _decoded(settings, await _read_upload(file, settings), file.content_type)
    return await _timed(run_in_threadpool(lab.robustness, entry, img.rgb, severity, ids, display_label), settings)


def similarity(request: Request) -> lab.SimilarityIndex:
    return request.app.state.similarity


def challenge(request: Request) -> lab.Challenge:
    return request.app.state.challenge


@router.post("/api/similar", tags=["labs"])
async def similar(settings: SettingsDep, reg: RegistryDep, index: Annotated[lab.SimilarityIndex, Depends(similarity)],
                  file: UploadFile = File(...), k: int = Form(8, ge=1, le=24)):
    if not index.available or "efficientnet_b0" not in reg.entries:
        raise HTTPException(503, "The similarity index has not been built. Run python -m ml.explainability.similarity_index.")
    img = _decoded(settings, await _read_upload(file, settings), file.content_type)
    return await _timed(run_in_threadpool(index.search, reg.entries["efficientnet_b0"], img.rgb, k, display_label), settings)


@router.get("/api/similar/thumb/{i}", tags=["labs"])
def similar_thumb(i: int, index: Annotated[lab.SimilarityIndex, Depends(similarity)]):
    p = index.thumb_path(i) if i >= 0 else None
    if not p:
        raise HTTPException(404, "No such image.")
    return FileResponse(p, media_type="image/jpeg", headers={"Cache-Control": "public, max-age=86400"})


@router.get("/api/passport/{class_id}", tags=["labs"])
def part_passport(class_id: str, reg: RegistryDep, model_id: str | None = None):
    mid = model_id if model_id in reg.entries else ("efficientnet_b0" if "efficientnet_b0" in reg.entries else None)
    res = lab.passport(reg.artifacts_dir, mid, class_id, display_label) if mid and re.fullmatch(r"[a-z0-9_]{1,64}", class_id) else None
    if res is None and mid != "efficientnet_b0" and "efficientnet_b0" in reg.entries:  # e.g. the ensemble has no saved matrix
        res = lab.passport(reg.artifacts_dir, "efficientnet_b0", class_id, display_label)
    if res is None:
        raise HTTPException(404, "No test-set evaluation for this class.")
    return res


def _teach_ready(reg, index: lab.SimilarityIndex):
    if not index.available or "efficientnet_b0" not in reg.entries:
        raise HTTPException(503, "The feature index has not been built. Run python -m ml.explainability.similarity_index.")


def _b64_vec(v: np.ndarray) -> str:
    return base64.b64encode(np.ascontiguousarray(v, dtype="<f4").tobytes()).decode("ascii")


class TeachCheck(BaseModel):
    embedding_b64: str = Field(..., max_length=20000)


@router.get("/api/teach/prototypes", tags=["labs"])
def teach_prototypes(reg: RegistryDep, index: Annotated[lab.SimilarityIndex, Depends(similarity)]):
    """Per-class mean EfficientNetB0 feature of the training split, for the in-browser nearest-prototype demo."""
    _teach_ready(reg, index)
    classes, protos, _ = index.prototypes()
    return JSONResponse({"model": "efficientnet_b0", "layer": "gap", "split": "train", "dim": int(protos.shape[1]),
                         "classes": [{"class_id": c, "label": display_label(c, c)} for c in classes],
                         "prototypes_b64": _b64_vec(protos)}, headers={"Cache-Control": "public, max-age=3600"})


@router.post("/api/teach/embed", tags=["labs"])
async def teach_embed(settings: SettingsDep, reg: RegistryDep, index: Annotated[lab.SimilarityIndex, Depends(similarity)],
                      file: UploadFile = File(...)):
    """Feature vector of one photo. The photo is not stored."""
    _teach_ready(reg, index)
    img = _decoded(settings, await _read_upload(file, settings), file.content_type)
    t = time.perf_counter()
    v = await _timed(run_in_threadpool(index.embed, reg.entries["efficientnet_b0"], img.rgb), settings)
    return {"dim": int(v.shape[0]), "embedding_b64": _b64_vec(v), "ms": round((time.perf_counter() - t) * 1000, 2)}


@router.post("/api/teach/check", tags=["labs"])
def teach_check(body: TeachCheck, reg: RegistryDep, index: Annotated[lab.SimilarityIndex, Depends(similarity)]):
    """Counts training images of the 50 known parts that the custom prototype would wrongly claim."""
    _teach_ready(reg, index)
    try:
        v = np.frombuffer(base64.b64decode(body.embedding_b64, validate=True), dtype="<f4")
    except ValueError:
        raise HTTPException(422, "embedding_b64 is not valid base64.") from None
    _, protos, _ = index.prototypes()
    if v.shape[0] != protos.shape[1] or not np.isfinite(v).all() or not np.linalg.norm(v):
        raise HTTPException(422, f"Expected a non-zero vector of {protos.shape[1]} float32 values.")
    return index.false_matches(v, display_label)


@router.post("/api/challenge/round", tags=["labs"])
def challenge_round(reg: RegistryDep, ch: Annotated[lab.Challenge, Depends(challenge)]):
    if not ch.available:
        raise HTTPException(503, "Challenge images are not installed. Run python -m ml.explainability.similarity_index.")
    return ch.new_round(display_label, [c["id"] for c in reg.class_union()])


@router.get("/api/challenge/image/{round_id}", tags=["labs"])
def challenge_image(round_id: str, ch: Annotated[lab.Challenge, Depends(challenge)]):
    p = ch.image_path(round_id) if re.fullmatch(r"[\w-]{40,600}", round_id) else None
    if not p:
        raise HTTPException(404, "Round not found or already answered.")
    return FileResponse(p, media_type="image/jpeg", headers={"Cache-Control": "no-store"})


@router.post("/api/challenge/answer", tags=["labs"])
async def challenge_answer(settings: SettingsDep, reg: RegistryDep, ch: Annotated[lab.Challenge, Depends(challenge)],
                           round_id: str = Form(...), choice: str = Form(...), model_id: str | None = Form(None)):
    entry = _entry(reg, model_id)
    res = await _timed(run_in_threadpool(ch.answer, round_id, choice, entry, display_label), settings)
    if res is None:
        raise HTTPException(404, "Round not found or already answered.")
    return res
