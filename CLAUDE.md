# good-guy.com

Users pick "likability" categories, search a celebrity, and a research agent scores them per category with cited sources. See README.md for architecture and deploy.

## Commands
- Backend (API on :8787): `cd backend && npm run dev` (loads `backend/.env` if present)
- Frontend (:5173): `cd frontend && python3 -m http.server 5173` (no build step)
- Tests: `cd backend && npm test` (node:test, runs in demo mode, no keys needed)
- Regenerate celebrity autocomplete list: `node scripts/generate-celebrities.mjs` (Wikidata -> `frontend/data/celebrities.json`)

## Layout / gotchas
- Backend is plain ESM (Node >=20), zero deps locally. AWS SDK is imported lazily only when `TABLE_NAME` / `CACHE_BUCKET` / `WORKER_FUNCTION_NAME` are set; unset = in-memory stores and inline worker.
- Category list is duplicated: `backend/src/categories.mjs` and the `CATEGORIES` array in `frontend/src/app.js`. Keep ids in sync.
- Frontend picks API URL by hostname; for prod set `API_URL` in `frontend/src/app.js` (placeholder `REPLACE-ME`).
- All network-derived text rendered via `innerHTML` MUST go through `esc()` / `safeUrl()` in `app.js`.
- Research (`backend/src/research.mjs`): search provider (tavily/brave via `SEARCH_PROVIDER` + `SEARCH_API_KEY`) -> `filterSources` (trust/block lists in `sources.mjs`) -> Claude scoring (`ANTHROPIC_API_KEY`, model via `ANTHROPIC_MODEL`) -> heuristic fallback. Without a search key, only placeholder "[demo]" evidence exists, and the LLM is skipped.
- Per-person results cached 30 days (`cache.mjs`); spend capped at $5/day (`budget.mjs`).
- Secrets live in `backend/.env` (gitignored; template in `.env.example`). Never commit keys.
- Deploy is GitHub Actions -> SAM (`infra/template.yaml`) + Amplify on push to main.
