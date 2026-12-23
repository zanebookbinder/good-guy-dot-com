// Wikipedia is the first source for every category: it's well edited, current, and covers
// controversies, legal history, career and politics. We fetch the article once per research
// run and hand each category only the paragraphs that mention what it's about.
const UA = { "user-agent": "good-guy-dot-com/0.1 (https://github.com/zanebookbinder/good-guy-dot-com)" };

export async function fetchArticle(profile) {
  const url = profile?.wikipediaUrl;
  const title = url && decodeURIComponent(url.split("/wiki/")[1] || "").replaceAll("_", " ");
  if (!title) return null;
  const r = await fetch("https://en.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&redirects=1&format=json&titles=" +
    encodeURIComponent(title), { headers: UA });
  if (!r.ok) return null;
  const page = Object.values((await r.json()).query?.pages || {})[0];
  if (!page?.extract) return null;
  return { title: page.title, url, paragraphs: parse(page.extract) };
}

const SKIP = /^(references|external links|notes|further reading|see also|bibliography|sources|footnotes|filmography|discography|awards and nominations|honors)/i;
// Plain-text extracts mark headings as "== Heading ==". Returns [{section, text}] in article order.
function parse(text) {
  const out = [];
  let section = "Introduction", skipping = false;
  for (const line of text.split("\n")) {
    const h = line.match(/^(={2,})\s*(.+?)\s*\1\s*$/);
    if (h) { section = h[2]; skipping = SKIP.test(section); continue; }
    const t = line.trim();
    if (!skipping && t.length > 40) out.push({ section, text: t });
  }
  return out;
}

const CHAR_BUDGET = 7000;
// Lead paragraphs for context, then the paragraphs that mention this category's keywords most.
export function excerptFor(article, keywords) {
  if (!article?.paragraphs.length) return null;
  const kw = keywords.map((k) => k.toLowerCase());
  const score = (p) => { const t = p.text.toLowerCase(); let n = 0; for (const k of kw) if (t.includes(k)) n++; return n; };
  const ps = article.paragraphs.map((p, i) => ({ ...p, i, hits: score(p) }));
  const lead = ps.filter((p) => p.section === "Introduction").slice(0, 2);
  let used = lead.reduce((n, p) => n + p.text.length, 0);
  const picked = new Set(lead.map((p) => p.i));
  for (const p of [...ps].sort((a, b) => b.hits - a.hits || a.i - b.i)) {
    if (!p.hits || picked.has(p.i)) continue;
    if (used + p.text.length > CHAR_BUDGET) { if (used > CHAR_BUDGET * 0.8) break; continue; }
    picked.add(p.i); used += p.text.length;
  }
  const text = ps.filter((p) => picked.has(p.i)).map((p) => `[${p.section}] ${p.text}`).join("\n");
  return { title: `Wikipedia: ${article.title}`, url: article.url, snippet: text, reliability: "trusted", wiki: true };
}
