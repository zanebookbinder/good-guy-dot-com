// The category catalog. The frontend keeps its own copy of id/label/blurb
// (frontend/src/app.js); keep the ids in sync.
export const CATEGORIES = [
  { id: "fans", label: "Kindness to fans", blurb: "How they treat the people who made them famous",
    queries: ["{name} fan interaction kind", "{name} meets fans story", "{name} rude to fans"] },
  { id: "staff", label: "Treatment of staff", blurb: "Crew, assistants, service workers — people who can't fight back",
    queries: ["{name} staff treatment crew", "{name} assistant former employee", "{name} waiter tip story"] },
  { id: "charity", label: "Giving back", blurb: "Charity, volunteering, putting money where their mouth is",
    queries: ["{name} charity donation", "{name} foundation philanthropy", "{name} volunteering"] },
  { id: "honesty", label: "Honesty", blurb: "Owning mistakes vs. lying, cheating, and cover-ups",
    queries: ["{name} apology admits mistake", "{name} lied scandal", "{name} cheating controversy"] },
  { id: "humility", label: "Humility", blurb: "Ego check: gracious winner, or main-character syndrome?",
    queries: ["{name} humble gracious interview", "{name} arrogant ego", "{name} credits collaborators"] },
  { id: "humor", label: "Sense of humor", blurb: "Can they take a joke? Are they actually funny?",
    queries: ["{name} funny interview moments", "{name} self deprecating humor", "{name} can't take a joke"] },
  { id: "family", label: "Family & friends", blurb: "How the people closest to them talk about them",
    queries: ["{name} family close friends", "{name} ex partner speaks out", "{name} loyal friend"] },
  { id: "work-ethic", label: "Work ethic", blurb: "Shows up prepared, or phones it in?",
    queries: ["{name} work ethic preparation", "{name} lazy unprofessional set", "{name} dedicated craft"] },
  { id: "environment", label: "Environment", blurb: "Private jets vs. actually walking the walk",
    queries: ["{name} climate environment activism", "{name} private jet emissions", "{name} sustainability"] },
  { id: "politics", label: "Politics", blurb: "What they stand for, who they endorse, who they donate to",
    queries: ["{name} political views endorses", "{name} political donations candidate", "{name} speaks out politics"] },
  { id: "legal-trouble", label: "Legal trouble", blurb: "Arrests, lawsuits, settlements, allegations",
    queries: ["{name} arrested charged lawsuit", "{name} sued settlement court", "{name} allegations investigation"] },
  { id: "scandals", label: "Scandals", blurb: "The controversies that follow them around",
    queries: ["{name} scandal controversy backlash", "{name} cancelled criticism", "{name} offensive remarks apology"] },
];
export const categoryById = (id) => CATEGORIES.find((c) => c.id === id);
