"""AutoVision AI inference API."""
from __future__ import annotations

import logging
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import router
from app.core.config import get_settings
from app.core.logging import log_event, setup_logging
from app.core.ratelimit import RateLimitMiddleware
from app.database.session import init_db
from app.services.lab import Challenge, SimilarityIndex
from app.services.model_registry import ModelRegistry

setup_logging()
log = logging.getLogger("autovision.api")


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    init_db()
    reg = ModelRegistry(settings.artifacts_dir)
    app.state.registry = reg
    app.state.similarity = SimilarityIndex(reg.artifacts_dir)
    app.state.challenge = Challenge(reg.artifacts_dir)
    log_event(log, "registry ready", models=sorted(reg.entries), default=reg.default_model)
    # Models load lazily on first use; PRELOAD_MODELS loads chosen ones at boot.
    for mid in settings.preload_models:
        if mid in reg.entries:
            reg.entries[mid].keras_model()
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(title="AutoVision AI API", version="1.0.0", lifespan=lifespan,
                  description="Automobile component recognition with TensorFlow/Keras CNNs and Grad-CAM explanations.")
    app.add_middleware(RateLimitMiddleware, per_minute=settings.rate_limit_per_minute)
    app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_methods=["GET", "POST", "DELETE"],
                       allow_headers=["*"], max_age=600)

    @app.middleware("http")
    async def access_log(request: Request, call_next):
        t = time.perf_counter()
        response = await call_next(request)
        log_event(log, "request", method=request.method, path=request.url.path, status=response.status_code,
                  ms=round((time.perf_counter() - t) * 1000, 1))
        return response

    @app.exception_handler(Exception)
    async def unhandled(request: Request, exc: Exception):
        log.exception("unhandled error")
        return JSONResponse({"detail": "Internal server error"}, status_code=500)

    app.include_router(router)
    return app


app = create_app()
