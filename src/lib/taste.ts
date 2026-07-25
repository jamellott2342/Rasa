import { prisma } from "@/lib/prisma";
import { Category } from "@/generated/prisma/client";

/**
 * Sparse tag-affinity recommender: every signal (Letterboxd ratings, reactions,
 * follows) nudges a per-user weight on tags like "genre:Science Fiction" or
 * "person:Denis Villeneuve". Recommendation scoring just sums the weights of a
 * candidate's tags. Not a trained model — see PRODUCT_SPEC.md's discussion of why
 * that's what's realistically buildable without a cross-user dataset or a
 * recommendation API (Spotify restricted theirs in Nov 2024; Letterboxd has none).
 */

export async function recordTasteSignals(
  userId: string,
  category: Category,
  tags: string[],
  delta: number,
) {
  if (tags.length === 0 || delta === 0) return;

  await prisma.$transaction(
    tags.map((key) =>
      prisma.tasteSignal.upsert({
        where: { userId_category_key: { userId, category, key } },
        create: { userId, category, key, weight: delta },
        update: { weight: { increment: delta } },
      }),
    ),
  );
}

export async function scoreTags(
  userId: string,
  category: Category,
  tags: string[],
): Promise<number> {
  if (tags.length === 0) return 0;

  const signals = await prisma.tasteSignal.findMany({
    where: { userId, category, key: { in: tags } },
    select: { weight: true },
  });
  return signals.reduce((sum, s) => sum + s.weight, 0);
}

/** Batch-scores many candidates at once (one query instead of N). */
export async function scoreManyByTags<T extends { tags: string[] }>(
  userId: string,
  category: Category,
  candidates: T[],
): Promise<(T & { score: number })[]> {
  const allTags = Array.from(new Set(candidates.flatMap((c) => c.tags)));
  if (allTags.length === 0) return candidates.map((c) => ({ ...c, score: 0 }));

  const signals = await prisma.tasteSignal.findMany({
    where: { userId, category, key: { in: allTags } },
  });
  const weightByTag = new Map(signals.map((s) => [s.key, s.weight]));

  return candidates.map((c) => ({
    ...c,
    score: c.tags.reduce((sum, tag) => sum + (weightByTag.get(tag) ?? 0), 0),
  }));
}
