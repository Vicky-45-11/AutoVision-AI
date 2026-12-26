# Security policy

## Reporting a vulnerability

Please report security issues privately through GitHub's *Report a vulnerability* (Security → Advisories) on this repository rather than in a public issue. Include steps to reproduce and the affected version. You should receive a reply within a week.

## What the application does to protect itself

| Area | Control |
| --- | --- |
| Uploads | Size cap (`AUTOVISION_MAX_UPLOAD_MB`), MIME allow-list, format verified by decoding with Pillow (not by extension), pixel-count cap against decompression bombs, min/max dimensions |
| Metadata | EXIF orientation is applied, then pixels are copied into a bare array, so EXIF/GPS data is never stored or returned |
| Storage | Images are **not** stored unless the user turns on “Keep image thumbnails”; deleting a record deletes its files |
| File serving | `/api/files/{name}` only serves names matching `<uuid>_(thumb|gradcam).jpg` from the storage folder |
| Abuse | Per-IP rate limit on POST routes, batch size limit, bounded batch concurrency, request timeout |
| CORS | Explicit origin allow-list (`AUTOVISION_CORS_ORIGINS`) |
| Secrets | Only `NEXT_PUBLIC_*` values reach the browser; database credentials stay server-side |
| Container | Runs as an unprivileged user; health check on `/health` |
| Headers | `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` on the web app |

## Known limitations

- There is no authentication: every visitor of a deployment shares one history. Put the API behind authentication (or disable saving) before exposing it publicly with real user data.
- The in-process rate limiter is per instance. Use a shared limiter at the proxy when running several replicas.
- Model files are loaded with `keras.models.load_model` and must come from a trusted source. Never load `.keras`/`.h5` files from untrusted uploads.
