import { prisma } from "@/lib/prisma";
import { recordTasteSignals } from "@/lib/taste";
import { getArtistGenres } from "@/lib/integrations/spotify";
import { getFollowedArtists, getSavedShows, refreshUserToken } from "@/lib/integrations/spotify-oauth";

async function getValidAccessToken(userId: string): Promise<string | null> {
  const account = await prisma.spotifyAccount.findUnique({ where: { userId } });
  if (!account) return null;

  if (account.expiresAt.getTime() > Date.now() + 60_000) {
    return account.accessToken;
  }

  const refreshed = await refreshUserToken(account.refreshToken);
  await prisma.spotifyAccount.update({
    where: { userId },
    data: {
      accessToken: refreshed.access_token,
      refreshToken: refreshed.refresh_token ?? account.refreshToken,
      expiresAt: new Date(Date.now() + refreshed.expires_in * 1000),
    },
  });
  return refreshed.access_token;
}

async function upsertFollow(userId: string, category: "MUSIC" | "PODCAST", item: { id: string; name: string; images?: { url: string }[] }) {
  const source = await prisma.source.upsert({
    where: { category_externalId: { category, externalId: item.id } },
    create: { category, externalId: item.id, name: item.name, imageUrl: item.images?.[0]?.url },
    update: { name: item.name, imageUrl: item.images?.[0]?.url },
  });
  await prisma.follow.upsert({
    where: { userId_sourceId: { userId, sourceId: source.id } },
    create: { userId, sourceId: source.id },
    update: {},
  });
}

/** Imports the user's real followed artists + saved shows as Rasa Follows, and
 * records genre taste signals for each — replaces manual search-and-follow for
 * anyone who connects their Spotify account. */
export async function syncSpotifyAccount(userId: string) {
  const accessToken = await getValidAccessToken(userId);
  if (!accessToken) return;

  const [artists, shows] = await Promise.all([
    getFollowedArtists(accessToken),
    getSavedShows(accessToken),
  ]);

  for (const artist of artists) {
    await upsertFollow(userId, "MUSIC", artist);
    const genres = await getArtistGenres(artist.id);
    if (genres.length) {
      await recordTasteSignals(userId, "MUSIC", genres.map((g) => `genre:${g}`), 0.75);
    }
  }

  for (const show of shows) {
    await upsertFollow(userId, "PODCAST", show);
  }

  await prisma.spotifyAccount.update({ where: { userId }, data: { lastSyncAt: new Date() } });
}
