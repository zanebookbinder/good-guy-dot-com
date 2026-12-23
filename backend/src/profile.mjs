// Basic facts + photo from Wikipedia/Wikidata. Free, no key, and citable.
const UA = { "user-agent": "good-guy-dot-com/0.1 (https://github.com/zanebookbinder/good-guy-dot-com)" };

export const slugify = (name) =>
  name.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

async function getJson(url) {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
}

export const PROFILE_VERSION = 2; // bump to refetch cached profiles after changing how facts are derived

export async function fetchProfile(person) {
  // Resolve the name to a Wikipedia page first.
  const search = await getJson(
    `https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=1&srsearch=${encodeURIComponent(person)}`);
  const title = search.query?.search?.[0]?.title;
  if (!title) return null;
  const summary = await getJson(
    `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`);
  const profile = {
    name: summary.title,
    description: summary.description || null,       // e.g. "Canadian actor"
    extract: summary.extract || null,
    photo: summary.thumbnail?.source || summary.originalimage?.source || null,
    wikipediaUrl: summary.content_urls?.desktop?.page || null,
    age: null, birthDate: null, deathDate: null, birthPlace: null, country: null,
    family: null, roles: [], party: [],
    v: PROFILE_VERSION,
    sources: [{ title: `Wikipedia: ${summary.title}`, url: summary.content_urls?.desktop?.page }],
  };
  // Wikidata for structured facts.
  const qid = summary.wikibase_item;
  if (qid) {
    try {
      const wd = await getJson(`https://www.wikidata.org/wiki/Special:EntityData/${qid}.json`);
      const claims = wd.entities[qid].claims || {};
      const labels = await resolveLabels(collectIds(claims));
      const val = (prop) => claims[prop]?.[0]?.mainsnak?.datavalue?.value;
      const labelOf = (prop) => {
        const v = val(prop);
        return v?.id ? labels[v.id] || null : null;
      };
      const labelsOf = (prop) => (claims[prop] || [])
        .map((c) => c.mainsnak?.datavalue?.value?.id)
        .filter(Boolean).map((id) => labels[id]).filter(Boolean);
      const dob = val("P569")?.time;               // date of birth
      if (dob) {
        profile.birthDate = dob.slice(1, 11);
        const born = new Date(profile.birthDate);
        profile.age = Math.floor((Date.now() - born) / 3.15576e10);
      }
      const dod = val("P570")?.time;               // date of death
      if (dod) { profile.deathDate = dod.slice(1, 11); profile.age = null; }
      profile.birthPlace = await cityAndRegion(val("P19")?.id).catch(() => labelOf("P19"));
      profile.country = labelOf("P27");            // citizenship
      const spouse = labelsOf("P26"), children = labelsOf("P40");
      if (spouse.length || children.length) profile.family = { spouse, children };
      // Current party membership only (memberships with an end date are past ones).
      const current = (prop) => (claims[prop] || []).filter((c) => !c.qualifiers?.P582)
        .map((c) => c.mainsnak?.datavalue?.value?.id).filter(Boolean).map((id) => labels[id]).filter(Boolean);
      profile.party = current("P102");
      const preferred = (claims.P106 || []).filter((c) => c.rank === "preferred")
        .map((c) => labels[c.mainsnak?.datavalue?.value?.id]).filter(Boolean);
      profile.roles = topRoles(labelsOf("P106"), summary.description, { preferred, heldOffice: (claims.P39 || []).length > 0 });
      profile.sources.push({ title: "Wikidata", url: `https://www.wikidata.org/wiki/${qid}` });
    } catch { /* Wikipedia facts alone are fine */ }
  }
  return profile;
}

function collectIds(claims) {
  const ids = new Set();
  for (const prop of ["P19", "P27", "P26", "P40", "P106", "P39", "P102"])
    for (const c of claims[prop] || []) {
      const id = c.mainsnak?.datavalue?.value?.id;
      if (id) ids.add(id);
    }
  return [...ids];
}

async function resolveLabels(ids) {
  if (!ids.length) return {};
  const j = await getJson(
    `https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=labels&languages=en&ids=${ids.join("|")}`);
  const out = {};
  for (const [id, e] of Object.entries(j.entities || {})) out[id] = e.labels?.en?.value;
  return out;
}

// ---- birthplace: "City, Region" (never a hospital) ----
const entityCache = new Map();
async function entity(id) {
  if (!entityCache.has(id)) {
    const j = await getJson(`https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=claims|labels&languages=en&ids=${id}`);
    entityCache.set(id, j.entities[id]);
  }
  return entityCache.get(id);
}
const first = (e, prop) => e.claims?.[prop]?.[0]?.mainsnak?.datavalue?.value?.id;
const label = (e) => e.labels?.en?.value;
const VENUE = /hospital|medical cent|clinic|infirmary|maternity|health cent|birth cent/i;
// Wikidata classes of "first-level" regions we want to show with a city: US states, Canadian provinces, etc.
const REGION_TYPES = new Set(["Q35657", "Q11828004", "Q5852411", "Q3336843", "Q10864048", "Q107390", "Q1221156"]);
async function cityAndRegion(placeId) {
  if (!placeId) return null;
  let e = await entity(placeId);
  for (let i = 0; i < 3 && e && VENUE.test(label(e) || ""); i++) { // hospitals etc. -> the city they're in
    const up = first(e, "P131"); if (!up) break; e = await entity(up);
  }
  const city = label(e);
  if (!city) return null;
  // Breadth-first up the "located in" links (an entity can have several) looking for a state/province.
  const ids = (x, prop) => (x.claims?.[prop] || []).map((c) => c.mainsnak?.datavalue?.value?.id).filter(Boolean);
  const seen = new Set([placeId]);
  let frontier = ids(e, "P131");
  for (let depth = 0; depth < 3 && frontier.length; depth++) {
    const level = await Promise.all(frontier.slice(0, 6).map((id) => entity(id).catch(() => null)));
    const hit = level.find((x) => x && (x.claims?.P31 || []).some((c) => REGION_TYPES.has(c.mainsnak?.datavalue?.value?.id)));
    if (hit) return `${city}, ${label(hit)}`;
    frontier = [...new Set(level.flatMap((x) => (x ? ids(x, "P131") : [])))].filter((id) => !seen.has(id));
    frontier.forEach((id) => seen.add(id));
  }
  const country = first(e, "P17"); // country
  return country ? `${city}, ${label(await entity(country))}` : city;
}

// ---- occupations: just the one or two that define them ----
const GENERIC_ROLE = /^(athlete|person|statesperson|human|public figure|celebrity|writer|author)$/i;
const simple1 = (r) => /actor$/i.test(r);
function topRoles(roles, description = "", { preferred = [], heldOffice = false } = {}) {
  const d = (description || "").toLowerCase();
  // film/television/stage/voice actor all read as "actor"; one entry per word is plenty.
  const simple = roles.map((r) => (/^(film|television|stage|voice|child) actor$/i.test(r) ? "actor" : r));
  const unique = [...new Set(simple)].filter((r) => !GENERIC_ROLE.test(r));
  // Occupations named in Wikipedia's one-line description come first, then Wikidata's own order.
  // Drop a role that's just part of a longer one ("American football" vs "American football player").
  const distinct = unique.filter((r) => !unique.some((o) => o !== r && o.toLowerCase().includes(r.toLowerCase())));
  const mentioned = distinct.filter((r) => d.includes(r.toLowerCase()));
  // Wikidata flags the defining occupation with "preferred" rank; holding public office makes them a politician first.
  const lead = [...preferred, ...(heldOffice && /president|prime minister|senator|governor|mayor|congress|minister|chancellor|politician/i.test(description)
    ? distinct.filter((r) => /^politician$/i.test(r)) : [])];
  return [...new Set([...lead, ...mentioned, ...distinct])].filter((r) => distinct.includes(r) || simple1(r)).slice(0, 2);
}
