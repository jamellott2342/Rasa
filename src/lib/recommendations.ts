import { prisma } from "@/lib/prisma";
import { Category } from "@/generated/prisma/client";
import { scoreManyByTags } from "@/lib/taste";
import { isTmdbConfigured, getDiscoverMovieCandidates } from "@/lib/integrations/tmdb";
import { isSpotifyConfigured, getNewReleaseCandidates } from "@/lib/integrations/spotify";

type Candidate = {
  /** Identifies this specific release, used for the ContentItem dedupe key. */
  externalId: string;
  title: string;
  url: string;
  imageUrl?: string;
  publishedAt: Date;
  tags: string[];
  /** Identifies the followable Source (a title for MOVIE_TV, an artist for MUSIC) —
   * distinct from `externalId` above, which identifies one release, not the source. */
  sourceExternalId: string;
  sourceName: string;
};

// Podcasts have no good discovery data source yet (no restriction-free "similar
// shows" API), so the algorithmic layer only covers Movies/TV and Music for now.
async function getCandidates(category: Category): Promise<Candidate[]> {
  if (category === "MOVIE_TV") {
    if (!isTmdbConfigured()) return [];
    const movies = await getDiscoverMovieCandidates();
    return movies.map((m) => ({
      ...m,
      sourceExternalId: `title:${m.externalId.replace(/^movie-/, "")}`,
      sourceName: m.title,
    }));
  }
  if (category === "MUSIC") {
    if (!isSpotifyConfigured()) return [];
    const releases = await getNewReleaseCandidates();
    return releases.map((r) => ({
      externalId: r.albumId,
      title: `${r.artistName} — ${r.title}`,
      url: r.url,
      imageUrl: r.imageUrl,
      publishedAt: r.publishedAt,
      tags: r.tags,
      sourceExternalId: r.artistId,
      sourceName: r.artistName,
    }));
  }
  return [];
}

async function getAlgorithmicSource(category: Category) {
  return prisma.source.upsert({
    where: { category_externalId: { category, externalId: "algorithmic" } },
    create: { category, externalId: "algorithmic", name: "Rasa Suggested" },
    update: {},
  });
}

/**
 * Picks the single best-scoring algorithmic candidate for a user's module, or null
 * if nothing scores positively — a brand-new user with no taste signals yet gets no
 * algorithmic pick rather than an arbitrary "popular" one dressed up as personalized.
 */
export async function getAlgorithmicPick(
  userId: string,
  category: Category,
  excludeContentItemIds: Set<string>,
) {
  const candidates = await getCandidates(category);
  if (candidates.length === 0) return null;

  const scored = await scoreManyByTags(userId, category, candidates);
  scored.sort((a, b) => b.score - a.score);

  const source = await getAlgorithmicSource(category);

  for (const candidate of scored) {
    if (candidate.score <= 0) break; // sorted desc — nothing further will score higher

    const dedupeKey = `${category}:algo:${candidate.externalId}`;
    const item = await prisma.contentItem.upsert({
      where: { dedupeKey },
      create: {
        sourceId: source.id,
        category,
        title: candidate.title,
        url: candidate.url,
        imageUrl: candidate.imageUrl,
        publishedAt: candidate.publishedAt,
        dedupeKey,
        metadata: candidate.tags.length ? { tags: candidate.tags } : undefined,
      },
      update: {
        title: candidate.title,
        url: candidate.url,
        imageUrl: candidate.imageUrl,
        publishedAt: candidate.publishedAt,
      },
    });

    if (excludeContentItemIds.has(item.id)) continue;
    return item;
  }

  return null;
}

/** "Suggested for you" surface: new people/artists to follow, scored the same way. */
export async function getSuggestedSources(userId: string, category: Category, limit = 5) {
  if (category === "PODCAST") return [];

  const candidates = await getCandidates(category);
  if (candidates.length === 0) return [];

  const scored = await scoreManyByTags(userId, category, candidates);
  const positive = scored.filter((c) => c.score > 0).sort((a, b) => b.score - a.score);

  const alreadyFollowed = new Set(
    (
      await prisma.follow.findMany({
        where: { userId, source: { category } },
        select: { source: { select: { externalId: true } } },
      })
    ).map((f) => f.source.externalId),
  );

  const seen = new Set<string>();
  const suggestions: { externalId: string; name: string; imageUrl?: string; score: number }[] = [];
  for (const candidate of positive) {
    if (suggestions.length >= limit) break;
    if (alreadyFollowed.has(candidate.sourceExternalId)) continue;
    if (seen.has(candidate.sourceExternalId)) continue; // e.g. two releases from the same artist
    seen.add(candidate.sourceExternalId);
    suggestions.push({
      externalId: candidate.sourceExternalId,
      name: candidate.sourceName,
      imageUrl: candidate.imageUrl,
      score: candidate.score,
    });
  }
  return suggestions;
}
