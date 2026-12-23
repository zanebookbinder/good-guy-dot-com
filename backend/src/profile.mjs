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
      profile.birthPlace = labelOf("P19");
      profile.country = labelOf("P27");            // citizenship
      const spouse = labelsOf("P26"), children = labelsOf("P40");
      if (spouse.length || children.length) profile.family = { spouse, children };
      // Current party membership only (memberships with an end date are past ones).
      const current = (prop) => (claims[prop] || []).filter((c) => !c.qualifiers?.P582)
        .map((c) => c.mainsnak?.datavalue?.value?.id).filter(Boolean).map((id) => labels[id]).filter(Boolean);
      profile.party = current("P102");
      profile.roles = [...new Set([...labelsOf("P106"), ...labelsOf("P39")])].slice(0, 6);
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
