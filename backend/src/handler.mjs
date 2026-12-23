import { randomUUID } from "node:crypto";
import { CATEGORIES, MAX_CATEGORIES } from "./categories.mjs";
import { runEvaluation } from "./research.mjs";
import { getJob, saveJob } from "./store.mjs";
import { submitReport } from "./reports.mjs";
import { loadPerson } from "./cache.mjs";

const json = (statusCode, body) => ({
  statusCode,
  headers: { "content-type": "application/json", "access-control-allow-origin": "*" },
  body: JSON.stringify(body),
});

// POST /evaluations { person, categories: [{categoryId, weight}] }
// GET  /evaluations/{id}
// GET  /categories
export async function api(event) {
  const path = event.rawPath || event.path || "";
  const method = event.requestContext?.http?.method || event.httpMethod || "GET";
  try {
    if (method === "GET" && path.endsWith("/categories")) {
      return json(200, { categories: CATEGORIES.map(({ id, label, blurb, group, kind, icon, opposite, compact, side }) => ({ id, label, blurb, group, kind, icon, opposite, compact, side })) });
    }
    if (method === "POST" && path.endsWith("/evaluations")) {
      const { person, categories, refresh } = JSON.parse(event.body || "{}");
      if (!person?.trim()) return json(400, { error: "person is required" });
      const chosen = (categories || []).filter((c) => CATEGORIES.some((x) => x.id === c.categoryId)).slice(0, MAX_CATEGORIES);
      if (!chosen.length) return json(400, { error: "pick at least one category" });
      const job = {
        id: randomUUID(),
        person: person.trim(),
        categories: chosen.map((c) => ({ categoryId: c.categoryId, weight: Math.max(1, Math.min(5, c.weight || 1)) })),
        refresh: Boolean(refresh),
        status: "queued",
        breakdown: [],
        createdAt: new Date().toISOString(),
      };
      await saveJob(job);
      await startWorker(job);
      return json(202, job);
    }
    if (method === "POST" && path.endsWith("/reports")) {
      const id = await submitReport(JSON.parse(event.body || "{}"));
      return json(201, { ok: true, id });
    }
    // Public, read-only: the cached research for one person (powers shareable links).
    const pm = path.match(/\/people\/([a-z0-9-]+)$/);
    if (method === "GET" && pm) {
      const rec = await loadPerson(pm[1]).catch(() => null);
      return rec ? json(200, { person: rec.person, profile: rec.profile, categories: rec.categories,
        fame: rec.fame ? { tier: rec.fame.tier, ttlDays: rec.fame.ttlDays } : null }) : json(404, { error: "not found" });
    }
    const match = path.match(/\/evaluations\/([\w-]+)$/);
    if (method === "GET" && match) {
      const job = await getJob(match[1]);
      return job ? json(200, job) : json(404, { error: "not found" });
    }
    return json(404, { error: "not found" });
  } catch (err) {
    if (err.status) return json(err.status, { error: err.message });
    console.error(err);
    return json(500, { error: "something broke" });
  }
}

async function startWorker(job) {
  if (process.env.WORKER_FUNCTION_NAME) {
    const { LambdaClient, InvokeCommand } = await import("@aws-sdk/client-lambda");
    await new LambdaClient({}).send(new InvokeCommand({
      FunctionName: process.env.WORKER_FUNCTION_NAME,
      InvocationType: "Event", // async: the agent works in the background
      Payload: JSON.stringify({ jobId: job.id }),
    }));
  } else {
    // Local dev: run inline but don't block the response.
    worker({ jobId: job.id }).catch(console.error);
  }
}

// Worker Lambda: does the actual research, saving progress as it goes.
export async function worker(event) {
  const job = await getJob(event.jobId);
  if (!job) return;
  try {
    const done = await runEvaluation({ ...job, status: "researching" }, saveJob);
    await saveJob(done);
  } catch (err) {
    console.error(err);
    await saveJob({ ...job, status: "failed", error: String(err.message || err) });
  }
}
