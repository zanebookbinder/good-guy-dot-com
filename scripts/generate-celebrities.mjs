// Regenerates frontend/data/celebrities.json from Wikidata.
// One SPARQL query per occupation (a single all-celebrities query times out).
// "Famous enough" = at least MIN_SITELINKS Wikipedia language editions.
// Run: node scripts/generate-celebrities.mjs
import { writeFile, mkdir } from "node:fs/promises";

const MIN_SITELINKS = 40;
const OCCUPATIONS = [
  ["actor", "Q33999"], ["singer", "Q177220"], ["musician", "Q639669"],
  ["rapper", "Q2252262"], ["comedian", "Q245068"], ["film director", "Q2526255"],
  ["TV presenter", "Q947873"], ["model", "Q4610556"], ["politician", "Q82955"],
  ["businessperson", "Q43845"], ["writer", "Q36180"], ["YouTuber", "Q17125263"],
  ["influencer", "Q29042957"], ["chef", "Q3499072"],
  ["soccer player", "Q937857"], ["basketball player", "Q3665646"],
  ["tennis player", "Q10833314"], ["golfer", "Q11303721"], ["boxer", "Q11338576"],
  ["racing driver", "Q10349745"], ["American football player", "Q19204627"],
  ["baseball player", "Q10871364"], ["ice hockey player", "Q11774891"],
  ["swimmer", "Q10843402"], ["gymnast", "Q15117395"], ["MMA fighter", "Q11615688"],
];

const people = new Map();
for (const [profession, qid] of OCCUPATIONS) {
  const query = `SELECT ?personLabel ?sitelinks WHERE {
    ?person wdt:P106 wd:${qid}; wikibase:sitelinks ?sitelinks.
    FILTER(?sitelinks >= ${MIN_SITELINKS}) FILTER NOT EXISTS { ?person wdt:P570 ?death }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
  } ORDER BY DESC(?sitelinks) LIMIT 4000`;
  const url = "https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(query);
  const res = await fetch(url, { headers: { "user-agent": "good-guy-dot-com/0.1" } });
  if (!res.ok) { console.error(profession, res.status); continue; }
  const { results } = await res.json();
  for (const b of results.bindings) {
    const name = b.personLabel.value;
    if (/^Q\d+$/.test(name)) continue; // no English label
    const entry = people.get(name) || { name, professions: [], sitelinks: 0 };
    if (!entry.professions.includes(profession)) entry.professions.push(profession);
    entry.sitelinks = Math.max(entry.sitelinks, Number(b.sitelinks.value));
    people.set(name, entry);
  }
  console.log(profession, results.bindings.length, "total so far", people.size);
}

const list = [...people.values()]
  .sort((a, b) => b.sitelinks - a.sitelinks)
  .map(({ name, professions }) => ({ name, profession: professions.slice(0, 3).join(", ") }));
await mkdir(new URL("../frontend/data", import.meta.url), { recursive: true });
await writeFile(new URL("../frontend/data/celebrities.json", import.meta.url),
  JSON.stringify(list));
console.log("wrote", list.length, "celebrities");
