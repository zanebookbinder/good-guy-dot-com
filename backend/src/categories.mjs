// The category catalog. The frontend keeps its own copy of id/label/blurb/group
// (frontend/src/app.js); keep the ids in sync.
// Every category is scored 0-10. kind "alignment" (politics) means "how closely their
// public stance matches this position"; `opposite` is the conflicting option (can't pick both).
// `icon` names a frontend icon; `compact` renders smaller in the picker.
export const MAX_CATEGORIES = 8;
export const CATEGORIES = [
  { id: "fans", group: "Treatment of others", label: "Kindness to fans", blurb: "How they treat the people who made them famous",
    queries: ["{name} fan interaction kind", "{name} meets fans story", "{name} rude to fans"] },
  { id: "staff", group: "Treatment of others", label: "Treatment of staff", blurb: "Crew, assistants, service workers — people who can't fight back",
    queries: ["{name} staff treatment crew", "{name} assistant former employee", "{name} waiter tip story"] },
  { id: "charity", group: "Kindness", label: "Giving back", blurb: "Charity, volunteering, putting money where their mouth is",
    queries: ["{name} charity donation", "{name} foundation philanthropy", "{name} volunteering"] },
  { id: "honesty", group: "Personal", label: "Honesty", blurb: "Owning mistakes vs. lying, cheating, and cover-ups",
    queries: ["{name} apology admits mistake", "{name} lied scandal", "{name} cheating controversy"] },
  { id: "humility", group: "Personal", label: "Humility", blurb: "Ego check: gracious winner, or main-character syndrome?",
    queries: ["{name} humble gracious interview", "{name} arrogant ego", "{name} credits collaborators"] },
  { id: "humor", group: "Personal", label: "Sense of humor", blurb: "Can they take a joke? Are they actually funny?",
    queries: ["{name} funny interview moments", "{name} self deprecating humor", "{name} can't take a joke"] },
  { id: "family", group: "Personal", label: "Family & friends", blurb: "How the people closest to them talk about them",
    queries: ["{name} family close friends", "{name} ex partner speaks out", "{name} loyal friend"] },
  { id: "work-ethic", group: "Career", label: "Work ethic", blurb: "Shows up prepared, or phones it in?",
    queries: ["{name} work ethic preparation", "{name} lazy unprofessional set", "{name} dedicated craft"] },
  { id: "environment", group: "Kindness", label: "Environment", blurb: "Private jets vs. actually walking the walk",
    queries: ["{name} climate environment activism", "{name} private jet emissions", "{name} sustainability"] },
  { id: "legal-trouble", group: "Career", label: "Legal trouble", blurb: "Arrests, lawsuits, settlements, allegations",
    queries: ["{name} arrested charged lawsuit", "{name} sued settlement court", "{name} allegations investigation"] },
  { id: "scandals", group: "Career", label: "Scandals", blurb: "The controversies that follow them around",
    queries: ["{name} scandal controversy backlash", "{name} cancelled criticism", "{name} offensive remarks apology"] },
];
// icons for the non-political categories
const ICONS = { fans: "heart", staff: "users", charity: "gift", honesty: "shield", humility: "sprout", humor: "smile",
  family: "home", "work-ethic": "briefcase", environment: "leaf", "legal-trouble": "scale", scandals: "alert" };
for (const c of CATEGORIES) c.icon = ICONS[c.id];
// Words that make a Wikipedia paragraph relevant to a category.
const KEYWORDS = {
  fans: ["fan", "autograph", "supporters", "admirers"],
  staff: ["crew", "assistant", "employee", "staff", "workers", "colleague", "co-star", "coworker", "harass", "abuse"],
  charity: ["charity", "charitable", "philanthrop", "donat", "foundation", "volunteer", "fundrais", "humanitarian", "nonprofit"],
  honesty: ["lied", "lie ", "false", "apolog", "fraud", "perjur", "misleading", "deceiv", "plagiar", "admitted", "cheat"],
  humility: ["humble", "modest", "arrogan", "ego", "credited", "gracious", "criticized for"],
  humor: ["comed", "humor", "humour", "joke", "parody", "satire", "funny", "sketch"],
  family: ["married", "wife", "husband", "divorce", "children", "daughter", "son ", "family", "parents", "brother", "sister", "relationship"],
  "work-ethic": ["work ethic", "training", "preparation", "dedicat", "discipline", "career", "workout", "perfectionist"],
  environment: ["climate", "environment", "emission", "renewable", "conservation", "private jet", "sustainab", "fossil", "carbon"],
  "legal-trouble": ["lawsuit", "sued", "convict", "indict", "arrest", "charged", "trial", "settle", "court", "investigat", "plea", "sentence", "allegation", "prosecut", "judge"],
  scandals: ["controvers", "scandal", "allegation", "accus", "backlash", "criticis", "criticiz", "apolog", "cancel", "misconduct", "outrage", "boycott"],
};
for (const c of CATEGORIES) c.keywords = KEYWORDS[c.id];

CATEGORIES.splice(CATEGORIES.findIndex((c) => c.id === "legal-trouble"), 0, {
  id: "career-impact", group: "Career", icon: "globe", label: "Positive career impact",
  blurb: "Does their work help the world? Philanthropist good, oil baron bad, athlete or actor neutral",
  keywords: ["career", "company", "business", "industry", "founded", "ceo", "philanthrop", "foundation", "charity", "pollut", "oil", "fossil", "tobacco", "workers", "controvers", "lawsuit"],
  rubric: "Score the net impact on society of their career, industry and business conduct. Work that clearly harms people or the planet " +
    "(e.g. fossil fuels, predatory lending, tobacco, arms dealing) scores low; ordinary neutral work (most athletes, actors, executives) scores around 5; " +
    "work that clearly helps others (e.g. philanthropy, medicine, public service, humanitarian work) scores high.",
  queries: ["{name} career business industry impact", "{name} company criticism harm environment workers", "{name} philanthropy social impact"],
});

// Politics: broad party-values options first, then specific issue positions as opposing pairs.
// Score = how closely their public stance matches the option (10 = clearly holds it, 0 = clearly the opposite).
// side: which column the picker shows it in (left = Democratic-leaning, right = Republican-leaning).
const align = (id, label, blurb, topic, opposite, extra = {}) => ({
  id, group: "Politics", kind: "alignment", recent: true, label, blurb, opposite, ...extra,
  rubric: `Rate 0-10 how closely ${"{name}"}'s publicly known stance matches this position: "${label}" (${blurb}). ` +
    `10 = clearly holds this position, 5 = mixed or moderate, 0 = clearly holds the opposite position. ` +
    `Judge where they stand NOW. A position they held long ago and have since abandoned counts as evidence against, not for.`,
  keywords: [...topic.split(" "), "politic", "party", "campaign", "endorse", "election", "donat"].filter((w) => w.length > 3),
  queries: [`{name} ${topic} views`, `{name} said ${topic}`, `{name} supports opposes ${topic}`],
});
CATEGORIES.push(
  align("pol-dem", "Supports Democratic values", "Aligned with the Democratic Party: endorsements, donations, public positions",
    "Democratic Party endorses donates", "pol-rep", { icon: "landmark", side: "left" }),
  align("pol-rep", "Supports Republican values", "Aligned with the Republican Party: endorsements, donations, public positions",
    "Republican Party endorses donates", "pol-dem", { icon: "landmark", side: "right" }),
);
CATEGORIES.push(
  align("pol-trump-for", "Supports Donald Trump", "Backs Trump: his candidacy, policies or movement", "Donald Trump", "pol-trump-against", { icon: "star", side: "right" }),
  align("pol-trump-against", "Opposes Donald Trump", "Publicly critical of Trump, his candidacy or policies", "Donald Trump", "pol-trump-for", { icon: "star", side: "left" }),
);
const ISSUES = [ // [key, icon, topic, left label, left blurb, right label, right blurb]
  ["abortion", "heart", "abortion reproductive rights", "Supports abortion rights", "Pro-choice: access to abortion and contraception", "Anti-abortion", "Pro-life: restrict or ban abortion"],
  ["guns", "alert", "gun control gun rights", "Supports stricter gun laws", "Background checks, bans, licensing", "Supports gun rights", "Opposes new gun restrictions"],
  ["immigration", "globe", "immigration border", "Supports open immigration", "Pathways to citizenship, refugee protection", "Supports strict immigration", "Border enforcement, fewer entries, deportation"],
  ["lgbtq", "heart", "LGBTQ transgender gay marriage", "Supports LGBTQ+ rights", "Marriage equality, trans rights, nondiscrimination", "Opposes LGBTQ+ rights expansion", "Traditional marriage, limits on trans policies"],
  ["race", "users", "racial justice DEI affirmative action", "Supports racial justice & DEI", "Policing reform, diversity programs, affirmative action", "Opposes DEI & race-based policy", "Colorblind policy, against DEI programs"],
  ["healthcare", "shield", "healthcare insurance policy", "Supports universal healthcare", "Government-guaranteed coverage", "Supports market-based healthcare", "Private insurance and competition"],
  ["economy", "briefcase", "taxes wealth inequality regulation", "Supports taxing the wealthy", "Higher taxes on high earners, stronger safety net", "Supports lower taxes", "Lower taxes, less regulation, free markets"],
  ["speech", "smile", "free speech hate speech censorship", "Supports limits on hate speech", "Moderation and protecting groups from harassment", "Supports free speech absolutism", "Against censorship and speech codes"],
  ["religion", "landmark", "religion in public life secularism", "Supports secular government", "Strict church-state separation", "Supports religion in public life", "Faith-informed policy and public religious expression"],
  ["foreign", "globe", "war military foreign policy", "Supports military restraint", "Diplomacy first, fewer interventions, lower defense spending", "Supports strong military", "Higher defense spending, assertive foreign policy"],
  ["democracy", "check", "voting rights election integrity", "Supports expanded voting access", "Mail voting, early voting, fewer ID barriers", "Supports stricter election security", "Voter ID, tighter registration rules"],
];
for (const [key, icon, topic, l, lb, r, rb] of ISSUES) {
  CATEGORIES.push(
    align(`pol-${key}-l`, l, lb, topic, `pol-${key}-r`, { icon, compact: true, side: "left" }),
    align(`pol-${key}-r`, r, rb, topic, `pol-${key}-l`, { icon, compact: true, side: "right" }),
  );
}

export const categoryById = (id) => CATEGORIES.find((c) => c.id === id);
