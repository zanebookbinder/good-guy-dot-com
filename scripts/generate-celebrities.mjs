// Regenerates frontend/data/celebrities.json from Wikidata.
// One SPARQL query per occupation (a single all-celebrities query times out).
// "Famous enough" = at least MIN_SITELINKS Wikipedia language editions.
// Run: node scripts/generate-celebrities.mjs
import { writeFile, mkdir } from "node:fs/promises";

// Thresholds are tried in order per occupation: broad ones can hit Wikidata's 60s timeout.
const THRESHOLDS = (process.env.THRESHOLDS || "20,30,45").split(",").map(Number);
// ONLY="actor,politician" retries just those occupations and merges into the existing file
// (needed because the biggest occupations time out on Wikidata at low thresholds).
const ONLY = process.env.ONLY ? new Set(process.env.ONLY.split(",")) : null;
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
  ["film actor", "Q10800557"], ["television actor", "Q10798782"], ["stage actor", "Q2259451"],
  ["voice actor", "Q214917"], ["singer-songwriter", "Q488205"], ["DJ", "Q130857"],
  ["record producer", "Q183945"], ["composer", "Q36834"], ["guitarist", "Q855091"],
  ["pianist", "Q486748"], ["drummer", "Q386854"], ["screenwriter", "Q28389"],
  ["athlete", "Q2066131"], ["footballer", "Q937857"], ["cricketer", "Q12299841"],
  ["professional wrestler", "Q13474373"], ["cyclist", "Q2309784"], ["sprinter", "Q11513337"],
  ["skier", "Q4270517"], ["figure skater", "Q13219587"], ["rugby player", "Q13414980"],
  ["snowboarder", "Q16947937"], ["Olympic athlete", "Q11513337"], ["sports commentator", "Q2309784"],
  ["podcaster", "Q16151379"], ["streamer", "Q60315403"], ["magician", "Q1028181"],
  ["dancer", "Q5716684"], ["fashion designer", "Q3501317"], ["activist", "Q15253558"],
];

const people = new Map();
for (const [profession, qid] of OCCUPATIONS) {
  if (ONLY && !ONLY.has(profession)) continue;
  let results = null;
  for (const min of THRESHOLDS) {
  const query = `SELECT ?personLabel ?sitelinks WHERE {
    ?person wdt:P106 wd:${qid}; wikibase:sitelinks ?sitelinks.
    FILTER(?sitelinks >= ${min}) FILTER NOT EXISTS { ?person wdt:P570 ?death }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
  } ORDER BY DESC(?sitelinks) LIMIT 8000`;
  const url = "https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(query);
  const res = await fetch(url, { headers: { "user-agent": "good-guy-dot-com/0.1" } });
  if (!res.ok) { console.error(profession, `>=${min}`, res.status); continue; }
  results = (await res.json()).results; break;
  }
  if (!results) { console.error("giving up on", profession); continue; }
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

// In ONLY mode, keep everyone already in the file and add the new people after them.
const existing = ONLY ? JSON.parse(await (await import("node:fs/promises")).readFile(new URL("../frontend/data/celebrities.json", import.meta.url), "utf8")) : [];
const have = new Set(existing.map((c) => c.name));
const list = ONLY ? [...existing, ...[...people.values()].filter((p) => !have.has(p.name)).sort((a, b) => b.sitelinks - a.sitelinks).map(({ name, professions }) => ({ name, profession: professions.slice(0, 3).join(", ") }))] : [...people.values()]
  .sort((a, b) => b.sitelinks - a.sitelinks)
  .map(({ name, professions }) => ({ name, profession: professions.slice(0, 3).join(", ") }));
await mkdir(new URL("../frontend/data", import.meta.url), { recursive: true });
await writeFile(new URL("../frontend/data/celebrities.json", import.meta.url),
  JSON.stringify(list));
console.log("wrote", list.length, "celebrities");
