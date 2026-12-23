// Local dev talks to the dev server; in prod, set this to the API Gateway
// URL from the SAM stack outputs.
const API_URL = location.hostname === "localhost" ? "http://localhost:8787" : "https://REPLACE-ME.execute-api.us-east-1.amazonaws.com";

// Keep ids in sync with backend/src/categories.mjs.
const MAX_PICKS = 8;
// The category catalog comes from the API (backend/src/categories.mjs), the single source of truth.
let CATEGORIES = [], CAT = {}, GROUPS = [];

// ---------- helpers ----------
// Escape anything from the network (LLM text, search titles, Wikipedia) before innerHTML.
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const safeUrl = (u) => (/^https?:\/\//i.test(u) ? esc(u) : "#");
const $ = (s) => document.querySelector(s);

// localStorage wrapper. Swap this for account-backed storage later.
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode etc. */ } },
};

// ---------- icons (24px stroke icons) ----------
const P = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  users: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3 2.7-5 6-5s6 2 6 5"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14.5c2.4 0 4 1.5 4 3.5"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v8h14v-8M12 8v12"/><path d="M12 8c-1-3-5-3-5-1s3 1 5 1zm0 0c1-3 5-3 5-1s-3 1-5 1z"/>',
  shield: '<path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  sprout: '<path d="M12 21v-8"/><path d="M12 13c0-4 3-6 7-6 0 4-3 6-7 6z"/><path d="M12 15c0-3-2-5-6-5 0 3 2 5 6 5z"/>',
  smile: '<circle cx="12" cy="12" r="9"/><path d="M8 14c1 2 2.500 3 4 3s3-1 4-3M9 9.500v.01M15 9.500v.01"/>',
  home: '<path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-5h4v5"/>',
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5h6v2M3 13h18"/>',
  leaf: '<path d="M5 19c0-9 5-14 15-14 0 10-5 15-15 14z"/><path d="M5 19c3-5 6-8 10-10"/>',
  landmark: '<path d="M3 21h18M5 21V10M10 21V10M14 21V10M19 21V10M3 10l9-6 9 6z"/>',
  scale: '<path d="M12 4v16M7 20h10M5 7h14"/><path d="M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z"/>',
  alert: '<path d="M12 3l10 17H2z"/><path d="M12 10v4M12 17.500v.01"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  grip: '<circle cx="9" cy="6" r="1.300" fill="currentColor"/><circle cx="15" cy="6" r="1.300" fill="currentColor"/><circle cx="9" cy="12" r="1.300" fill="currentColor"/><circle cx="15" cy="12" r="1.300" fill="currentColor"/><circle cx="9" cy="18" r="1.300" fill="currentColor"/><circle cx="15" cy="18" r="1.300" fill="currentColor"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  cake: '<path d="M4 20h16v-7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2z"/><path d="M4 16c3 2 5-2 8 0s5-2 8 0M12 11V7M12 4v.01"/>',
  pin: '<path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z"/><circle cx="12" cy="10" r="2.500"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  ring: '<circle cx="12" cy="14" r="6"/><path d="m9 4 3 3 3-3-1.500-1h-3z"/>',
  baby: '<circle cx="12" cy="12" r="9"/><path d="M12 3c0 2 1 3 3 3M9 11v.01M15 11v.01M9.500 15c1.500 1 3.500 1 5 0"/>',
  star: '<path d="m12 3 2.700 5.600 6.100.8-4.500 4.200 1.100 6.100L12 16.800 6.600 19.700l1.100-6.100L3.200 9.400l6.100-.8z"/>',
  sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  wiki: '<path d="M3 5l4 14 4-10 4 10 4-14"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
};
const icon = (name, size = 18) =>
  `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ""}</svg>`;

// ---------- state ----------
let prefs = []; // ordered category ids, most important first (loaded from storage once the catalog arrives)
let history = store.get("gg.history", []);
let chosen = [];
let pendingPerson = null; // search typed before priorities were set
let currentName = null;
let runToken = 0;

const weightFor = (i, n) => (n < 2 ? 5 : Math.round(5 - (4 * i) / (n - 1))); // rank -> backend weight 1..5
const scoreColor = (s) => `hsl(${Math.round((Math.max(0, Math.min(10, s)) / 10) * 130)} 70% 42%)`;

function show(view) {
  for (const id of ["welcome", "pick", "order", "report"]) $("#" + id).hidden = id !== view;
}

// ---------- static chrome ----------
$("#logo-mark").innerHTML = icon("check", 20);
$("#search-icon").innerHTML = icon("search", 18);
$("#history-title").innerHTML = `${icon("clock", 14)} History`;
// Collapsible history sidebar (remembered).
let sideCollapsed = store.get("gg.sideCollapsed", false);
function applySidebar() {
  document.querySelector(".shell").classList.toggle("collapsed", sideCollapsed);
  $("#toggle-history").innerHTML = icon(sideCollapsed ? "right" : "left", 18);
  $("#toggle-history").setAttribute("aria-label", sideCollapsed ? "Expand history" : "Collapse history");
}
$("#toggle-history").addEventListener("click", () => { sideCollapsed = !sideCollapsed; store.set("gg.sideCollapsed", sideCollapsed); applySidebar(); });
applySidebar();
function refreshPrefsButton() { $("#edit-prefs").innerHTML = `${icon("sliders", 16)} Priorities`; }
refreshPrefsButton();

// ---------- priorities: pick ----------
function optBtn(c, chosenSide, disabled) {
  return `<button type="button" class="opt${c.compact ? " compact" : ""}${c.side === "right" ? " right" : ""}" data-id="${c.id}"${disabled ? " disabled" : ""}>
    <span class="ico">${icon(c.icon, c.compact ? 16 : 20)}</span>
    <span class="txt"><strong>${esc(c.label)}</strong>${c.compact ? "" : `<small>${esc(c.blurb)}</small>`}</span>
    <span class="act">${icon(chosenSide ? "x" : "plus", 16)}</span></button>`;
}
// Opposing options render side by side in one row; singles render alone.
function optRows(rows, disabled) {
  const out = [], seen = new Set();
  for (const c of rows) {
    if (seen.has(c.id)) continue;
    seen.add(c.id);
    const twin = c.opposite && rows.find((r) => r.id === c.opposite && !seen.has(r.id));
    if (twin) { // left-leaning option in the left column, right-leaning in the right
      seen.add(twin.id);
      const [l, r] = c.side === "right" ? [twin, c] : [c, twin];
      out.push(`<li class="pair">${optBtn(l, false, disabled)}${optBtn(r, false, disabled)}</li>`);
    } else out.push(c.side ? `<li class="pair">${optBtn(c, false, disabled)}</li>` : `<li>${optBtn(c, false, disabled)}</li>`);
  }
  return out.join("");
}
function renderPick() {
  const full = chosen.length >= MAX_PICKS;
  // Hide options that conflict with something already chosen (e.g. can't pick both sides of an issue).
  const open = (c) => !chosen.includes(c.id) && !chosen.includes(c.opposite);
  $("#available").innerHTML = GROUPS.map((g) => {
    const rows = CATEGORIES.filter((c) => c.group === g && open(c));
    const main = rows.filter((c) => !c.compact), small = rows.filter((c) => c.compact);
    if (!rows.length) return "";
    return `<li class="group-label">${esc(g)}</li>` + optRows(main, full) +
      (small.length ? `<li class="group-label sub">Specific positions</li>` + optRows(small, full) : "");
  }).join("");
  $("#chosen").innerHTML = chosen.map((id) => `<li>${optBtn(CAT[id], true)}</li>`).join("");
  $("#chosen-count").textContent = `${chosen.length}/${MAX_PICKS}`;
  $("#cap-note").hidden = chosen.length < MAX_PICKS;
  $("#chosen-empty").hidden = chosen.length > 0;
  document.querySelectorAll(".next-rank").forEach((b) => { b.disabled = chosen.length === 0; });
}
function openPick(note) {
  chosen = [...prefs];
  $("#pick-note").textContent = note || "Click attributes on the left to add them to what matters to you (up to 8).";
  renderPick();
  show("pick");
}
document.addEventListener("click", (e) => {
  const opt = e.target.closest("#pick .opt");
  if (!opt) return;
  const id = opt.dataset.id;
  if (!chosen.includes(id) && chosen.length >= MAX_PICKS) return;
  chosen = chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id];
  prefs = [...chosen]; store.set("gg.prefs", prefs); // autosave on every change
  renderPick();
});
const goRank = () => {
  if (!chosen.length) return;
  renderRanking();
  show("order");
};
document.querySelectorAll(".next-rank").forEach((b) => b.addEventListener("click", goRank));

// ---------- priorities: rank ----------
function renderRanking() {
  $("#ranking").innerHTML = prefs.map((id, i) => {
    const c = CAT[id];
    return `<li class="rank" draggable="true" data-id="${id}">
      <span class="grip">${icon("grip", 18)}</span><span class="n">${i + 1}</span>
      <span class="ico opt-ico">${icon(c.icon, 20)}</span>
      <span class="txt"><strong>${esc(c.label)}</strong><small>${esc(c.blurb)}</small></span>
      <span class="mv"><button type="button" data-mv="-1" aria-label="Move up">${icon("up", 16)}</button>
      <button type="button" data-mv="1" aria-label="Move down">${icon("down", 16)}</button></span></li>`;
  }).join("");
}
function movePref(from, to) {
  if (to < 0 || to >= prefs.length || from === to) return;
  const [x] = prefs.splice(from, 1);
  prefs.splice(to, 0, x);
  store.set("gg.prefs", prefs);
  renderRanking();
}
$("#ranking").addEventListener("click", (e) => {
  const b = e.target.closest("[data-mv]");
  if (!b) return;
  const i = prefs.indexOf(b.closest(".rank").dataset.id);
  movePref(i, i + Number(b.dataset.mv));
});
let dragId = null;
$("#ranking").addEventListener("dragstart", (e) => {
  const li = e.target.closest(".rank"); if (!li) return;
  dragId = li.dataset.id; li.classList.add("dragging"); e.dataTransfer.effectAllowed = "move";
});
$("#ranking").addEventListener("dragover", (e) => {
  e.preventDefault();
  document.querySelectorAll(".rank.over").forEach((x) => x.classList.remove("over"));
  e.target.closest(".rank")?.classList.add("over");
});
$("#ranking").addEventListener("drop", (e) => {
  e.preventDefault();
  const li = e.target.closest(".rank");
  if (li && dragId) movePref(prefs.indexOf(dragId), prefs.indexOf(li.dataset.id));
  dragId = null;
});
$("#ranking").addEventListener("dragend", () => { dragId = null; renderRanking(); });
$("#back-pick").addEventListener("click", () => openPick());
const saveOrder = () => {
  store.set("gg.prefs", prefs);
  refreshPrefsButton();
  if (pendingPerson) { const p = pendingPerson; pendingPerson = null; search(p); } else showHome();
};
document.querySelectorAll(".save-order").forEach((b) => b.addEventListener("click", saveOrder));
$("#edit-prefs").addEventListener("click", () => openPick());

// ---------- home ----------
function showHome() {
  currentName = null; renderHistory();
  if (!prefs.length) { openPick("Start by choosing what makes someone a good guy to you."); return; }
  $("#welcome").innerHTML = `<div class="hero"><h1>Is your favorite celebrity a good guy?</h1>
    <p class="muted">Search anyone in the bar above. We'll dig around and score them on what you care about, most important first.</p></div>
    <h2 class="list-title">Your priorities</h2>
    <ol class="prio-list" style="--rows:${Math.ceil(prefs.length / 2)}">${prefs.map((id, i) => `<li class="prio"><span class="n">${i + 1}</span><span class="ico">${icon(CAT[id].icon, 18)}</span><span class="lbl">${esc(CAT[id].label)}</span></li>`).join("")}</ol>
    <div class="actions center" style="margin-top:28px"><button class="btn ghost" id="welcome-edit" type="button">${icon("sliders", 16)} Edit priorities</button></div>`;
  $("#welcome-edit").addEventListener("click", () => openPick());
  show("welcome");
}

// ---------- history ----------
function renderHistory() {
  $("#history-empty").hidden = history.length > 0;
  $("#clear-history").hidden = history.length === 0;
  $("#history").innerHTML = history.map((h, i) => `<li><div class="hist${h.name === currentName ? " active" : ""}" data-i="${i}">
    ${h.photo ? `<img class="avatar" src="${safeUrl(h.photo)}" alt="" loading="lazy">` : `<span class="avatar">${icon("user", 18)}</span>`}
    <span class="name">${esc(h.name)}</span>
    ${h.overall != null ? `<span class="mini" style="background:${scoreColor(h.overall)}">${esc(h.overall)}</span>` : ""}
    <button class="del" data-del="${i}" type="button" aria-label="Remove">${icon("x", 14)}</button></div></li>`).join("");
}
$("#history").addEventListener("click", (e) => {
  const del = e.target.closest("[data-del]");
  if (del) { history.splice(Number(del.dataset.del), 1); store.set("gg.history", history); renderHistory(); return; }
  const row = e.target.closest(".hist");
  if (row && !busy) { const h = history[Number(row.dataset.i)]; if (h) { runToken++; currentName = h.name; renderHistory(); renderReport(h.job, h.job.person, true); } }
});
$("#clear-history").addEventListener("click", () => { history = []; store.set("gg.history", history); renderHistory(); });
function addHistory(job) {
  const name = job.profile?.name || job.person;
  history = [{ name, photo: job.profile?.photo || null, overall: job.overall ?? null, job, at: Date.now() },
    ...history.filter((h) => h.name.toLowerCase() !== name.toLowerCase())].slice(0, 30);
  store.set("gg.history", history);
  currentName = name;
  renderHistory();
}

// ---------- autocomplete ----------
let celebrities = [];
fetch("data/celebrities.json").then((r) => r.json()).then((l) => { celebrities = l; }).catch(() => {});
const personInput = $("#person");
const suggestions = $("#suggestions");
let activeIndex = -1;
function renderSuggestions(matches) {
  activeIndex = -1;
  suggestions.innerHTML = matches.map((c) =>
    `<li data-name="${esc(c.name)}"><span>${esc(c.name)}</span><small>${esc(c.profession)}</small></li>`).join("");
  suggestions.hidden = !matches.length;
  for (const li of suggestions.children) {
    li.addEventListener("mousedown", () => { personInput.value = li.dataset.name; suggestions.hidden = true; });
  }
}
// Fallback: the pre-generated list misses people, so top it up from Wikipedia's title search.
let wikiTimer = null, wikiSeq = 0;
function wikiTopUp(q, have) {
  clearTimeout(wikiTimer);
  const seq = ++wikiSeq;
  wikiTimer = setTimeout(async () => {
    try {
      const url = "https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=prefixsearch&gpslimit=8&prop=description&gpssearch=" + encodeURIComponent(q);
      const pages = Object.values((await (await fetch(url)).json()).query?.pages || {}).sort((a, b) => a.index - b.index);
      if (seq !== wikiSeq || personInput.value.trim().toLowerCase() !== q) return; // stale
      const names = new Set(have.map((c) => c.name.toLowerCase()));
      const extra = pages.filter((p) => !names.has(p.title.toLowerCase()) && p.description && !/disambiguation/i.test(p.description))
        .map((p) => ({ name: p.title, profession: p.description }));
      if (extra.length) renderSuggestions([...have, ...extra].slice(0, 8));
    } catch { /* offline: local list only */ }
  }, 200);
}
function showSuggestions() {
  const q = personInput.value.trim().toLowerCase();
  if (q.length < 2) { wikiSeq++; suggestions.hidden = true; return; }
  const starts = [], contains = [];
  for (const c of celebrities) {
    const n = c.name.toLowerCase();
    if (n.startsWith(q) || n.split(" ").some((w) => w.startsWith(q))) starts.push(c);
    else if (n.includes(q)) contains.push(c);
    if (starts.length >= 8) break;
  }
  const matches = [...starts, ...contains].slice(0, 8);
  renderSuggestions(matches);
  if (matches.length < 8) wikiTopUp(q, matches);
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
    e.preventDefault(); personInput.value = items[activeIndex].dataset.name; suggestions.hidden = true;
  } else if (e.key === "Escape") suggestions.hidden = true;
});
document.addEventListener("click", (e) => { if (!e.target.closest(".search-box")) suggestions.hidden = true; });

// ---------- search + report ----------
$("#search-form").addEventListener("submit", (e) => {
  e.preventDefault();
  suggestions.hidden = true;
  const person = personInput.value.trim();
  if (!person) { // no browser tooltip; just nudge the field
    personInput.classList.remove("shake"); void personInput.offsetWidth; personInput.classList.add("shake");
    personInput.focus(); return;
  }
  search(person);
});

let busy = false;
function setBusy(b) {
  busy = b;
  const btn = document.querySelector("#search-form button");
  btn.disabled = b; btn.textContent = b ? "Researching…" : "Investigate";
  personInput.readOnly = b;
}

async function search(person) {
  if (busy) return;
  setBusy(true);
  try { await runSearch(person); } finally { setBusy(false); }
}

async function runSearch(person) {
  if (!prefs.length) { pendingPerson = person; openPick(`Before checking ${person}, choose what matters to you.`); return; }
  const token = ++runToken;
  currentName = null; renderHistory();
  renderReport({ person, status: "queued", breakdown: [], categories: prefs }, person, false);
  let job;
  try {
    const res = await fetch(`${API_URL}/evaluations`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ person, categories: prefs.map((categoryId, i) => ({ categoryId, weight: weightFor(i, prefs.length) })) }),
    });
    if (!res.ok) throw new Error(String(res.status));
    job = await res.json();
  } catch { renderReport({ person, status: "failed", breakdown: [], categories: prefs }, person, false); return; }
  let misses = 0;
  while (token === runToken) {
    try {
      job = await (await fetch(`${API_URL}/evaluations/${job.id}`)).json();
      misses = 0;
    } catch { if (++misses > 5) { job.status = "failed"; } }
    if (token !== runToken) return;
    renderReport(job, person, false);
    if (["done", "failed", "budget_exceeded"].includes(job.status)) {
      if (job.status === "done") addHistory(job);
      return;
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
}

function factChips(p) {
  if (!p) return "";
  const f = [];
  if (p.age != null) f.push(["cake", `${p.age} years old`]);
  if (p.birthPlace) f.push(["pin", `Born in ${p.birthPlace}`]);
  if (p.country) f.push(["globe", p.country]);
  if (p.family?.spouse?.length) f.push(["ring", `Married to ${p.family.spouse.join(", ")}`]);
  if (p.family?.children?.length) f.push(["baby", `${p.family.children.length} kid${p.family.children.length > 1 ? "s" : ""}`]);
  if (p.roles?.length) f.push(["star", p.roles.join(", ")]);
  return f.map(([i, t]) => `<span class="fact">${icon(i, 15)}${esc(t)}</span>`).join("") +
    (p.wikipediaUrl ? `<a class="fact" href="${safeUrl(p.wikipediaUrl)}" target="_blank" rel="noreferrer">${icon("external", 14)}Wikipedia</a>` : "");
}

function renderReport(job, person, fromHistory) {
  const p = job.profile;
  const done = job.status === "done";
  const total = (job.categories || []).length;
  const scoreBox = done && job.overall == null
    ? `<div class="score wait"><div><b>–</b><small>not enough evidence</small></div></div>`
    : done
    ? `<div class="score" style="--sc:${scoreColor(job.overall)};--glow:${scoreColor(job.overall).replace("hsl", "hsla").replace(")", " / .4)")}"><div><b>${esc(job.overall)}</b><small>out of 10</small></div></div>`
    : job.status === "failed" || job.status === "budget_exceeded" ? ""
    : `<div class="score wait"><div class="spinner"></div></div>`;
  let status = "";
  if (job.status === "failed") status = `<div class="banner">Research hit a snag. Try searching again.</div>`;
  else if (job.status === "budget_exceeded") status = `<div class="banner">${esc(job.error)}</div>`;
  else if (!done) status = `<div class="status-line"><div class="spinner" style="width:16px;height:16px;border-width:2px"></div>Digging around online… ${job.breakdown.length}/${total} categories</div>`;
  const hasScore = (b) => b.score != null;
  const ordered = [...job.breakdown.filter(hasScore), ...job.breakdown.filter((b) => !hasScore(b))]; // no-evidence cards sink to the bottom
  const cards = ordered.map((b, i) => {
    const c = CAT[b.categoryId];
    const none = !hasScore(b);
    return `<article class="card${none ? " noscore" : ""}" style="--sc:${none ? "var(--muted)" : scoreColor(b.score)}">
      <div class="card-head"><span class="ico">${icon(c?.icon || "star", 20)}</span>
        <h3>${esc(b.label)}<small>Priority #${(job.categories || []).findIndex((x) => x.categoryId === b.categoryId) + 1 || i + 1}${b.kind === "alignment" ? " · how closely they match" : ""}${b.cached ? " · cached" : ""}</small></h3>
        <span class="pill">${none ? "–" : esc(b.score)}</span></div>
      ${none ? "" : `<div class="meter"><div style="width:${Number(b.score) * 10}%"></div></div>`}
      <p>${esc(b.summary)}</p>
      ${b.sources.length ? `<ul>${b.sources.map((s) => `<li><a href="${safeUrl(s.url)}" target="_blank" rel="noreferrer">${icon("external", 13)}<span>${esc(s.title)} ${s.reliability === "unknown" ? '<span class="unv">· unverified</span>' : ""}</span></a></li>`).join("")}</ul>` : ""}
    </article>`;
  }).join("");
  $("#report").innerHTML = `
    <div class="person-card">
      ${p?.photo ? `<img class="photo" src="${safeUrl(p.photo)}" alt="${esc(p.name)}">` : `<div class="photo">${icon("user", 48)}</div>`}
      <div class="pc-main">
        <div class="name-row"><h1>${esc(p?.name || person)}</h1>${scoreBox}</div>
        ${p?.description ? `<p class="desc">${esc(p.description)}</p>` : ""}
        <div class="facts">${factChips(p)}</div>
      </div>
    </div>
    ${status}
    <div class="cards">${cards}</div>
    <p class="fine-print">Scores are built from public reporting and linked sources. It's a vibe check with receipts, not a court verdict.${fromHistory ? " Showing your saved result." : ""}</p>`;
  show("report");
}

$(".logo").addEventListener("click", (e) => { e.preventDefault(); if (!busy) showHome(); });

async function init() {
  try {
    CATEGORIES = (await (await fetch(`${API_URL}/categories`)).json()).categories;
  } catch {
    $("#welcome").innerHTML = `<div class="hero"><h1>Can't reach the server</h1><p class="muted">Start the API (cd backend &amp;&amp; npm run dev), then reload.</p></div>`;
    show("welcome"); return;
  }
  CAT = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));
  GROUPS = [...new Set(CATEGORIES.map((c) => c.group))];
  prefs = store.get("gg.prefs", []).filter((id) => CAT[id]).slice(0, MAX_PICKS);
  showHome();
}
init();
