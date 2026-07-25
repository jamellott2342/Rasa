import { Category } from "@/generated/prisma/client";

// How far back/ahead each category looks when deciding what's "new today".
// Movies/TV: last 7 days (recently released) through next 7 days (about to premiere) —
// release-date driven, so upcoming items are legitimately in the future.
// Music/Podcasts: last day only, matching the once-daily publish cadence.
const FRESHNESS_WINDOWS: Record<Category, { pastDays: number; futureDays: number }> = {
  MOVIE_TV: { pastDays: 7, futureDays: 7 },
  PODCAST: { pastDays: 1, futureDays: 0 },
  MUSIC: { pastDays: 1, futureDays: 0 },
};

export function getFreshnessRange(category: Category, now = new Date()) {
  const { pastDays, futureDays } = FRESHNESS_WINDOWS[category];
  return {
    from: new Date(now.getTime() - pastDays * 24 * 60 * 60 * 1000),
    to: new Date(now.getTime() + futureDays * 24 * 60 * 60 * 1000),
  };
}
