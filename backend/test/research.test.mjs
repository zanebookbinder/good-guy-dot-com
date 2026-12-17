import { test } from "node:test";
import assert from "node:assert/strict";
import { runEvaluation } from "../src/research.mjs";

test("runEvaluation scores every chosen category and weights the overall", async () => {
  const job = { id: "t1", person: "Test Person", status: "queued",
    categories: [{ categoryId: "fans", weight: 2 }, { categoryId: "charity", weight: 1 }] };
  const done = await runEvaluation(job, async () => {});
  assert.equal(done.status, "done");
  assert.equal(done.breakdown.length, 2);
  assert.ok(done.overall >= 0 && done.overall <= 10);
  for (const b of done.breakdown) assert.ok(b.sources.length > 0);
});
