export type SourceResult = {
  externalId: string;
  name: string;
  imageUrl?: string;
};

export type ContentItemResult = {
  externalId: string;
  title: string;
  url: string;
  imageUrl?: string;
  publishedAt: Date;
  /** Taste-signal tags, e.g. "genre:Science Fiction", "person:Denis Villeneuve" — see src/lib/taste.ts */
  tags?: string[];
};

export interface CategoryIntegration {
  /** Search the catalog for followable sources (people, artists, shows). */
  search(query: string): Promise<SourceResult[]>;
  /** Fetch recently-published content for a followed source. */
  fetchNewContent(sourceExternalId: string): Promise<ContentItemResult[]>;
}
