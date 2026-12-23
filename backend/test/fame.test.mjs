import { test } from "node:test";
import assert from "node:assert/strict";
import { tierFor, TTL_DAYS } from "../src/fame.mjs";
import { ttlMsFor, isFresh } from "../src/cache.mjs";

test("fame tiers: hot 14d, normal 90d, quiet 365d, deceased quiet", () => {
  assert.equal(tierFor({ avgDailyViews: 60000 }), "hot");
  assert.equal(tierFor({ avgDailyViews: 5000 }), "normal");
  assert.equal(tierFor({ avgDailyViews: 200 }), "quiet");
  assert.equal(tierFor({ avgDailyViews: null }), "normal"); // unmeasurable: middle ground
  assert.equal(tierFor({ deceased: true, avgDailyViews: 90000 }), "quiet");
  assert.deepEqual(TTL_DAYS, { hot: 14, normal: 90, quiet: 365 });
});

test("cache freshness follows the person's ttl", () => {
  const twentyDaysAgo = new Date(Date.now() - 20 * 86400000).toISOString();
  const entry = { evaluatedAt: twentyDaysAgo };
  assert.equal(isFresh(entry, ttlMsFor({ fame: { ttlDays: 14 } })), false); // hot: stale after 14d
  assert.equal(isFresh(entry, ttlMsFor({ fame: { ttlDays: 90 } })), true);
  assert.equal(isFresh(entry, ttlMsFor({ fame: { ttlDays: 365 } })), true);
});
