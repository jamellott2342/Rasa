import { prisma } from "@/lib/prisma";
import { recordTasteSignals } from "@/lib/taste";
import { fetchDiary, fetchWatchlist, LetterboxdEntry } from "@/lib/integrations/letterboxd";
import { isTmdbConfigured, searchTmdbMovieByTitleYear, getTmdbMovieTasteTags } from "@/lib/integrations/tmdb";

async function resolveTmdbId(entry: LetterboxdEntry): Promise<number | null> {
  // Letterboxd's RSS includes the TMDB id directly for most entries; fall back to a
  // title+year search on the rare item that's missing it.
  if (entry.tmdbMovieId) return entry.tmdbMovieId;
  const match = await searchTmdbMovieByTitleYear(entry.filmTitle, entry.filmYear ?? undefined);
  return match?.id ?? null;
}

export async function syncLetterboxdAccount(userId: string) {
  const account = await prisma.letterboxdAccount.findUnique({ where: { userId } });
  if (!account) return;

  if (!isTmdbConfigured()) {
    console.warn("Skipping Letterboxd sync: TMDB_API_KEY not configured (needed to resolve genres/cast)");
    return;
  }

  const [diary, watchlist] = await Promise.all([
    fetchDiary(account.username),
    fetchWatchlist(account.username),
  ]);

  const tagCache = new Map<number, string[]>();
  async function tagsFor(tmdbMovieId: number): Promise<string[]> {
    const cached = tagCache.get(tmdbMovieId);
    if (cached) return cached;
    const tags = await getTmdbMovieTasteTags(tmdbMovieId);
    tagCache.set(tmdbMovieId, tags);
    return tags;
  }

  // Diary: rated entries weight taste signal above/below neutral (3 stars);
  // unrated watched entries get a small flat positive nudge.
  for (const entry of diary) {
    const tmdbMovieId = await resolveTmdbId(entry);
    if (!tmdbMovieId) continue;
    const tags = await tagsFor(tmdbMovieId);
    const delta = entry.rating != null ? entry.rating - 3 : 0.5;
    await recordTasteSignals(userId, "MOVIE_TV", tags, delta);
  }

  // Watchlist: mild positive taste signal, plus follow the specific title so it
  // surfaces in the digest once its release date enters the freshness window.
  for (const entry of watchlist) {
    const tmdbMovieId = await resolveTmdbId(entry);
    if (!tmdbMovieId) continue;

    const tags = await tagsFor(tmdbMovieId);
    await recordTasteSignals(userId, "MOVIE_TV", tags, 0.5);

    const source = await prisma.source.upsert({
      where: { category_externalId: { category: "MOVIE_TV", externalId: `title:${tmdbMovieId}` } },
      create: {
        category: "MOVIE_TV",
        externalId: `title:${tmdbMovieId}`,
        name: entry.filmTitle,
      },
      update: { name: entry.filmTitle },
    });

    await prisma.follow.upsert({
      where: { userId_sourceId: { userId, sourceId: source.id } },
      create: { userId, sourceId: source.id },
      update: {},
    });
  }

  await prisma.letterboxdAccount.update({
    where: { userId },
    data: { lastSyncAt: new Date() },
  });
}
