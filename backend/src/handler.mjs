import { randomUUID } from "node:crypto";
import { CATEGORIES, MAX_CATEGORIES } from "./categories.mjs";
import { runEvaluation } from "./research.mjs";
import { getJob, saveJob } from "./store.mjs";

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
      const { person, categories } = JSON.parse(event.body || "{}");
      if (!person?.trim()) return json(400, { error: "person is required" });
      const chosen = (categories || []).filter((c) => CATEGORIES.some((x) => x.id === c.categoryId)).slice(0, MAX_CATEGORIES);
      if (!chosen.length) return json(400, { error: "pick at least one category" });
      const job = {
        id: randomUUID(),
        person: person.trim(),
        categories: chosen.map((c) => ({ categoryId: c.categoryId, weight: Math.max(1, Math.min(5, c.weight || 1)) })),
        status: "queued",
        breakdown: [],
        createdAt: new Date().toISOString(),
      };
      await saveJob(job);
      await startWorker(job);
      return json(202, job);
    }
    const match = path.match(/\/evaluations\/([\w-]+)$/);
    if (method === "GET" && match) {
      const job = await getJob(match[1]);
      return job ? json(200, job) : json(404, { error: "not found" });
    }
    return json(404, { error: "not found" });
  } catch (err) {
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
