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
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.900 4.900l1.400 1.400M17.700 17.700l1.400 1.400M2 12h2M20 12h2M4.900 19.100l1.400-1.400M17.700 6.300l1.400-1.400"/>',
  moon: '<path d="M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  share: '<circle cx="6" cy="12" r="2.500"/><circle cx="18" cy="6" r="2.500"/><circle cx="18" cy="18" r="2.500"/><path d="m8.200 10.800 7.600-3.600M8.200 13.200l7.600 3.600"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4l2-2M20 20v-5h-5"/>',
  compare: '<path d="M8 3 4 7l4 4M4 7h12M16 21l4-4-4-4M20 17H8"/>',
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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const slugify = (n) => n.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const fmtDate = (iso) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
let toastTimer = null;
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("on"), 2600); }
const weightFor = (i, n) => (n < 2 ? 5 : Math.round(5 - (4 * i) / (n - 1))); // rank -> backend weight 1..5
const scoreColor = (s) => `hsl(${Math.round((Math.max(0, Math.min(10, s)) / 10) * 130)} 70% 42%)`;

function show(view) {
  for (const id of ["welcome", "pick", "order", "compare", "report"]) $("#" + id).hidden = id !== view;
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
// Dark mode: follows the system until you click the toggle, then remembers your choice.
const darkNow = () => document.documentElement.dataset.theme === "dark" ||
  (!document.documentElement.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches);
function paintThemeButton() { $("#theme-toggle").innerHTML = icon(darkNow() ? "sun" : "moon", 18); }
$("#theme-toggle").addEventListener("click", () => {
  const next = darkNow() ? "light" : "dark";
  document.documentElement.dataset.theme = next; store.set("gg.theme", next); paintThemeButton();
});
paintThemeButton();
$("#open-compare").innerHTML = `${icon("compare", 16)} Compare`;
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
// Not researched ahead of time: just the most searched-for names, one click to run them.
const POPULAR = ["Taylor Swift", "Donald Trump", "Beyoncé", "LeBron James", "Elon Musk", "Keanu Reeves", "Dwayne Johnson", "Zendaya",
  "Cristiano Ronaldo", "Lionel Messi", "Barack Obama", "Oprah Winfrey", "Ryan Reynolds", "Rihanna", "Tom Hanks", "Kim Kardashian"];
const thumbs = new Map();
function loadPopularPhotos() {
  document.querySelectorAll("#popular .pop").forEach(async (btn) => {
    const n = btn.dataset.name;
    try {
      if (!thumbs.has(n)) {
        const j = await (await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(n)}`)).json();
        thumbs.set(n, j.thumbnail?.source || null);
      }
      const src = thumbs.get(n);
      if (src) btn.querySelector(".av").innerHTML = `<img src="${safeUrl(src)}" alt="" loading="lazy">`;
    } catch { /* initials stay */ }
  });
}
$("#welcome").addEventListener("click", (e) => {
  const pop = e.target.closest(".pop");
  if (pop && !busy) { personInput.value = pop.dataset.name; search(pop.dataset.name); }
  if (e.target.closest("#welcome-compare")) openCompare("");
});
function showHome() {
  currentName = null; renderHistory();
  if (!prefs.length) { openPick("Start by choosing what makes someone a good guy to you."); return; }
  $("#welcome").innerHTML = `<div class="hero"><h1>Is your favorite celebrity a good guy?</h1>
    <p class="muted">Search anyone in the bar above. We'll dig around and score them on what you care about, most important first.</p></div>
    <h2 class="list-title">Popular</h2><div class="popular" id="popular">${POPULAR.map((n) => `<button class="pop" type="button" data-name="${esc(n)}"><span class="av">${esc(n.split(" ").map((w) => w[0]).slice(0, 2).join(""))}</span>${esc(n)}</button>`).join("")}</div>
    <h2 class="list-title">Your priorities</h2>
    <ol class="prio-list" style="--rows:${Math.ceil(prefs.length / 2)}">${prefs.map((id, i) => `<li class="prio"><span class="n">${i + 1}</span><span class="ico">${icon(CAT[id].icon, 18)}</span><span class="lbl">${esc(CAT[id].label)}</span></li>`).join("")}</ol>
    <div class="actions center" style="margin-top:28px"><button class="btn ghost" id="welcome-edit" type="button">${icon("sliders", 16)} Edit priorities</button> <button class="btn ghost" id="welcome-compare" type="button">${icon("compare", 16)} Compare two people</button></div>`;
  $("#welcome-edit").addEventListener("click", () => openPick());
  show("welcome");
  loadPopularPhotos();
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
  if (row && !busy) { const h = history[Number(row.dataset.i)]; if (h) { runToken++; currentName = h.name; renderHistory(); renderReport(h.job, h.job.person, { fromHistory: true }); } }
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
// Wires type-ahead onto any text input (main search + both compare boxes).
function attachAutocomplete(input, list) {
  let active = -1, timer = null, seq = 0;
  const render = (matches) => {
    active = -1;
    list.innerHTML = matches.map((c) =>
      `<li data-name="${esc(c.name)}"><span>${esc(c.name)}</span><small>${esc(c.profession)}</small></li>`).join("");
    list.hidden = !matches.length;
    for (const li of list.children) li.addEventListener("mousedown", () => { input.value = li.dataset.name; list.hidden = true; });
  };
  // The pre-generated list misses people, so top it up from Wikipedia's title search, keeping only
  // humans (Wikidata "instance of: human"), so campaigns, books and cities never show up.
  const topUp = (q, have) => {
    clearTimeout(timer);
    const my = ++seq;
    timer = setTimeout(async () => {
      try {
        const w = await (await fetch("https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=prefixsearch&gpslimit=15&prop=description|pageprops&ppprop=wikibase_item&gpssearch=" + encodeURIComponent(q))).json();
        const pages = Object.values(w.query?.pages || {}).sort((x, y) => x.index - y.index).filter((p) => p.pageprops?.wikibase_item);
        if (!pages.length || my !== seq) return;
        const ids = pages.map((p) => "wd:" + p.pageprops.wikibase_item).join(" ");
        const sparql = `SELECT ?i WHERE { VALUES ?i { ${ids} } ?i wdt:P31 wd:Q5 }`;
        const r = await (await fetch("https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(sparql))).json();
        const human = new Set(r.results.bindings.map((b) => b.i.value.split("/").pop()));
        if (my !== seq || input.value.trim().toLowerCase() !== q) return; // stale
        const names = new Set(have.map((c) => c.name.toLowerCase()));
        const extra = pages.filter((p) => human.has(p.pageprops.wikibase_item) && !names.has(p.title.toLowerCase()))
          .map((p) => ({ name: p.title, profession: p.description || "" }));
        if (extra.length) render([...have, ...extra].slice(0, 8));
      } catch { /* offline or rate limited: local list only */ }
    }, 250);
  };
  input.addEventListener("input", () => {
    const q = input.value.trim().toLowerCase();
    if (q.length < 2) { seq++; list.hidden = true; return; }
    const starts = [], contains = [];
    for (const c of celebrities) {
      const n = c.name.toLowerCase();
      if (n.startsWith(q) || n.split(" ").some((w) => w.startsWith(q))) starts.push(c);
      else if (n.includes(q)) contains.push(c);
      if (starts.length >= 8) break;
    }
    const matches = [...starts, ...contains].slice(0, 8);
    render(matches);
    if (matches.length < 8) topUp(q, matches);
  });
  input.addEventListener("keydown", (e) => {
    const items = [...list.children];
    if (list.hidden || !items.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      active = (active + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
      items.forEach((li, i) => li.classList.toggle("active", i === active));
    } else if (e.key === "Enter" && active >= 0) {
      e.preventDefault(); input.value = items[active].dataset.name; list.hidden = true;
    } else if (e.key === "Escape") list.hidden = true;
  });
  document.addEventListener("click", (e) => { if (!e.target.closest(".search-box")) list.hidden = true; });
}
const personInput = $("#person");
attachAutocomplete(personInput, $("#suggestions"));
attachAutocomplete($("#cmp-a"), $("#cmp-a").nextElementSibling);
attachAutocomplete($("#cmp-b"), $("#cmp-b").nextElementSibling);

// ---------- research jobs ----------
let busy = false;
function setBusy(b) {
  busy = b;
  const btn = document.querySelector("#search-form button");
  btn.disabled = b; btn.textContent = b ? "Researching…" : "Investigate";
  personInput.readOnly = b;
  $("#cmp-go").disabled = b;
  document.querySelectorAll("#report [data-act='refresh'], #report [data-act='mine']").forEach((x) => { x.disabled = b; });
}
const TERMINAL = ["done", "failed", "budget_exceeded"];
// Start a research job and poll it to the end. `alive()` lets callers abandon it; returns null if abandoned.
async function fetchJob(person, categories, { refresh = false, onUpdate, alive = () => true } = {}) {
  const res = await fetch(`${API_URL}/evaluations`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ person, refresh, categories }),
  });
  if (!res.ok) throw new Error(String(res.status));
  let job = await res.json(), misses = 0;
  while (alive()) {
    try { job = await (await fetch(`${API_URL}/evaluations/${job.id}`)).json(); misses = 0; }
    catch { if (++misses > 5) return { ...job, status: "failed" }; }
    if (!alive()) return null;
    onUpdate?.(job);
    if (TERMINAL.includes(job.status)) return job;
    await sleep(1500);
  }
  return null;
}
const prefCategories = () => prefs.map((categoryId, i) => ({ categoryId, weight: weightFor(i, prefs.length) }));

// ---------- search + report ----------
$("#search-form").addEventListener("submit", (e) => {
  e.preventDefault();
  $("#suggestions").hidden = true;
  const person = personInput.value.trim();
  if (!person) { // no browser tooltip; just nudge the field
    personInput.classList.remove("shake"); void personInput.offsetWidth; personInput.classList.add("shake");
    personInput.focus(); return;
  }
  search(person);
});

let currentJob = null; // the job on screen (actions like share/refresh/report use it)
async function search(person, opts = {}) {
  if (busy) return;
  setBusy(true);
  try { await runSearch(person, opts); } finally { setBusy(false); }
}

async function runSearch(person, { refresh = false, categories } = {}) {
  if (!prefs.length && !categories) { pendingPerson = person; openPick(`Before checking ${person}, choose what matters to you.`); return; }
  const cats = categories || prefCategories();
  const token = ++runToken;
  currentName = null; renderHistory();
  renderReport({ person, status: "queued", breakdown: [], categories: cats }, person);
  try {
    const job = await fetchJob(person, cats, {
      refresh, alive: () => token === runToken,
      onUpdate: (j) => renderReport(j, person),
    });
    if (job?.status === "done") addHistory(job);
  } catch { if (token === runToken) renderReport({ person, status: "failed", breakdown: [], categories: cats }, person); }
}

function factChips(p) {
  if (!p) return "";
  const f = [];
  if (p.age != null) f.push(["cake", `${p.age} years old`]);
  if (p.deathDate) f.push(["cake", `Died ${p.deathDate.slice(0, 4)}`]);
  if (p.birthPlace) f.push(["pin", `Born in ${p.birthPlace}`]);
  if (p.country) f.push(["globe", p.country]);
  if (p.family?.spouse?.length) f.push(["ring", `Married to ${p.family.spouse.join(", ")}`]);
  if (p.family?.children?.length) f.push(["baby", `${p.family.children.length} kid${p.family.children.length > 1 ? "s" : ""}`]);
  if (p.roles?.length) f.push(["star", p.roles.slice(0, 2).join(", ")]);
  return f.map(([i, t]) => `<span class="fact">${icon(i, 15)}${esc(t)}</span>`).join("") +
    (p.wikipediaUrl ? `<a class="fact" href="${safeUrl(p.wikipediaUrl)}" target="_blank" rel="noreferrer">${icon("external", 14)}Wikipedia</a>` : "");
}

// How solid is the evidence behind a score? Based on how many sources, and how many from trusted outlets.
function evidenceOf(b) {
  const n = b.sources.length, t = b.sources.filter((s) => s.reliability === "trusted").length;
  if (!n) return null;
  const level = t >= 3 || (t >= 2 && n >= 4) ? "strong" : t >= 1 || n >= 3 ? "moderate" : "weak";
  return { level, label: { strong: "Strong evidence", moderate: "Moderate evidence", weak: "Thin evidence" }[level], title: `${n} source${n > 1 ? "s" : ""}, ${t} from trusted outlets` };
}
const evBadge = (b) => { const e = evidenceOf(b); return e ? `<span class="ev ${e.level}" title="${esc(e.title)}"><i></i><i></i><i></i>${e.label}</span>` : ""; };
const FAME_NOTE = {
  hot: (d) => `In the news lately, so results refresh every ${d} days`,
  normal: (d) => `Results are kept for ${d} days`,
  quiet: () => "Not in the spotlight, so results are kept for a year",
};
const DAY = 24 * 3600 * 1000;

function renderReport(job, person, opts = {}) {
  currentJob = job;
  const p = job.profile;
  const name = p?.name || person;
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
  if (opts.missing) status += `<div class="banner">${opts.missing} of the attributes in this link haven't been researched for ${esc(name)} yet. Check them with your own priorities to fill them in.</div>`;
  const hasScore = (b) => b.score != null;
  const ordered = [...job.breakdown.filter(hasScore), ...job.breakdown.filter((b) => !hasScore(b))]; // no-evidence cards sink to the bottom
  const cards = ordered.map((b, i) => {
    const c = CAT[b.categoryId];
    const none = !hasScore(b);
    return `<article class="card${none ? " noscore" : ""}" style="--sc:${none ? "var(--muted)" : scoreColor(b.score)}">
      <div class="card-head"><span class="ico">${icon(c?.icon || "star", 20)}</span>
        <h3>${esc(b.label)}<small>Priority #${(job.categories || []).findIndex((x) => x.categoryId === b.categoryId) + 1 || i + 1}${b.kind === "alignment" ? " · how closely they match" : ""}</small></h3>
        <span class="pill">${none ? "–" : esc(b.score)}</span></div>
      ${none ? "" : `<div class="meter"><div style="width:${Number(b.score) * 10}%"></div></div>`}
      <p>${esc(b.summary)}</p>
      ${b.sources.length ? `<ul>${b.sources.map((s) => `<li><a href="${safeUrl(s.url)}" target="_blank" rel="noreferrer">${icon("external", 13)}<span>${esc(s.title)} ${s.reliability === "unknown" ? '<span class="unv">· unverified</span>' : ""}</span></a></li>`).join("")}</ul>` : ""}
      <div class="card-foot"><div class="foot-l">${evBadge(b)}
        <span class="researched">${b.evaluatedAt ? `Researched ${fmtDate(b.evaluatedAt)}` : ""}</span></div>
        <button class="flag-btn" type="button" data-act="report-card" data-id="${esc(b.categoryId)}">${icon("flag", 13)}Report a problem</button></div>
    </article>`;
  }).join("");
  // Header facts about freshness.
  const dates = job.breakdown.map((b) => b.evaluatedAt).filter(Boolean).sort();
  const lastResearched = dates.length ? fmtDate(dates[0]) : null; // oldest card = how stale the page could be
  const canRefresh = done && !opts.shared && job.breakdown.some((b) => b.evaluatedAt && Date.now() - new Date(b.evaluatedAt) > DAY);
  const fameNote = job.fame && FAME_NOTE[job.fame.tier]?.(job.fame.ttlDays);
  $("#report").innerHTML = `
    <div class="person-card">
      ${p?.photo ? `<img class="photo" src="${safeUrl(p.photo)}" alt="${esc(name)}">` : `<div class="photo">${icon("user", 48)}</div>`}
      <div class="pc-main">
        <div class="name-row"><h1>${esc(name)}</h1>${scoreBox}</div>
        ${p?.description ? `<p class="desc">${esc(p.description)}</p>` : ""}
        <div class="facts">${factChips(p)}</div>
        ${done ? `<div class="meta-line">
          ${lastResearched ? `<span>${icon("clock", 14)}Last researched ${lastResearched}</span>` : ""}
          ${fameNote ? `<span>${icon("refresh", 14)}${esc(fameNote)}</span>` : ""}</div>
        <div class="pc-actions">
          ${opts.shared ? `<button class="btn primary small" type="button" data-act="mine">${icon("sliders", 14)}Check with my priorities</button>` : ""}
          <button class="btn ghost small" type="button" data-act="share">${icon("share", 14)}Share</button>
          <button class="btn ghost small" type="button" data-act="compare">${icon("compare", 14)}Compare</button>
          ${opts.shared ? "" : `<button class="btn ghost small" type="button" data-act="refresh"${canRefresh ? "" : " disabled"} title="${canRefresh ? "Re-research anything older than a day" : "Everything here was researched in the last 24 hours"}">${icon("refresh", 14)}Refresh</button>`}
          <button class="btn ghost small" type="button" data-act="report">${icon("flag", 14)}Report a problem</button></div>` : ""}
      </div>
    </div>
    ${status}
    <div class="cards">${cards}</div>
    <p class="fine-print">Scores are built from public reporting and linked sources. It's a vibe check with receipts, not a court verdict.${opts.fromHistory ? " Showing your saved result." : ""}${opts.shared ? " Shared result." : ""}</p>`;
  show("report");
}

// Report actions (share / refresh / compare / report a problem).
$("#report").addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]");
  if (!b || !currentJob) return;
  const job = currentJob, name = job.profile?.name || job.person, act = b.dataset.act;
  if (act === "share") shareLink(job, name);
  else if (act === "refresh") search(name, { refresh: true, categories: job.categories.map(({ categoryId, weight }) => ({ categoryId, weight })) });
  else if (act === "compare") openCompare(name);
  else if (act === "mine") search(name);
  else if (act === "report") openReport({ person: name });
  else if (act === "report-card") {
    const card = job.breakdown.find((x) => x.categoryId === b.dataset.id);
    openReport({ person: name, categoryId: card?.categoryId, card: card?.label, score: card?.score, summary: card?.summary });
  }
});

// ---------- share + shared pages ----------
function shareLink(job, name) {
  const url = `${location.origin}${location.pathname}#/p/${slugify(name)}/${job.categories.map((c) => c.categoryId).join(",")}`;
  const done = () => toast("Link copied. Anyone can open it.");
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(url).then(done).catch(() => legacyCopy(url, done));
  else legacyCopy(url, done);
}
function legacyCopy(text, done) {
  const t = document.createElement("textarea"); t.value = text; document.body.append(t); t.select();
  try { document.execCommand("copy"); done(); } catch { toast(text); }
  t.remove();
}
// A shared link carries the person and the attribute ids (in the sharer's priority order).
// It shows the cached research only; opening one never starts new (paid) research.
async function openShared(slug, ids) {
  currentName = null; renderHistory();
  $("#report").innerHTML = `<div class="status-line"><div class="spinner" style="width:16px;height:16px;border-width:2px"></div>Loading shared result…</div>`;
  show("report");
  let rec;
  try {
    const r = await fetch(`${API_URL}/people/${encodeURIComponent(slug)}`);
    if (!r.ok) throw new Error(String(r.status));
    rec = await r.json();
  } catch {
    $("#welcome").innerHTML = `<div class="hero"><h1>We couldn't find that result</h1><p class="muted">It may not have been researched yet. Search for them above.</p></div>`;
    show("welcome"); return;
  }
  const want = ids.filter((id) => CAT[id]);
  const order = want.length ? want : Object.keys(rec.categories).filter((id) => CAT[id]).slice(0, MAX_PICKS);
  const cats = order.map((categoryId, i) => ({ categoryId, weight: weightFor(i, order.length) }));
  const have = cats.filter((c) => rec.categories[c.categoryId]);
  const breakdown = have.map((c) => ({ ...rec.categories[c.categoryId], weight: c.weight, cached: true }));
  const scored = breakdown.filter((b) => b.score != null), tw = scored.reduce((x, b) => x + b.weight, 0);
  const overall = tw ? Math.round((scored.reduce((x, b) => x + b.score * b.weight, 0) / tw) * 10) / 10 : null;
  renderReport({ person: rec.person, status: "done", profile: rec.profile, fame: rec.fame, categories: have, breakdown, overall },
    rec.person, { shared: true, missing: cats.length - have.length });
}
function route() {
  const m = location.hash.match(/^#\/p\/([a-z0-9-]+)(?:\/([\w,-]*))?/);
  if (m) { openShared(m[1], (m[2] || "").split(",").filter(Boolean)); return true; }
  return false;
}
window.addEventListener("hashchange", () => { if (!busy && CATEGORIES.length) route(); });

// ---------- report a problem ----------
let reportCtx = null;
function openReport(ctx) {
  reportCtx = ctx;
  $("#report-context").textContent = ctx.card ? `${ctx.person} · ${ctx.card}` : `${ctx.person} · general`;
  $("#report-text").value = "";
  $("#report-dialog").showModal();
  $("#report-text").focus();
}
$("#report-cancel").addEventListener("click", () => $("#report-dialog").close());
$("#report-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = $("#report-text").value.trim();
  if (!text) { $("#report-text").focus(); return; }
  const send = $("#report-send"); send.disabled = true;
  try {
    const r = await fetch(`${API_URL}/reports`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...reportCtx, text }) });
    if (!r.ok) throw new Error(String(r.status));
    $("#report-dialog").close(); toast("Thanks, your report was sent.");
  } catch { toast("Couldn't send that. Please try again."); }
  finally { send.disabled = false; }
});

// ---------- compare two people ----------
let cmpToken = 0;
function openCompare(a) {
  $("#cmp-a").value = a || ""; $("#cmp-b").value = ""; $("#compare-result").innerHTML = "";
  show("compare"); ($("#cmp-b").value === "" && a ? $("#cmp-b") : $("#cmp-a")).focus();
}
$("#open-compare").addEventListener("click", () => openCompare($("#report").hidden ? "" : (currentJob?.profile?.name || "")));
$("#compare-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const a = $("#cmp-a").value.trim(), b = $("#cmp-b").value.trim();
  const empty = [$("#cmp-a"), $("#cmp-b")].find((i) => !i.value.trim());
  if (empty) { empty.classList.remove("shake"); void empty.offsetWidth; empty.classList.add("shake"); empty.focus(); return; }
  runCompare(a, b);
});
async function runCompare(a, b) {
  if (busy) return;
  if (!prefs.length) { openPick("Before comparing, choose what matters to you."); return; }
  setBusy(true);
  const token = ++cmpToken;
  $("#compare-result").innerHTML = `<div class="status-line"><div class="spinner" style="width:16px;height:16px;border-width:2px"></div>Researching ${esc(a)} and ${esc(b)}…</div>`;
  try {
    const cats = prefCategories();
    const [ja, jb] = await Promise.all([a, b].map((n) => fetchJob(n, cats, { alive: () => token === cmpToken })));
    if (token === cmpToken) renderCompare(ja, jb);
  } catch { $("#compare-result").innerHTML = `<div class="banner">Research hit a snag. Try again.</div>`; }
  finally { setBusy(false); }
}
function cmpScore(j) {
  if (j.overall == null) return `<div class="score wait"><div><b>–</b></div></div>`;
  return `<div class="score" style="--sc:${scoreColor(j.overall)};--glow:${scoreColor(j.overall).replace("hsl", "hsla").replace(")", " / .4)")}"><div><b>${esc(j.overall)}</b></div></div>`;
}
function renderCompare(ja, jb) {
  const bad = [ja, jb].find((j) => j.status === "failed");
  if (bad) { $("#compare-result").innerHTML = `<div class="banner">Couldn't research ${esc(bad.person)}. Try again.</div>`; return; }
  const na = ja.profile?.name || ja.person, nb = jb.profile?.name || jb.person;
  let verdict = "";
  if (ja.overall != null && jb.overall != null) {
    const d = Math.round((ja.overall - jb.overall) * 10) / 10;
    verdict = Math.abs(d) < 0.3 ? "It's basically a tie." : `${esc(d > 0 ? na : nb)} comes out ahead by ${Math.abs(d).toFixed(1)}.`;
  }
  const head = (j, n) => `<div class="cmp-head">${j.profile?.photo ? `<img src="${safeUrl(j.profile.photo)}" alt="">` : `<div class="ph">${icon("user", 28)}</div>`}
    <div><h2>${esc(n)}</h2><small class="muted">${esc(j.profile?.description || "")}</small></div>${cmpScore(j)}</div>`;
  const cell = (b, other) => {
    if (!b || b.score == null) return `<div class="cmp-cell none">Not enough evidence.</div>`;
    const win = other?.score != null && b.score - other.score >= 0.5;
    return `<div class="cmp-cell${win ? " win" : ""}" style="--sc:${scoreColor(b.score)}">
      <div class="top"><span class="pill">${esc(b.score)}</span>${win ? '<span class="win-tag">Ahead</span>' : ""}</div>
      <div class="meter"><div style="width:${Number(b.score) * 10}%"></div></div>
      <p>${esc(b.summary)}</p><div class="card-foot">${evBadge(b)}</div></div>`;
  };
  const rows = prefs.map((id) => {
    const x = ja.breakdown.find((b) => b.categoryId === id), y = jb.breakdown.find((b) => b.categoryId === id);
    if (!x && !y) return "";
    const c = CAT[id];
    return `<div class="cmp-label"><span class="ico">${icon(c.icon, 18)}</span>${esc(c.label)}</div>${cell(x, y)}${cell(y, x)}`;
  }).join("");
  $("#compare-result").innerHTML = `${verdict ? `<p class="verdict">${verdict}</p>` : ""}
    ${ja.status === "budget_exceeded" || jb.status === "budget_exceeded" ? `<div class="banner" style="margin-bottom:14px">Daily research budget reached, so only cached results are shown.</div>` : ""}
    <div class="cmp-grid"><div class="corner"></div>${head(ja, na)}${head(jb, nb)}${rows}</div>
    <p class="fine-print">Scores are built from public reporting and linked sources. It's a vibe check with receipts, not a court verdict.</p>`;
}

$(".logo").addEventListener("click", (e) => { e.preventDefault(); if (busy) return; window.history.replaceState(null, "", location.pathname + location.search); showHome(); });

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
  if (!route()) showHome();
}
init();
