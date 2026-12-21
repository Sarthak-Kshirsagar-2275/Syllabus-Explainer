# Syllabus Explainer

A calm, full-stack educational web app that turns confusing university lecture topics into clear, structured 5-point explanations — with an optional interactive 3D spatial model when a topic maps to a physical geometry.

## Architecture Overview

1. **Frontend (`frontend/`)**
   Native HTML, CSS, and ES modules (`config.js`, `api.js`, `formatter.js`, `sceneManager.js`, `main.js`).
   - Safe DOM rendering (`document.createElement` + `textContent`) with semantic `<ul>`/`<li>` grouping.
   - Accessible WCAG-AA contrast, `:focus-visible` outlines, `aria-live`/`aria-busy` updates, and `prefers-reduced-motion` support.
   - On-demand Three.js (`r128`) lazy-loading with pinned SHA-384 Subresource Integrity (SRI) and deterministic WebGL disposal.

2. **Backend API (`backend/`)**
   Modular Express 5 server deployed on Vercel Serverless Functions (`server.js` + `src/`):
   - `src/config.js` — environment configuration, limits, and multi-origin CORS allowlist.
   - `src/schemas/explain.js` — whitespace normalization, SHA-256 cache key hashing (scoped by model & prompt version), and runtime payload validation.
   - `src/services/cache.js` — optional Upstash Redis caching and per-IP rate limiting with a bounded in-memory fallback.
   - `src/services/explainer.js` — Groq SDK integration with separated `system`/`user` prompt roles, explicit timeouts, and bounded `Retry-After` retries.
   - `src/routes/explain.js` — `GET /api/health` and `POST /api/explain`.

3. **Security & Reliability**
   - Rate limiting (`429` + `Retry-After`), baseline security headers, JSON-only error responses (`400`/`413`/`500`), and schema-validated cache reads/writes.
   - Request cancellation timeout and in-flight guard prevent duplicate or out-of-order submissions.

## Environment Variables

Copy `backend/.env.example` to `backend/.env` and fill in your credentials:

| Variable | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `GROQ_API_KEY` | Yes | — | Groq API key for generating explanations |
| `GROQ_MODEL` | No | `openai/gpt-oss-20b` | Model identifier passed to Groq |
| `GROQ_TIMEOUT_MS` | No | `8000` | Per-attempt Groq timeout in milliseconds |
| `UPSTASH_REDIS_REST_URL` | No | — | Upstash Redis REST URL (enables shared cache & rate limit) |
| `UPSTASH_REDIS_REST_TOKEN` | No | — | Upstash Redis REST token |
| `REDIS_TIMEOUT_MS` | No | `2000` | Per-call Redis timeout in milliseconds |
| `PORT` | No | `8080` | Local Express server port |
| `FRONTEND_ORIGIN` | No | `http://localhost:5500,http://127.0.0.1:5500` | Comma-separated allowed CORS origins |
| `RATE_LIMIT_MAX_REQUESTS` | No | `20` | Max requests per IP per 60-second window |

## Getting Started

1. Clone the repository.
2. Install backend dependencies and configure env vars:
   ```bash
   cd backend
   npm install
   cp .env.example .env
   ```
3. Run the backend locally:
   ```bash
   npm run dev
   ```
4. Serve the `frontend/` folder on `http://localhost:5500` (e.g., VS Code Live Server or `python3 -m http.server 5500 -d frontend`). On `localhost` / `127.0.0.1`, the frontend automatically targets `http://localhost:8080/api/explain`.

## Verification

```bash
cd backend
npm run check
npm test
```

## License

Released under the [MIT License](./LICENSE).
