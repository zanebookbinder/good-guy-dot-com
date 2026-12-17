# good-guy.com

Pick the categories you judge people by. Search a celebrity. An agent digs
around online and scores them on *your* categories, with receipts.

## How it works

1. You pick categories (kindness to fans, charity, treatment of staff,
   honesty, humor, ...) and weight the ones you care about most.
2. You search a person.
3. The API creates an evaluation job and kicks off a background worker.
4. The worker searches the web for evidence in each category, scores
   0-10 per category, and stores the result with source links.
5. The frontend polls until the report is ready, then shows a weighted
   overall score and the per-category breakdown.

Scores are opinions built from public reporting, not facts. Every score
links to the sources behind it so you can judge for yourself.

## Architecture (AWS)

```
Browser
  |  static site
  v
Amplify Hosting  (frontend/, amplify.yml)
  |  fetch
  v
API Gateway HTTP API
  |-- POST /evaluations        -> ApiFunction (Lambda)
  |-- GET  /evaluations/{id}   -> ApiFunction (Lambda)
                                   | async invoke
                                   v
                                WorkerFunction (Lambda, the agent)
                                   | search + score
                                   v
                                DynamoDB (jobs + results)
```

Everything backend is one SAM stack: `infra/template.yaml`.

## Run it locally

No AWS, no keys, demo scorer:

```sh
cd backend && npm run dev     # API on :8787
cd frontend && python3 -m http.server 5173
```

Open http://localhost:5173. The frontend talks to `localhost:8787`
automatically when served from localhost.

## Real research

The worker is pluggable via env vars (see `backend/src/research.mjs`):

- `SEARCH_API_KEY` + `SEARCH_PROVIDER=tavily|brave` — web search.
- `ANTHROPIC_API_KEY` — an LLM reads the search results and scores each
  category with citations. Without it, a keyword heuristic scores instead
  (fine for plumbing, not for truth).

## Deploy

Push to `main`. GitHub Actions (`.github/workflows/deploy.yml`) deploys the
SAM stack and the Amplify frontend; both steps are idempotent, so pushing
again with no changes just redeploys the same thing.

One-time setup (also idempotent, safe to re-run):

```sh
./scripts/bootstrap-aws.sh   # OIDC provider + deploy role + repo variable
```

No AWS keys live in GitHub; Actions assumes a role via OIDC, scoped to this
repo's `main` branch. For real research, add repo variable
`SEARCH_PROVIDER` and secrets `SEARCH_API_KEY` / `ANTHROPIC_API_KEY`.

## Caching and the $5/day cap

Each person gets one JSON file in S3 (`profiles/<slug>.json`): their
Wikipedia/Wikidata profile plus every category result so far, with sources
and dates. A category result is reused for 30 days, so repeat searches —
even with different category picks — only research what's missing. Once a
person's file covers your categories, the search is free.

Research spend is capped at **$5/day across all users**
(`DAILY_BUDGET_USD`), reserved atomically in DynamoDB before the worker
starts. Cached categories don't count against it. When the day's budget is
gone, you still get whatever's cached.

## Sources

Scores only come from outlets on a trust list (`backend/src/sources.mjs`) —
major papers, wire services, .gov/.edu. Tabloids and gossip sites are
blocked outright; anything unlisted is labeled "unverified source" and
only used when nothing better exists. Every claim links to its source.

## Layout

- `frontend/` — static site, no build step.
- `backend/src/handler.mjs` — API Lambda + worker Lambda entry points.
- `backend/src/research.mjs` — the agent: search, score, cite.
- `backend/src/categories.mjs` — the category catalog (shared shape).
- `backend/src/store.mjs` — DynamoDB in prod, in-memory locally.
- `backend/src/cache.mjs` — per-person JSON in S3.
- `backend/src/profile.mjs` — photo/facts from Wikipedia + Wikidata.
- `backend/src/budget.mjs` — the $5/day cap.
- `backend/src/sources.mjs` — which outlets we trust.
- `scripts/bootstrap-aws.sh` — one-time idempotent AWS/GitHub setup.
- `backend/dev-server.mjs` — local API server.
- `infra/template.yaml` — SAM stack.
