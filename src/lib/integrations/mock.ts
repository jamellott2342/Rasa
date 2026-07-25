import { Category } from "@/generated/prisma/client";
import { CategoryIntegration, SourceResult, ContentItemResult } from "./types";

// Used whenever the real API credentials for a category aren't configured yet,
// so the app is fully clickable/demoable before every integration is wired up.

const MOCK_CATALOG: Record<Category, SourceResult[]> = {
  MOVIE_TV: [
    { externalId: "mock-person-1", name: "Denis Villeneuve" },
    { externalId: "mock-person-2", name: "Greta Gerwig" },
    { externalId: "mock-person-3", name: "Bong Joon-ho" },
  ],
  PODCAST: [
    { externalId: "mock-show-1", name: "The Daily" },
    { externalId: "mock-show-2", name: "Radiolab" },
    { externalId: "mock-show-3", name: "Reply All" },
  ],
  MUSIC: [
    { externalId: "mock-artist-1", name: "Phoebe Bridgers" },
    { externalId: "mock-artist-2", name: "Tyler, the Creator" },
    { externalId: "mock-artist-3", name: "boygenius" },
  ],
};

function hoursAgo(h: number) {
  return new Date(Date.now() - h * 60 * 60 * 1000);
}

const MOCK_CONTENT: Record<string, ContentItemResult[]> = {
  "mock-person-1": [
    {
      externalId: "mock-content-movie-1",
      title: "Dune: Part Three (announced)",
      url: "https://example.com/mock/dune-part-three",
      publishedAt: hoursAgo(5),
    },
  ],
  "mock-show-1": [
    {
      externalId: "mock-content-ep-1",
      title: "The Daily: Today's top story",
      url: "https://example.com/mock/the-daily-latest",
      publishedAt: hoursAgo(2),
    },
  ],
  "mock-artist-1": [
    {
      externalId: "mock-content-album-1",
      title: "Phoebe Bridgers — new single",
      url: "https://example.com/mock/phoebe-new-single",
      publishedAt: hoursAgo(10),
    },
  ],
};

export function createMockIntegration(category: Category): CategoryIntegration {
  return {
    async search(query) {
      const q = query.trim().toLowerCase();
      return MOCK_CATALOG[category].filter((s) =>
        s.name.toLowerCase().includes(q),
      );
    },
    async fetchNewContent(sourceExternalId) {
      return MOCK_CONTENT[sourceExternalId] ?? [];
    },
  };
}
