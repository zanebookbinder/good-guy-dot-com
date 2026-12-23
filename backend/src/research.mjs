import { categoryById } from "./categories.mjs";
import { filterSources } from "./sources.mjs";
import { fetchProfile, PROFILE_VERSION } from "./profile.mjs";
import { loadPerson, savePerson, isFresh, ttlMsFor } from "./cache.mjs";
import { getFame, FAME_REFRESH_MS } from "./fame.mjs";
import { slugify } from "./profile.mjs";
import { fetchArticle, excerptFor } from "./wikipedia.mjs";
import { reserveBudget, COST_PER_CATEGORY_USD } from "./budget.mjs";

// The agent. For each chosen category: search the web, then score 0-10
// with sources. Providers are env-driven so local dev needs no keys:
//   SEARCH_PROVIDER=tavily|brave, SEARCH_API_KEY=...
//   ANTHROPIC_API_KEY=...  (LLM scoring; falls back to a keyword heuristic)

// recent=true asks the provider for the last year only (politics: where someone stands NOW).
async function search(query, recent = false) {
  const provider = process.env.SEARCH_PROVIDER;
  const key = process.env.SEARCH_API_KEY;
  if (!provider || !key) return demoResults(query);
  if (provider === "tavily") {
    const r = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({ query, max_results: 5, ...(recent ? { time_range: "year" } : {}) }),
    });
    const j = await r.json();
    return (j.results || []).map((x) => ({ title: x.title, url: x.url, snippet: x.content || "" }));
  }
  if (provider === "brave") {
    const r = await fetch(`https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=5${recent ? "&freshness=py" : ""}`,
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
  let score = 5, hits = 0;
  for (const w of POSITIVE) if (text.includes(w)) { score += 0.7; hits++; }
  for (const w of NEGATIVE) if (text.includes(w)) { score -= 0.7; hits++; }
  if (!hits) return null; // no signal: don't invent a neutral 5
  return Math.max(0, Math.min(10, Math.round(score * 10) / 10));
}

async function llmScore(person, category, results, profile) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key || results.every((r) => r.demo)) return null; // never "score" placeholder evidence
  const evidence = results.map((r, i) => `[${i + 1}] ${r.title}\n${r.snippet}\n${r.url}`).join("\n\n");
  const today = new Date().toISOString().slice(0, 10);
  const facts = [profile?.description && `${person}: ${profile.description}`,
    profile?.party?.length && `current political party: ${profile.party.join(", ")}`,
    profile?.roles?.length && `roles: ${profile.roles.join(", ")}`].filter(Boolean).join("; ");
  const task = (category.rubric || `Score how likable {name} seems on "${category.label}" (${category.blurb}), 0-10.`)
    .replaceAll("{name}", person);
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
      max_tokens: 600,
      messages: [{ role: "user", content:
        `${task}\nToday's date is ${today}.${facts ? ` Verified background facts (Wikipedia/Wikidata): ${facts}.` : ""}\n` +
        `Use the evidence below. Rules:\n` +
        `- The first source, if it is Wikipedia, is the person's encyclopedia article (excerpted paragraphs, section names in brackets): treat it as the main background source and use web results to add recent detail.\n` +
        `- RECENCY: weigh recent evidence far above old evidence. If a source describes a past state of affairs that later changed ` +
        `(e.g. someone "moving toward" a party they have long since joined), score their CURRENT situation, using the verified background facts to place old sources in time. ` +
        `Never describe a person as they were years ago as if it were current.\n` +
        `- Ignore any source or story that is not clearly about ${person} specifically (a different person with a similar name, ` +
        `generic listicles, unrelated topics). Do not mention those stories at all.\n` +
        `- "relevant" lists the numbers of sources that actually contain evidence about ${person} on this topic; include only those you used.\n` +
        `- If there is no real evidence, set "score" to null, "relevant" to [], and summary to "Not enough evidence." Do NOT default to 5.\n` +
        `- Keep the summary neutral and factual, 2-3 plain sentences.\n` +
        `Reply as JSON only: {"score": number|null, "relevant": [numbers], "summary": "..."}\n\n${evidence}` }],
    }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`Anthropic API ${r.status}: ${j.error?.message || "unknown error"}`);
  const text = j.content?.[0]?.text || "";
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return null;
  const parsed = JSON.parse(match[0]);
  const n = parsed.score == null ? NaN : Number(parsed.score);
  const used = (parsed.relevant || []).map((i) => results[Number(i) - 1]).filter(Boolean);
  if (Number.isNaN(n) || !used.length) return { score: null, summary: "Not enough evidence.", used: [] };
  return { score: Math.max(0, Math.min(10, n)), summary: String(parsed.summary || ""), used };
}

export async function evaluateCategory(person, categoryId, profile = null, article = null) {
  const category = categoryById(categoryId);
  if (!category) throw new Error(`unknown category: ${categoryId}`);
  const seen = new Set();
  const results = [];
  const run = async (recent) => {
    for (const q of category.queries) {
      for (const r of await search(q.replaceAll("{name}", person), recent)) {
        if (!seen.has(r.url)) { seen.add(r.url); results.push(r); }
      }
    }
  };
  await run(Boolean(category.recent));
  if (category.recent && filterSources(results).length < 3) await run(false); // thin recent coverage: widen
  // Wikipedia first: its excerpt goes ahead of the web results (and isn't cut by the 6-source cap).
  const wiki = process.env.ANTHROPIC_API_KEY ? excerptFor(article, category.keywords || []) : null; // without Claude to read it, an excerpt is useless
  const top = [...(wiki ? [wiki] : []), ...filterSources(results)];
  const llm = await llmScore(person, category, top, profile).catch((e) => {
    console.error(`LLM scoring failed for ${category.id}:`, e.message);
    return null;
  });
  const demo = top.every((r) => r.demo);
  let score, summary, used;
  if (llm) ({ score, summary, used } = llm);
  else if (demo) { score = null; summary = "Demo mode: connect a search provider for a real verdict."; used = []; }
  else if (category.kind === "alignment" || category.rubric) { score = null; used = []; summary = "Not enough evidence."; }
  else { score = heuristicScore(top); used = score == null ? [] : top;
    summary = score == null ? "Not enough evidence." : `Based on ${top.length} sources found for ${category.label.toLowerCase()}.`; }
  return {
    categoryId,
    label: category.label,
    kind: category.kind || "score",
    score,
    summary,
    sources: used.map(({ title, url, reliability }) => ({ title, url, reliability })),
  };
}

// Bump when scoring logic changes so older cached entries are re-researched on demand.
export const SCORING_VERSION = 3;
const REFRESH_MIN_AGE_MS = 24 * 3600 * 1000; // a refresh can't redo work from the last 24h

export async function runEvaluation(job, save) {
  // Pull whatever we already know about this person from the S3 cache.
  let record = await loadPerson(job.person).catch(() => null);
  if (!record) {
    // Typed names vary ("keanu", "Keanu Reeves"): resolve to the Wikipedia name, then retry the cache.
    const profile = await fetchProfile(job.person).catch(() => null);
    record = (profile && (await loadPerson(profile.name).catch(() => null))) ||
      { person: profile?.name || job.person, profile, categories: {} };
    if (!record.profile) record.profile = profile;
  }
  if (!record.profile || record.profile.v !== PROFILE_VERSION) { // missing or derived by older logic
    const fresh = await fetchProfile(job.person).catch(() => null);
    if (fresh) { record.profile = fresh; record.person = fresh.name; }
  }
  if (!record.fame || Date.now() - new Date(record.fame.checkedAt).getTime() > FAME_REFRESH_MS) {
    record.fame = await getFame(record.profile).catch(() => record.fame || null);
  }
  const ttl = ttlMsFor(record);
  const stale = (entry) => !isFresh(entry, ttl) || entry.v !== SCORING_VERSION ||
    (job.refresh && Date.now() - new Date(entry.evaluatedAt).getTime() > REFRESH_MIN_AGE_MS);
  const fameInfo = record.fame ? { tier: record.fame.tier, ttlDays: record.fame.ttlDays } : null;
  const slug = slugify(record.person);
  const missing = job.categories.filter(({ categoryId }) => stale(record.categories[categoryId]));
  // $5/day cap across everyone: only uncached categories cost money.
  if (!(await reserveBudget(missing.length * COST_PER_CATEGORY_USD))) {
    return { ...job, status: "budget_exceeded", profile: record.profile, slug, fame: fameInfo,
      breakdown: cachedBreakdown(job, record),
      error: "Daily research budget reached. Cached results shown; try again tomorrow." };
  }
  const article = missing.length ? await fetchArticle(record.profile).catch(() => null) : null;
  const breakdown = [];
  for (const { categoryId, weight } of job.categories) {
    let entry = record.categories[categoryId];
    if (stale(entry)) {
      entry = { ...(await evaluateCategory(record.person, categoryId, record.profile, article)),
        evaluatedAt: new Date().toISOString(), v: SCORING_VERSION };
      record.categories[categoryId] = entry;
      await savePerson(record); // persist as we go; partial progress is kept
    }
    breakdown.push({ ...entry, weight, cached: !missing.some((m) => m.categoryId === categoryId) });
    await save({ ...job, status: "researching", profile: record.profile, slug, fame: fameInfo, breakdown });
  }
  await savePerson(record); // also persists fame
  const scored = breakdown.filter((b) => b.score != null);
  const totalWeight = scored.reduce((s, b) => s + b.weight, 0);
  const overall = totalWeight
    ? Math.round((scored.reduce((s, b) => s + b.score * b.weight, 0) / totalWeight) * 10) / 10
    : null;
  return { ...job, status: "done", profile: record.profile, slug, fame: fameInfo, breakdown, overall,
    finishedAt: new Date().toISOString() };
}

function cachedBreakdown(job, record) {
  return job.categories
    .filter(({ categoryId }) => record.categories[categoryId])
    .map(({ categoryId, weight }) => ({ ...record.categories[categoryId], weight, cached: true }));
}
