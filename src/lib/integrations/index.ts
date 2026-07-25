import { Category } from "@/generated/prisma/client";
import { CategoryIntegration } from "./types";
import { createMockIntegration } from "./mock";
import { tmdbIntegration } from "./tmdb";
import { spotifyArtistIntegration, spotifyShowIntegration } from "./spotify";

export * from "./types";

function isConfigured(category: Category): boolean {
  switch (category) {
    case "MOVIE_TV":
      return Boolean(process.env.TMDB_API_KEY);
    case "MUSIC":
    case "PODCAST":
      return Boolean(process.env.SPOTIFY_CLIENT_ID && process.env.SPOTIFY_CLIENT_SECRET);
  }
}

export function getIntegration(category: Category): CategoryIntegration {
  if (!isConfigured(category)) return createMockIntegration(category);

  switch (category) {
    case "MOVIE_TV":
      return tmdbIntegration;
    case "MUSIC":
      return spotifyArtistIntegration;
    case "PODCAST":
      return spotifyShowIntegration;
  }
}
