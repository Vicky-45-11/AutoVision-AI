"""Runtime settings, read from environment variables (see .env.example)."""
from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[3]

# Vercel only ships the backend folder and only lets us write to /tmp
ON_VERCEL = bool(os.getenv("VERCEL"))
ARTIFACTS = Path(__file__).resolve().parents[2] / "artifacts" if ON_VERCEL else REPO_ROOT / "ml" / "artifacts"
STORAGE = Path("/tmp/storage") if ON_VERCEL else REPO_ROOT / "backend" / "storage"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="AUTOVISION_", env_file=".env", extra="ignore")

    env: str = "development"
    artifacts_dir: Path = ARTIFACTS
    storage_dir: Path = STORAGE
    database_url: str = f"sqlite:///{STORAGE / 'autovision.db'}"
    cors_origins: list[str] = Field(default_factory=lambda: ["http://localhost:3000", "http://127.0.0.1:3000"])

    max_upload_mb: float = 8.0
    min_image_side: int = 32
    max_image_side: int = 8000
    max_batch_files: int = 24
    batch_concurrency: int = 2
    request_timeout_s: float = 60.0
    rate_limit_per_minute: int = 60

    min_confidence: float = 0.55
    min_margin: float = 0.15
    preload_models: list[str] = Field(default_factory=list)


@lru_cache
def get_settings() -> Settings:
    return Settings()
