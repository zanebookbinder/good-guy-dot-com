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
  ["comebacks", "Grace under pressure", "Criticism, failure, bad press"],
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
    render(job);
    if (job.status === "done") return;
    overall.innerHTML = `<div class="spin">Digging around online… (${job.breakdown.length}/${job.categories.length} categories)</div>`;
    await new Promise((r) => setTimeout(r, 1500));
  }
}

function render(job) {
  if (job.status === "done") {
    document.querySelector("#overall").innerHTML =
      `${job.overall}<small>out of 10, by your standards</small>`;
  }
  document.querySelector("#breakdown").innerHTML = job.breakdown.map((b) => `
    <article class="card">
      <h3>${b.label} <span>${b.score}/10</span></h3>
      <div class="meter"><div style="width:${b.score * 10}%"></div></div>
      <p>${b.summary}</p>
      <ul>${b.sources.map((s) => `<li><a href="${s.url}" target="_blank" rel="noreferrer">${s.title}</a></li>`).join("")}</ul>
    </article>`).join("");
}

document.querySelector("#again").addEventListener("click", () => location.reload());
