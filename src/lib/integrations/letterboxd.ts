import Parser from "rss-parser";

// Letterboxd has no public login/OAuth API (their member API is invite-only), so
// this integrates via each profile's public RSS feeds instead — no login needed,
// just a username. Diary RSS caps at the 50 most recent entries, which is fine for
// our purposes (recent activity is what matters for freshness + taste signal).

type LetterboxdItem = {
  title?: string;
  link?: string;
  "letterboxd:filmTitle"?: string;
  "letterboxd:filmYear"?: string;
  "letterboxd:memberRating"?: string;
  "letterboxd:watchedDate"?: string;
  "tmdb:movieId"?: string;
};

const parser = new Parser<object, LetterboxdItem>({
  customFields: {
    item: [
      "letterboxd:filmTitle",
      "letterboxd:filmYear",
      "letterboxd:memberRating",
      "letterboxd:watchedDate",
      "tmdb:movieId",
    ],
  },
});

export type LetterboxdEntry = {
  tmdbMovieId: number | null;
  filmTitle: string;
  filmYear: number | null;
  link: string;
  rating: number | null;
  watchedDate: string | null;
};

function toEntry(item: LetterboxdItem): LetterboxdEntry | null {
  const filmTitle = item["letterboxd:filmTitle"] ?? item.title;
  if (!filmTitle || !item.link) return null;

  const yearRaw = item["letterboxd:filmYear"];
  const ratingRaw = item["letterboxd:memberRating"];
  const tmdbIdRaw = item["tmdb:movieId"];

  return {
    tmdbMovieId: tmdbIdRaw ? Number(tmdbIdRaw) : null,
    filmTitle,
    filmYear: yearRaw ? Number(yearRaw) : null,
    link: item.link,
    rating: ratingRaw ? Number(ratingRaw) : null,
    watchedDate: item["letterboxd:watchedDate"] ?? null,
  };
}

async function fetchFeed(url: string): Promise<LetterboxdEntry[]> {
  const feed = await parser.parseURL(url);
  return (feed.items ?? [])
    .map(toEntry)
    .filter((entry): entry is LetterboxdEntry => entry !== null);
}

export async function fetchDiary(username: string): Promise<LetterboxdEntry[]> {
  return fetchFeed(`https://letterboxd.com/${encodeURIComponent(username)}/rss/`);
}

export async function fetchWatchlist(username: string): Promise<LetterboxdEntry[]> {
  return fetchFeed(`https://letterboxd.com/${encodeURIComponent(username)}/watchlist/rss/`);
}

/** Confirms a Letterboxd username exists and has a public/parseable RSS feed. */
export async function validateLetterboxdUsername(username: string): Promise<boolean> {
  try {
    const feed = await parser.parseURL(
      `https://letterboxd.com/${encodeURIComponent(username)}/rss/`,
    );
    return Boolean(feed.items);
  } catch {
    return false;
  }
}
