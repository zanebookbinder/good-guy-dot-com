// Source reliability. We only score from outlets we'd trust in an argument.
// Anything not listed is "unknown" and gets down-weighted, not trusted.
const TRUSTED = [
  "nytimes.com","washingtonpost.com","wsj.com","theguardian.com","bbc.com","bbc.co.uk",
  "npr.org","apnews.com","reuters.com","bloomberg.com","theatlantic.com","newyorker.com",
  "vanityfair.com","rollingstone.com","variety.com","hollywoodreporter.com","espn.com",
  "theathletic.com","si.com","people.com","time.com","forbes.com","wired.com",
  "latimes.com","chicagotribune.com","bostonglobe.com","sfchronicle.com","usatoday.com",
  "cnn.com","nbcnews.com","abcnews.go.com","cbsnews.com","pbs.org","smithsonianmag.com",
  "nationalgeographic.com","cnbc.com","axios.com","politico.com","theverge.com","vulture.com","ew.com",
  "deadline.com","billboard.com","pitchfork.com","snopes.com","factcheck.org","politifact.com","c-span.org",
  "economist.com","ft.com","newsweek.com","thehill.com","npr.org",
  "nationalgeographic.com","scientificamerican.com","nature.com","science.org",
  "wikipedia.org","britannica.com","biography.com","thefamouspeople.com",
];
// Gossip/tabloid/SEO-farm territory: never score from these.
const BLOCKED = [
  "dailymail.co.uk","thesun.co.uk","nypost.com","tmz.com","pagesix.com","radaronline.com",
  "okmagazine.com","usmagazine.com","intouchweekly.com","lifeandstylemag.com",
  "star-magazine.com","nationalenquirer.com","theblast.com","heavy.com","distractify.com",
  "thethings.com","screenrant.com","cbr.com","fandom.com","quora.com","reddit.com",
  "pinterest.com","facebook.com","instagram.com","tiktok.com","x.com","twitter.com",
];

export function domainOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; }
}
const matches = (domain, list) => list.some((d) => domain === d || domain.endsWith("." + d));

export function reliability(url) {
  const d = domainOf(url);
  if (matches(d, BLOCKED)) return "blocked";
  if (matches(d, TRUSTED)) return "trusted";
  if (d.endsWith(".gov") || d.endsWith(".edu")) return "trusted";
  return "unknown";
}

// Keep trusted first, unknown only if we have nothing better, blocked never.
export function filterSources(results) {
  const tagged = results.map((r) => ({ ...r, reliability: reliability(r.url) }))
    .filter((r) => r.reliability !== "blocked");
  const trusted = tagged.filter((r) => r.reliability === "trusted");
  return (trusted.length >= 2 ? trusted : tagged).slice(0, 6);
}
