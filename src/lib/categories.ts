import { Category } from "@/generated/prisma/client";

export const CATEGORY_META: Record<
  Category,
  { label: string; itemNoun: string; defaultCap: number }
> = {
  MOVIE_TV: { label: "Movies & TV", itemNoun: "title", defaultCap: 2 },
  PODCAST: { label: "Podcasts", itemNoun: "episode", defaultCap: 5 },
  MUSIC: { label: "Music", itemNoun: "release", defaultCap: 3 },
};

export const ALL_CATEGORIES = Object.keys(CATEGORY_META) as Category[];

// Per-category accent hue, used for the top accent stripe in the Vibrant theme.
export const CATEGORY_ACCENT: Record<Category, string> = {
  MOVIE_TV: "#8b5cf6", // violet
  PODCAST: "#f97316", // orange
  MUSIC: "#ec4899", // pink
};
