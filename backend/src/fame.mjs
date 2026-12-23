// How long a person's research stays fresh depends on how much they're in the news.
//   hot    (in the media right now, e.g. Trump, Taylor Swift): 14 days
//   normal (everyone else):                                      90 days
//   quiet  (not active, or deceased):                            365 days
// "In the news" = average daily English Wikipedia pageviews over the last 30 days.
const UA = { "user-agent": "good-guy-dot-com/0.1 (https://github.com/zanebookbinder/good-guy-dot-com)" };
export const HOT_VIEWS = Number(process.env.HOT_VIEWS || 13000);
export const QUIET_VIEWS = Number(process.env.QUIET_VIEWS || 700);
export const TTL_DAYS = { hot: 14, normal: 90, quiet: 365 };
export const FAME_REFRESH_MS = 14 * 24 * 3600 * 1000; // re-check fame every two weeks

const ymd = (d) => d.toISOString().slice(0, 10).replaceAll("-", "") + "00";

export function tierFor({ deceased, avgDailyViews }) {
  if (deceased) return "quiet";
  if (avgDailyViews == null) return "normal"; // couldn't measure: be conservative
  if (avgDailyViews >= HOT_VIEWS) return "hot";
  if (avgDailyViews < QUIET_VIEWS) return "quiet";
  return "normal";
}

export async function getFame(profile) {
  const deceased = Boolean(profile?.deathDate);
  let avgDailyViews = null;
  const title = profile?.wikipediaUrl?.split("/wiki/")[1];
  if (title && !deceased) {
    try {
      const end = new Date(), start = new Date(Date.now() - 30 * 24 * 3600 * 1000);
      const r = await fetch("https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/" +
        `${title}/daily/${ymd(start)}/${ymd(end)}`, { headers: UA });
      if (r.ok) {
        const items = (await r.json()).items || [];
        if (items.length) avgDailyViews = Math.round(items.reduce((s, i) => s + i.views, 0) / items.length);
      }
    } catch { /* leave null */ }
  }
  const tier = tierFor({ deceased, avgDailyViews });
  return { tier, ttlDays: TTL_DAYS[tier], avgDailyViews, deceased, checkedAt: new Date().toISOString() };
}
