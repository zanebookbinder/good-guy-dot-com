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

```sh
cd infra
sam build && sam deploy --guided   # API + worker + DynamoDB
```

Then connect this repo to Amplify Hosting (it reads `amplify.yml`), and set
`VITE_API_URL`... actually there's no build step: edit `API_URL` at the top
of `frontend/src/app.js` to the API Gateway URL from the stack outputs.

## Layout

- `frontend/` — static site, no build step.
- `backend/src/handler.mjs` — API Lambda + worker Lambda entry points.
- `backend/src/research.mjs` — the agent: search, score, cite.
- `backend/src/categories.mjs` — the category catalog (shared shape).
- `backend/src/store.mjs` — DynamoDB in prod, in-memory locally.
- `backend/dev-server.mjs` — local API server.
- `infra/template.yaml` — SAM stack.
