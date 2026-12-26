from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import JSON, Boolean, DateTime, Float, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database.session import Base


def _now() -> datetime:
    return datetime.now(timezone.utc)


class Analysis(Base):
    __tablename__ = "analyses"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now, index=True)
    source: Mapped[str] = mapped_column(String(16), default="studio")  # studio | batch | compare
    batch_id: Mapped[str | None] = mapped_column(String(36), nullable=True, index=True)
    filename: Mapped[str | None] = mapped_column(String(255), nullable=True)
    model_id: Mapped[str] = mapped_column(String(64), index=True)
    model_version: Mapped[str] = mapped_column(String(32))
    predicted_class: Mapped[str] = mapped_column(String(64), index=True)
    predicted_label: Mapped[str] = mapped_column(String(128))
    confidence: Mapped[float] = mapped_column(Float)
    low_confidence: Mapped[bool] = mapped_column(Boolean, default=False)
    top_predictions: Mapped[list] = mapped_column(JSON)
    inference_ms: Mapped[float] = mapped_column(Float)
    preprocess_ms: Mapped[float] = mapped_column(Float)
    gradcam_ms: Mapped[float | None] = mapped_column(Float, nullable=True)
    image_width: Mapped[int] = mapped_column(Integer)
    image_height: Mapped[int] = mapped_column(Integer)
    # Only set when the user opted in to keep images.
    thumbnail_path: Mapped[str | None] = mapped_column(String(255), nullable=True)
    gradcam_path: Mapped[str | None] = mapped_column(String(255), nullable=True)
    gradcam_summary: Mapped[dict | None] = mapped_column(JSON, nullable=True)
