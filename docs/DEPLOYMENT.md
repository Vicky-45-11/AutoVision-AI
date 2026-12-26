# Deployment guide

AutoVision AI deploys as two pieces:

| Piece | Where | Why |
| --- | --- | --- |
| Next.js web app (`frontend/`) | Vercel | Static/edge-friendly, no secrets needed |
| FastAPI + TensorFlow API (`backend/` + `ml/artifacts/`) | Render, Railway, Fly.io or any Docker host | TensorFlow needs a long-running process with enough RAM; it does not fit serverless functions |

Training never runs on these hosts. Train locally or in Colab, then ship the artefacts.

> Nothing here has been deployed by the project author yet. Hosting providers may charge for instances with enough memory; check current pricing before creating services.

## 1. Model artefacts

The trained `.keras` weights are committed under `ml/artifacts/<model>/model.keras` (ResNet50 is the largest at ~95 MB, under GitHub's 100 MB file limit), so a fresh clone can serve predictions without retraining. If you later move them out of git, package them with `tar -czf autovision-artifacts.tgz -C ml/artifacts .`, attach the archive to a GitHub Release or object storage, and set its URL as the repository variable `MODEL_ARTIFACTS_URL` for CI.

## 2. Memory sizing

Measured on the development container: the API process uses about **0.85 GB RSS with one model loaded** and **1.04 GB RSS with all four preloaded**. Use an instance with at least **2 GB RAM** if all four models may be loaded (models load lazily on first use; `AUTOVISION_PRELOAD_MODELS` loads chosen ones at boot). Keep one Uvicorn worker per instance: every worker holds its own model copies.

## 3. Backend on Render (Docker)

1. New → Web Service → connect the repository.
2. Runtime: **Docker**. Dockerfile path: `backend/Dockerfile`. Docker build context: repository root.
3. Make the artefacts available at build time: either commit them via Git LFS, or add a build step / pre-deploy hook that downloads `MODEL_ARTIFACTS_URL` into `ml/artifacts/` before `docker build`.
4. Health check path: `/health`.
5. Environment variables:

   ```
   AUTOVISION_ENV=production
   AUTOVISION_CORS_ORIGINS=["https://<your-vercel-domain>"]
   AUTOVISION_DATABASE_URL=postgresql+psycopg://USER:PASSWORD@HOST:5432/DB
   AUTOVISION_PRELOAD_MODELS=["efficientnet_b0"]
   ```

6. Attach a persistent disk at `/data` if you keep SQLite or stored thumbnails; with PostgreSQL only thumbnails need it.

## 4. Backend on Railway

1. New project → Deploy from GitHub repo.
2. Settings → Build: Dockerfile path `backend/Dockerfile`, root directory `/`.
3. Add a PostgreSQL plugin and set `AUTOVISION_DATABASE_URL` from its connection string, replacing the scheme with `postgresql+psycopg://`.
4. Set the same CORS/preload variables as above. Railway injects `PORT`; the container honours it.
5. Add a volume at `/data` for stored thumbnails.

## 5. Database

- Local: SQLite at `backend/storage/autovision.db` (default).
- Production: PostgreSQL or Supabase Postgres. Tables are created at startup (`Base.metadata.create_all`). With Supabase, use the direct or pooled connection string and keep the service-role key out of the frontend; the web app never talks to the database directly.

## 6. Frontend on Vercel

1. Import the repository; set **Root Directory** to `frontend`.
2. Framework preset: Next.js (auto-detected). Build command `npm run build`.
3. Environment variables:

   ```
   NEXT_PUBLIC_API_URL=https://<your-api-host>
   NEXT_PUBLIC_REPO_URL=https://github.com/<you>/autovision-ai
   ```

4. Deploy, then add the Vercel domain to `AUTOVISION_CORS_ORIGINS` on the API and redeploy it.

## 7. Verify

```bash
curl -fsS https://<api-host>/health
curl -fsS -F file=@frontend/public/samples/alternator.jpg https://<api-host>/api/predict | jq '.predicted_label, .confidence'
```

Then open the Vercel URL, run a sample in the Vision Studio and check the header shows “API · N models”. Only call the deployment live once both checks pass.

## 8. CI/CD

`.github/workflows/ci.yml` runs backend tests, frontend lint/type-check/unit tests/build and a Docker build on every push and pull request. Vercel and Render/Railway can each auto-deploy `main` once their integrations are connected; no deploy credentials are stored in the workflow.

## Verified locally

The API image (`backend/Dockerfile`) was built and run on the development machine: the container reported `healthy`, `/health` listed all four models, and `/api/predict` classified a held-out alternator image with EfficientNetB0 (99.8%). The image is about 2.8 GB because it bundles TensorFlow and the four models. The first prediction after boot is slower (about 4.7 s total) because the model loads lazily; set `AUTOVISION_PRELOAD_MODELS` to avoid that.
