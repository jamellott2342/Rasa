import { getFreshnessRange } from "@/lib/freshness";
import { CategoryIntegration, SourceResult, ContentItemResult } from "./types";

const ACCOUNTS_BASE = "https://accounts.spotify.com";
const API_BASE = "https://api.spotify.com/v1";

type SpotifyImage = { url: string };

type SpotifyArtist = { id: string; name: string; images?: SpotifyImage[]; genres?: string[] };
type SpotifyArtistSearchResponse = { artists?: { items: SpotifyArtist[] } };

type SpotifyAlbum = {
  id: string;
  name: string;
  images?: SpotifyImage[];
  release_date: string;
  release_date_precision: string;
  external_urls?: { spotify?: string };
  artists?: { id: string; name: string }[];
};
type SpotifyAlbumsResponse = { items?: SpotifyAlbum[] };
type SpotifyNewReleasesResponse = { albums?: { items?: SpotifyAlbum[] } };

type SpotifyShow = { id: string; name: string; images?: SpotifyImage[] };
type SpotifyShowSearchResponse = { shows?: { items: SpotifyShow[] } };

type SpotifyEpisode = {
  id: string;
  name: string;
  images?: SpotifyImage[];
  release_date: string;
  release_date_precision: string;
  external_urls?: { spotify?: string };
};
type SpotifyEpisodesResponse = { items?: SpotifyEpisode[] };

let cachedToken: { value: string; expiresAt: number } | null = null;

export function isSpotifyConfigured() {
  return Boolean(process.env.SPOTIFY_CLIENT_ID && process.env.SPOTIFY_CLIENT_SECRET);
}

async function getAccessToken(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now()) {
    return cachedToken.value;
  }

  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error("SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET not configured");
  }

  // Client Credentials flow: enough for public catalog reads (search, artists,
  // albums, shows, episodes, new-releases). This is separate from the per-user
  // OAuth flow in src/lib/integrations/spotify-oauth.ts used for "Connect Spotify".
  const res = await fetch(`${ACCOUNTS_BASE}/api/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
    },
    body: "grant_type=client_credentials",
  });
  if (!res.ok) {
    throw new Error(`Spotify token request failed: ${res.status} ${await res.text()}`);
  }
  const data: { access_token: string; expires_in: number } = await res.json();
  cachedToken = {
    value: data.access_token,
    expiresAt: Date.now() + (data.expires_in - 60) * 1000,
  };
  return cachedToken.value;
}

async function spotifyFetch<T>(path: string): Promise<T> {
  const token = await getAccessToken();
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error(`Spotify request failed: ${res.status} ${await res.text()}`);
  }
  return res.json();
}

function parseReleaseDate(date: string, precision: string): Date {
  // Spotify release_date can be a bare year ("2024") or year-month ("2024-05")
  // depending on release_date_precision.
  if (precision === "year") return new Date(`${date}-01-01`);
  if (precision === "month") return new Date(`${date}-01`);
  return new Date(date);
}

const artistGenreCache = new Map<string, string[]>();

/** Spotify's `related-artists`/`recommendations` endpoints were restricted for new
 * apps in late 2024 — an artist's own `genres` field is still public and is what
 * we use for taste-signal tagging and genre-based discovery instead. Exported for
 * reuse by spotify-sync.ts when importing a user's real followed artists. */
export async function getArtistGenres(artistId: string): Promise<string[]> {
  const cached = artistGenreCache.get(artistId);
  if (cached) return cached;

  const artist = await spotifyFetch<SpotifyArtist>(`/artists/${artistId}`);
  const genres = artist.genres ?? [];
  artistGenreCache.set(artistId, genres);
  return genres;
}

export const spotifyArtistIntegration: CategoryIntegration = {
  async search(query): Promise<SourceResult[]> {
    const data = await spotifyFetch<SpotifyArtistSearchResponse>(
      `/search?type=artist&limit=10&q=${encodeURIComponent(query)}`,
    );
    return (data.artists?.items ?? []).map((a) => ({
      externalId: a.id,
      name: a.name,
      imageUrl: a.images?.[a.images.length - 1]?.url,
    }));
  },

  async fetchNewContent(sourceExternalId): Promise<ContentItemResult[]> {
    const [data, genres] = await Promise.all([
      spotifyFetch<SpotifyAlbumsResponse>(
        `/artists/${sourceExternalId}/albums?include_groups=album,single&limit=10&market=US`,
      ),
      getArtistGenres(sourceExternalId),
    ]);
    const { from, to } = getFreshnessRange("MUSIC");
    const tags = genres.map((g) => `genre:${g}`);

    return (data.items ?? [])
      .map((album) => ({
        externalId: album.id,
        title: album.name,
        url: album.external_urls?.spotify ?? `https://open.spotify.com/album/${album.id}`,
        imageUrl: album.images?.[0]?.url,
        publishedAt: parseReleaseDate(album.release_date, album.release_date_precision),
        tags,
      }))
      .filter((item) => item.publishedAt >= from && item.publishedAt <= to);
  },
};

export const spotifyShowIntegration: CategoryIntegration = {
  async search(query): Promise<SourceResult[]> {
    const data = await spotifyFetch<SpotifyShowSearchResponse>(
      `/search?type=show&limit=10&market=US&q=${encodeURIComponent(query)}`,
    );
    return (data.shows?.items ?? []).map((s) => ({
      externalId: s.id,
      name: s.name,
      imageUrl: s.images?.[0]?.url,
    }));
  },

  async fetchNewContent(sourceExternalId): Promise<ContentItemResult[]> {
    const data = await spotifyFetch<SpotifyEpisodesResponse>(
      `/shows/${sourceExternalId}/episodes?limit=10&market=US`,
    );
    const { from, to } = getFreshnessRange("PODCAST");

    return (data.items ?? [])
      .map((ep) => ({
        externalId: ep.id,
        title: ep.name,
        url: ep.external_urls?.spotify ?? `https://open.spotify.com/episode/${ep.id}`,
        imageUrl: ep.images?.[0]?.url,
        publishedAt: parseReleaseDate(ep.release_date, ep.release_date_precision),
      }))
      .filter((item) => item.publishedAt >= from && item.publishedAt <= to);
  },
};

export type SpotifyNewRelease = {
  albumId: string;
  title: string;
  url: string;
  imageUrl?: string;
  publishedAt: Date;
  artistId: string;
  artistName: string;
  tags: string[];
};

/** Used by the algorithmic recommendation layer to find new releases outside the
 * user's follow list, scored against their taste signals by genre. */
export async function getNewReleaseCandidates(limit = 50): Promise<SpotifyNewRelease[]> {
  const data = await spotifyFetch<SpotifyNewReleasesResponse>(
    `/browse/new-releases?country=US&limit=${limit}`,
  );
  const { from, to } = getFreshnessRange("MUSIC");
  const albums = (data.albums?.items ?? []).filter((album) => {
    const publishedAt = parseReleaseDate(album.release_date, album.release_date_precision);
    return publishedAt >= from && publishedAt <= to;
  });

  const results: SpotifyNewRelease[] = [];
  for (const album of albums) {
    const artist = album.artists?.[0];
    if (!artist) continue;
    const genres = await getArtistGenres(artist.id);
    results.push({
      albumId: album.id,
      title: album.name,
      url: album.external_urls?.spotify ?? `https://open.spotify.com/album/${album.id}`,
      imageUrl: album.images?.[0]?.url,
      publishedAt: parseReleaseDate(album.release_date, album.release_date_precision),
      artistId: artist.id,
      artistName: artist.name,
      tags: genres.map((g) => `genre:${g}`),
    });
  }
  return results;
}
