// Local dev talks to the dev server; in prod, set this to the API Gateway
// URL from the SAM stack outputs.
const API_URL = location.hostname === "localhost" ? "http://localhost:8787" : "https://REPLACE-ME.execute-api.us-east-1.amazonaws.com";

// Keep ids in sync with backend/src/categories.mjs.
const CATEGORIES = [
  ["fans", "Kindness to fans", "How they treat the people who made them famous"],
  ["staff", "Treatment of staff", "Crew, assistants, service workers"],
  ["charity", "Giving back", "Charity, volunteering, money where their mouth is"],
  ["honesty", "Honesty", "Owning mistakes vs. lying and cover-ups"],
  ["humility", "Humility", "Gracious, or main-character syndrome?"],
  ["humor", "Sense of humor", "Can they take a joke?"],
  ["family", "Family & friends", "What the people closest to them say"],
  ["work-ethic", "Work ethic", "Shows up prepared, or phones it in?"],
  ["environment", "Environment", "Private jets vs. walking the walk"],
  ["politics", "Politics", "What they stand for, who they endorse and donate to"],
  ["legal-trouble", "Legal trouble", "Arrests, lawsuits, settlements, allegations"],
  ["scandals", "Scandals", "The controversies that follow them around"],
];

const selected = new Map(); // categoryId -> weight
const grid = document.querySelector("#categories");
for (const [id, label, blurb] of CATEGORIES) {
  const el = document.createElement("div");
  el.className = "category";
  el.innerHTML = `<strong>${label}</strong><small>${blurb}</small>
    <label class="weight">How much do you care?
      <input type="range" min="1" max="5" value="3">
    </label>`;
  el.addEventListener("click", (e) => {
    if (e.target.tagName === "INPUT") return;
    if (selected.has(id)) { selected.delete(id); el.classList.remove("selected"); }
    else { selected.set(id, 3); el.classList.add("selected"); }
  });
  el.querySelector("input").addEventListener("input", (e) => selected.set(id, Number(e.target.value)));
  grid.append(el);
}

// Autocomplete from the pre-generated celebrity list (Wikidata, living,
// famous enough to have Wikipedia pages in 40+ languages). Sorted by fame.
let celebrities = [];
fetch("data/celebrities.json").then((r) => r.json()).then((list) => { celebrities = list; }).catch(() => {});
const personInput = document.querySelector("#person");
const suggestions = document.querySelector("#suggestions");
let activeIndex = -1;
function showSuggestions() {
  const q = personInput.value.trim().toLowerCase();
  activeIndex = -1;
  if (q.length < 2) { suggestions.hidden = true; return; }
  const starts = [], contains = [];
  for (const c of celebrities) {
    const n = c.name.toLowerCase();
    if (n.startsWith(q) || n.split(" ").some((w) => w.startsWith(q))) starts.push(c);
    else if (n.includes(q)) contains.push(c);
    if (starts.length >= 8) break;
  }
  const matches = [...starts, ...contains].slice(0, 8);
  suggestions.innerHTML = matches.map((c) =>
    `<li data-name="${c.name.replaceAll('"', "&quot;")}"><span>${c.name}</span><small>${c.profession}</small></li>`).join("");
  suggestions.hidden = !matches.length;
  for (const li of suggestions.children) {
    li.addEventListener("mousedown", () => {
      personInput.value = li.dataset.name;
      suggestions.hidden = true;
    });
  }
}
personInput.addEventListener("input", showSuggestions);
personInput.addEventListener("keydown", (e) => {
  const items = [...suggestions.children];
  if (suggestions.hidden || !items.length) return;
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    activeIndex = (activeIndex + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
    items.forEach((li, i) => li.classList.toggle("active", i === activeIndex));
  } else if (e.key === "Enter" && activeIndex >= 0) {
    e.preventDefault();
    personInput.value = items[activeIndex].dataset.name;
    suggestions.hidden = true;
  } else if (e.key === "Escape") suggestions.hidden = true;
});
document.addEventListener("click", (e) => {
  if (!e.target.closest(".search-box")) suggestions.hidden = true;
});

const error = document.querySelector("#error");
document.querySelector("#search-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const person = document.querySelector("#person").value.trim();
  if (!selected.size) { error.textContent = "Pick at least one category first."; return; }
  error.textContent = "";
  const res = await fetch(`${API_URL}/evaluations`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ person, categories: [...selected].map(([categoryId, weight]) => ({ categoryId, weight })) }),
  });
  if (!res.ok) { error.textContent = "That didn't work. Try again?"; return; }
  const job = await res.json();
  document.querySelector("#picker").hidden = true;
  const report = document.querySelector("#report");
  report.hidden = false;
  document.querySelector("#report-title").textContent = `Is ${person} a good guy?`;
  poll(job.id);
});

async function poll(id) {
  const overall = document.querySelector("#overall");
  const breakdown = document.querySelector("#breakdown");
  for (;;) {
    const job = await (await fetch(`${API_URL}/evaluations/${id}`)).json();
    if (job.status === "failed") { overall.innerHTML = "<small>Research hit a snag. Try again.</small>"; return; }
    if (job.status === "budget_exceeded") { render(job); overall.innerHTML = `<small>${job.error}</small>`; return; }
    render(job);
    if (job.status === "done") return;
    overall.innerHTML = `<div class="spin">Digging around online… (${job.breakdown.length}/${job.categories.length} categories)</div>`;
    await new Promise((r) => setTimeout(r, 1500));
  }
}

function renderProfile(p) {
  if (!p) return "";
  const facts = [
    p.age != null && `${p.age} years old`,
    p.birthPlace && `born in ${p.birthPlace}`,
    p.country,
    p.family?.spouse?.length && `married to ${p.family.spouse.join(", ")}`,
    p.family?.children?.length && `${p.family.children.length} kid${p.family.children.length > 1 ? "s" : ""}`,
    p.roles?.length && p.roles.join(", "),
  ].filter(Boolean).join(" · ");
  return `<div class="profile">
    ${p.photo ? `<img src="${p.photo}" alt="${p.name}">` : ""}
    <div><strong>${p.name}</strong>${p.description ? ` — ${p.description}` : ""}
      <div class="facts">${facts}</div>
      ${p.wikipediaUrl ? `<a href="${p.wikipediaUrl}" target="_blank" rel="noreferrer">Wikipedia</a>` : ""}
    </div></div>`;
}

function render(job) {
  document.querySelector("#profile").innerHTML = renderProfile(job.profile);
  if (job.status === "done") {
    document.querySelector("#overall").innerHTML =
      `${job.overall}<small>out of 10, by your standards</small>`;
  }
  document.querySelector("#breakdown").innerHTML = job.breakdown.map((b) => `
    <article class="card">
      <h3>${b.label} <span>${b.score}/10</span></h3>
      <div class="meter"><div style="width:${b.score * 10}%"></div></div>
      <p>${b.summary}</p>
      <ul>${b.sources.map((s) => `<li><a href="${s.url}" target="_blank" rel="noreferrer">${s.title}</a>${s.reliability === "unknown" ? " (unverified source)" : ""}</li>`).join("")}</ul>
    </article>`).join("");
}

document.querySelector("#again").addEventListener("click", () => location.reload());
