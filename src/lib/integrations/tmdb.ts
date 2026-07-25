import { getFreshnessRange } from "@/lib/freshness";
import { CategoryIntegration, SourceResult, ContentItemResult } from "./types";

const TMDB_BASE = "https://api.themoviedb.org/3";
const IMG_BASE = "https://image.tmdb.org/t/p/w342";

// Source.externalId convention for MOVIE_TV: "person:<id>" (follow a director/actor,
// surfaces their new credits) or "title:<id>" (follow one specific movie — used for
// Letterboxd watchlist sync, surfaces once its release date enters the freshness window).

type TmdbGenre = { id: number; name: string };
type TmdbPerson = { id: number; name: string; profile_path: string | null };
type TmdbPersonSearchResponse = { results?: TmdbPerson[] };

type TmdbCredit = {
  id: number;
  media_type: "movie" | "tv";
  title?: string;
  name?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path: string | null;
  genre_ids?: number[];
};
type TmdbCombinedCreditsResponse = { cast?: TmdbCredit[]; crew?: TmdbCredit[] };

type TmdbMovieDetails = {
  id: number;
  title: string;
  release_date?: string;
  poster_path: string | null;
  genres?: TmdbGenre[];
};

type TmdbMovieSearchResponse = {
  results?: { id: number; title: string; release_date?: string; poster_path: string | null }[];
};

type TmdbMovieCredits = { crew?: { job: string; name: string }[] };

export function isTmdbConfigured() {
  return Boolean(process.env.TMDB_API_KEY);
}

function apiKey() {
  const key = process.env.TMDB_API_KEY;
  if (!key) throw new Error("TMDB_API_KEY not configured");
  return key;
}

async function tmdbFetch<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const url = new URL(`${TMDB_BASE}${path}`);
  url.searchParams.set("api_key", apiKey());
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new Error(`TMDB request failed: ${res.status} ${await res.text()}`);
  }
  return res.json();
}

let movieGenreCache: Map<number, string> | null = null;
let tvGenreCache: Map<number, string> | null = null;

async function getMovieGenreMap(): Promise<Map<number, string>> {
  if (!movieGenreCache) {
    const data = await tmdbFetch<{ genres: TmdbGenre[] }>("/genre/movie/list");
    movieGenreCache = new Map(data.genres.map((g) => [g.id, g.name]));
  }
  return movieGenreCache;
}

async function getTvGenreMap(): Promise<Map<number, string>> {
  if (!tvGenreCache) {
    const data = await tmdbFetch<{ genres: TmdbGenre[] }>("/genre/tv/list");
    tvGenreCache = new Map(data.genres.map((g) => [g.id, g.name]));
  }
  return tvGenreCache;
}

async function fetchPersonCredits(personId: string): Promise<ContentItemResult[]> {
  const data = await tmdbFetch<TmdbCombinedCreditsResponse>(
    `/person/${personId}/combined_credits`,
  );
  const credits = [...(data.cast ?? []), ...(data.crew ?? [])];
  const { from, to } = getFreshnessRange("MOVIE_TV");
  const [movieGenres, tvGenres] = await Promise.all([getMovieGenreMap(), getTvGenreMap()]);

  const seen = new Set<string>();
  const results: ContentItemResult[] = [];

  for (const credit of credits) {
    const isMovie = credit.media_type === "movie";
    const dateStr = isMovie ? credit.release_date : credit.first_air_date;
    if (!dateStr) continue;

    const publishedAt = new Date(dateStr);
    if (Number.isNaN(publishedAt.getTime())) continue;
    if (publishedAt < from || publishedAt > to) continue;

    const key = `${credit.media_type}-${credit.id}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const title = isMovie ? credit.title : credit.name;
    if (!title) continue;

    const genreMap = isMovie ? movieGenres : tvGenres;
    const tags = (credit.genre_ids ?? [])
      .map((id) => genreMap.get(id))
      .filter((name): name is string => Boolean(name))
      .map((name) => `genre:${name}`);

    results.push({
      externalId: key,
      title,
      url: `https://www.themoviedb.org/${credit.media_type}/${credit.id}`,
      imageUrl: credit.poster_path ? `${IMG_BASE}${credit.poster_path}` : undefined,
      publishedAt,
      tags,
    });
  }

  return results;
}

async function fetchTitleContent(tmdbMovieId: string): Promise<ContentItemResult[]> {
  const { from, to } = getFreshnessRange("MOVIE_TV");
  const data = await tmdbFetch<TmdbMovieDetails>(`/movie/${tmdbMovieId}`);
  if (!data.release_date) return [];

  const publishedAt = new Date(data.release_date);
  if (Number.isNaN(publishedAt.getTime()) || publishedAt < from || publishedAt > to) return [];

  const tags = (data.genres ?? []).map((g) => `genre:${g.name}`);

  return [
    {
      externalId: `movie-${data.id}`,
      title: data.title,
      url: `https://www.themoviedb.org/movie/${data.id}`,
      imageUrl: data.poster_path ? `${IMG_BASE}${data.poster_path}` : undefined,
      publishedAt,
      tags,
    },
  ];
}

export const tmdbIntegration: CategoryIntegration = {
  async search(query): Promise<SourceResult[]> {
    const data = await tmdbFetch<TmdbPersonSearchResponse>("/search/person", { query });
    return (data.results ?? []).slice(0, 10).map((p) => ({
      externalId: `person:${p.id}`,
      name: p.name,
      imageUrl: p.profile_path ? `${IMG_BASE}${p.profile_path}` : undefined,
    }));
  },

  async fetchNewContent(sourceExternalId): Promise<ContentItemResult[]> {
    if (sourceExternalId.startsWith("person:")) {
      return fetchPersonCredits(sourceExternalId.slice("person:".length));
    }
    if (sourceExternalId.startsWith("title:")) {
      return fetchTitleContent(sourceExternalId.slice("title:".length));
    }
    return [];
  },
};

/** Resolves a Letterboxd diary/watchlist entry (title + year) to a TMDB movie. */
export async function searchTmdbMovieByTitleYear(
  title: string,
  year?: number,
): Promise<{ id: number; posterPath: string | null } | null> {
  const params: Record<string, string> = { query: title };
  if (year) params.year = String(year);

  const data = await tmdbFetch<TmdbMovieSearchResponse>("/search/movie", params);
  const first = data.results?.[0];
  return first ? { id: first.id, posterPath: first.poster_path } : null;
}

/** Genre + director tags for a resolved TMDB movie, used to build TasteSignal weights. */
export async function getTmdbMovieTasteTags(movieId: number): Promise<string[]> {
  const [details, credits] = await Promise.all([
    tmdbFetch<TmdbMovieDetails>(`/movie/${movieId}`),
    tmdbFetch<TmdbMovieCredits>(`/movie/${movieId}/credits`),
  ]);

  const genreTags = (details.genres ?? []).map((g) => `genre:${g.name}`);
  const director = credits.crew?.find((c) => c.job === "Director");
  return director ? [...genreTags, `person:${director.name}`] : genreTags;
}

export type TmdbCandidate = {
  externalId: string;
  title: string;
  url: string;
  imageUrl?: string;
  publishedAt: Date;
  tags: string[];
};

/** Discovery pool for the algorithmic recommendation layer: popular movies whose
 * release date falls in the freshness window, tagged by genre for taste scoring. */
export async function getDiscoverMovieCandidates(limit = 20): Promise<TmdbCandidate[]> {
  const { from, to } = getFreshnessRange("MOVIE_TV");
  const movieGenres = await getMovieGenreMap();
  const fmt = (d: Date) => d.toISOString().slice(0, 10);

  const data = await tmdbFetch<{
    results?: { id: number; title: string; release_date?: string; poster_path: string | null; genre_ids?: number[] }[];
  }>("/discover/movie", {
    "primary_release_date.gte": fmt(from),
    "primary_release_date.lte": fmt(to),
    sort_by: "popularity.desc",
  });

  return (data.results ?? []).slice(0, limit).map((m) => ({
    externalId: `movie-${m.id}`,
    title: m.title,
    url: `https://www.themoviedb.org/movie/${m.id}`,
    imageUrl: m.poster_path ? `${IMG_BASE}${m.poster_path}` : undefined,
    publishedAt: new Date(m.release_date!),
    tags: (m.genre_ids ?? [])
      .map((id) => movieGenres.get(id))
      .filter((name): name is string => Boolean(name))
      .map((name) => `genre:${name}`),
  }));
}
