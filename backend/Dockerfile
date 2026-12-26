# AutoVision AI inference API
# Build from the repository root so the trained artifacts can be copied in:
#   docker build -f backend/Dockerfile -t autovision-api .
FROM python:3.13-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    TF_CPP_MIN_LOG_LEVEL=2 \
    AUTOVISION_ARTIFACTS_DIR=/app/ml/artifacts \
    AUTOVISION_STORAGE_DIR=/data \
    AUTOVISION_DATABASE_URL=sqlite:////data/autovision.db

# No apt packages needed: opencv-python-headless ships its own libraries and the
# health check uses Python instead of curl.
WORKDIR /app/backend
COPY backend/requirements.txt .
RUN pip install -r requirements.txt

COPY backend/app ./app
# Inference artefacts only (models, class maps, metrics); no datasets.
COPY ml/artifacts /app/ml/artifacts
COPY ml/datasets/processed/dataset_report.json /app/ml/datasets/processed/dataset_report.json

RUN useradd --create-home --uid 10001 app && mkdir -p /data && chown app /data
USER app
VOLUME ["/data"]
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=60s \
  CMD python -c "import os,urllib.request; urllib.request.urlopen(f'http://127.0.0.1:{os.environ.get(\"PORT\",\"8000\")}/health', timeout=4)" || exit 1
# One worker: each worker holds its own copy of the models in memory.
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1 --proxy-headers"]
