# good-guy.com

Users pick "likability" categories, search a celebrity, and a research agent scores them per category with cited sources. See README.md for architecture and deploy.

## Commands
- Backend (API on :8787): `cd backend && npm run dev` (loads `backend/.env` if present)
- Frontend (:5173): `cd frontend && python3 -m http.server 5173` (no build step)
- Tests: `cd backend && npm test` (node:test, runs in demo mode, no keys needed)
- Regenerate celebrity autocomplete list: `node scripts/generate-celebrities.mjs` (Wikidata -> `frontend/data/celebrities.json`)

## Layout / gotchas
- Backend is plain ESM (Node >=20), zero deps locally. AWS SDK is imported lazily only when `TABLE_NAME` / `CACHE_BUCKET` / `WORKER_FUNCTION_NAME` are set; unset = in-memory stores and inline worker.
- Category catalog lives only in `backend/src/categories.mjs`; the frontend loads it from `GET /categories` (so the API must be running). Max 8 picks (`MAX_CATEGORIES`). Politics options are opposing pairs (`opposite`, `side`) scored as alignment.
- Browser state (localStorage): `gg.prefs` (ordered picks, autosaved), `gg.history` (results), `gg.sideCollapsed`.
- Frontend picks API URL by hostname; for prod set `API_URL` in `frontend/src/app.js` (placeholder `REPLACE-ME`).
- All network-derived text rendered via `innerHTML` MUST go through `esc()` / `safeUrl()` in `app.js`.
- Research (`backend/src/research.mjs`): first, the person's Wikipedia article (`wikipedia.mjs`: paragraphs picked by each category's `keywords`), then search provider (tavily/brave via `SEARCH_PROVIDER` + `SEARCH_API_KEY`) -> `filterSources` (trust/block lists in `sources.mjs`) -> Claude scoring (`ANTHROPIC_API_KEY`, model via `ANTHROPIC_MODEL`) -> heuristic fallback. Without a search key, only placeholder "[demo]" evidence exists, and the LLM is skipped.
- Per-person results cached 30 days (`cache.mjs`); spend capped at $5/day (`budget.mjs`).
- Secrets live in `backend/.env` (gitignored; template in `.env.example`). Never commit keys.
- Deploy: every push to main runs GitHub Actions -> SAM stack `good-guy` + Amplify app `good-guy-dot-com` (us-east-1). One-time `bash scripts/bootstrap-aws.sh` (OIDC role; reads the repo's OIDC subject prefix). Repo secrets: ANTHROPIC_API_KEY, SEARCH_API_KEY; variable SEARCH_PROVIDER.
- DynamoDB gotcha: `ttl` is a reserved word; use ExpressionAttributeNames. Local dev's in-memory store won't catch this.
- Live: site https://main.d13u6vpzmr7wde.amplifyapp.com, API https://prntjm7xme.execute-api.us-east-1.amazonaws.com
- Scoring prompt includes today's date + Wikidata facts (party etc.); politics categories (`recent: true`) search the last year first. Bump `SCORING_VERSION` in research.mjs to invalidate cached results after changing scoring.
- Cache TTL by fame (`fame.mjs`): hot 14d / normal 90d / quiet-or-deceased 365d, from 30-day Wikipedia pageviews.
