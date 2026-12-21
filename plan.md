# Syllabus Explainer Plan

## Product Direction
Syllabus Explainer is a calm academic companion for university students who need a confusing topic translated into plain language without losing accuracy. It pairs structured 5-point explanations with an optional interactive 3D spatial model when a concept maps cleanly to a geometry.

## Design System
- **Design movement:** editorial academic minimalism with soft modern study-tool details.
- **Core principles:** immediate clarity, low cognitive load, WCAG-AA readability, and warm confidence.
- **Color palette:** pale mint `#F5F9F7` canvas, paper white cards, deep study teal `#2D7769` for trust and action, accessible coral `#B55236` for uppercase labels, and deep slate `#536661` for muted copy.
- **Layout paradigm:** a focused editorial hero flows into a two-panel workspace, with a full-width spatial view card appearing below only when relevant.
- **Interaction & motion:** one primary action, inline error recovery near the input, `Ctrl/Cmd + Enter` shortcut, `prefers-reduced-motion` support, and a pause/hide toggle for 3D motion.
- **Typography:** Newsreader for the display headline, DM Sans for legible UI and body copy.

## Architecture
- **Frontend (`frontend/`):** static HTML, CSS, and native ES modules (`config.js`, `api.js`, `formatter.js`, `sceneManager.js`, `main.js`) deployed on Vercel.
- **3D Rendering:** Three.js is lazy-loaded on demand with pinned SHA-384 SRI and full WebGL resource disposal (`geometry`, `material`, `renderer`, `forceContextLoss`).
- **Backend (`backend/`):** modular Express 5 API (`server.js` + `src/`) deployed on Vercel Serverless Functions exposing `GET /api/health` and `POST /api/explain`.
- **AI Integration:** Groq SDK with separated `system`/`user` prompt roles, explicit timeouts, bounded retries, and runtime validation of `{ explanation, spatial_flag }`.
- **Caching & Protection:** optional Upstash Redis for normalized SHA-256 hashed cache keys and distributed rate limiting, with graceful degradation to a bounded in-memory limiter.
- **Testing:** Node built-in test runner (`npm test` in `backend/`) covering cache key hashing, payload validation, rate limiting, and explanation block parsing.
