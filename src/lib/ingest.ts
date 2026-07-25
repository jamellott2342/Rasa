import { prisma } from "@/lib/prisma";
import { Source } from "@/generated/prisma/client";
import { getIntegration } from "@/lib/integrations";

/** Fetches new content for one Source from its integration and upserts it as ContentItems. */
export async function ingestSource(source: Source) {
  if (!source.externalId) return; // editorial sources are seeded directly, not ingested

  const integration = getIntegration(source.category);
  const items = await integration.fetchNewContent(source.externalId);

  for (const item of items) {
    const dedupeKey = `${source.category}:${item.externalId}`;
    const metadata = item.tags?.length ? { tags: item.tags } : undefined;
    await prisma.contentItem.upsert({
      where: { dedupeKey },
      create: {
        sourceId: source.id,
        category: source.category,
        title: item.title,
        url: item.url,
        imageUrl: item.imageUrl,
        publishedAt: item.publishedAt,
        dedupeKey,
        metadata,
      },
      update: {
        title: item.title,
        url: item.url,
        imageUrl: item.imageUrl,
        publishedAt: item.publishedAt,
        metadata,
      },
    });
  }
}

/** Ingests new content for every Source at least one user follows. Run before digest generation. */
export async function ingestAllFollowedSources() {
  const sources = await prisma.source.findMany({
    where: { follows: { some: {} } },
  });

  const results = await Promise.allSettled(sources.map(ingestSource));
  const failures = results.filter((r) => r.status === "rejected");
  if (failures.length > 0) {
    console.error(`${failures.length}/${sources.length} sources failed to ingest`, failures);
  }
}
