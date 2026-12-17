import { categoryById } from "./categories.mjs";
import { filterSources } from "./sources.mjs";
import { fetchProfile } from "./profile.mjs";
import { loadPerson, savePerson, isFresh } from "./cache.mjs";
import { reserveBudget, COST_PER_CATEGORY_USD } from "./budget.mjs";

// The agent. For each chosen category: search the web, then score 0-10
// with sources. Providers are env-driven so local dev needs no keys:
//   SEARCH_PROVIDER=tavily|brave, SEARCH_API_KEY=...
//   ANTHROPIC_API_KEY=...  (LLM scoring; falls back to a keyword heuristic)

async function search(query) {
  const provider = process.env.SEARCH_PROVIDER;
  const key = process.env.SEARCH_API_KEY;
  if (!provider || !key) return demoResults(query);
  if (provider === "tavily") {
    const r = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({ query, max_results: 5 }),
    });
    const j = await r.json();
    return (j.results || []).map((x) => ({ title: x.title, url: x.url, snippet: x.content || "" }));
  }
  if (provider === "brave") {
    const r = await fetch(`https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=5`,
      { headers: { "x-subscription-token": key, accept: "application/json" } });
    const j = await r.json();
    return (j.web?.results || []).map((x) => ({ title: x.title, url: x.url, snippet: x.description || "" }));
  }
  throw new Error(`unknown SEARCH_PROVIDER: ${provider}`);
}

// No keys? Return clearly-labeled placeholder evidence so the whole flow
// still works end to end. Never present these as real findings.
function demoResults(query) {
  return [{
    title: `[demo] Search results for "${query}" would appear here`,
    url: "https://example.com/demo",
    snippet: "Demo mode: set SEARCH_PROVIDER and SEARCH_API_KEY for real research.",
    demo: true,
  }];
}

const POSITIVE = ["kind", "generous", "donated", "humble", "gracious", "apologized", "volunteer", "beloved", "praised"];
const NEGATIVE = ["rude", "scandal", "lied", "arrogant", "lawsuit", "abusive", "cheating", "meltdown", "criticized"];

function heuristicScore(results) {
  const text = results.map((r) => `${r.title} ${r.snippet}`).join(" ").toLowerCase();
  let score = 5;
  for (const w of POSITIVE) if (text.includes(w)) score += 0.7;
  for (const w of NEGATIVE) if (text.includes(w)) score -= 0.7;
  return Math.max(0, Math.min(10, Math.round(score * 10) / 10));
}

async function llmScore(person, category, results) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null;
  const evidence = results.map((r, i) => `[${i + 1}] ${r.title}\n${r.snippet}\n${r.url}`).join("\n\n");
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || "claude-sonnet-4-5",
      max_tokens: 500,
      messages: [{ role: "user", content:
        `Score how likable ${person} seems on "${category.label}" (${category.blurb}), 0-10, ` +
        `using ONLY this evidence. If evidence is thin, score near 5 and say so. ` +
        `Reply as JSON: {"score": number, "summary": "2-3 plain sentences"}\n\n${evidence}` }],
    }),
  });
  const j = await r.json();
  const text = j.content?.[0]?.text || "";
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return null;
  const parsed = JSON.parse(match[0]);
  return { score: Math.max(0, Math.min(10, Number(parsed.score))), summary: String(parsed.summary || "") };
}

export async function evaluateCategory(person, categoryId) {
  const category = categoryById(categoryId);
  if (!category) throw new Error(`unknown category: ${categoryId}`);
  const seen = new Set();
  const results = [];
  for (const q of category.queries) {
    for (const r of await search(q.replaceAll("{name}", person))) {
      if (!seen.has(r.url)) { seen.add(r.url); results.push(r); }
    }
  }
  const top = filterSources(results);
  const llm = await llmScore(person, category, top).catch(() => null);
  return {
    categoryId,
    label: category.label,
    score: llm?.score ?? heuristicScore(top),
    summary: llm?.summary || (top[0]?.demo
      ? "Demo mode — connect a search provider for a real verdict."
      : `Based on ${top.length} sources found for ${category.label.toLowerCase()}.`),
    sources: top.map(({ title, url, reliability }) => ({ title, url, reliability })),
  };
}

export async function runEvaluation(job, save) {
  // Pull whatever we already know about this person from the S3 cache.
  let record = await loadPerson(job.person).catch(() => null);
  if (!record) record = { person: job.person, profile: null, categories: {} };
  if (!record.profile) {
    record.profile = await fetchProfile(job.person).catch(() => null);
    if (record.profile) record.person = record.profile.name;
  }
  const missing = job.categories.filter(({ categoryId }) => !isFresh(record.categories[categoryId]));
  // $5/day cap across everyone: only uncached categories cost money.
  if (!(await reserveBudget(missing.length * COST_PER_CATEGORY_USD))) {
    return { ...job, status: "budget_exceeded", profile: record.profile,
      breakdown: cachedBreakdown(job, record),
      error: "Daily research budget reached. Cached results shown; try again tomorrow." };
  }
  const breakdown = [];
  for (const { categoryId, weight } of job.categories) {
    let entry = record.categories[categoryId];
    if (!isFresh(entry)) {
      entry = { ...(await evaluateCategory(record.person, categoryId)),
        evaluatedAt: new Date().toISOString() };
      record.categories[categoryId] = entry;
      await savePerson(record); // persist as we go; partial progress is kept
    }
    breakdown.push({ ...entry, weight, cached: !missing.some((m) => m.categoryId === categoryId) });
    await save({ ...job, status: "researching", profile: record.profile, breakdown });
  }
  const totalWeight = breakdown.reduce((s, b) => s + b.weight, 0) || 1;
  const overall = Math.round(
    (breakdown.reduce((s, b) => s + b.score * b.weight, 0) / totalWeight) * 10) / 10;
  return { ...job, status: "done", profile: record.profile, breakdown, overall,
    finishedAt: new Date().toISOString() };
}

function cachedBreakdown(job, record) {
  return job.categories
    .filter(({ categoryId }) => record.categories[categoryId])
    .map(({ categoryId, weight }) => ({ ...record.categories[categoryId], weight, cached: true }));
}
