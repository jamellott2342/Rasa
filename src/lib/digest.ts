import { prisma } from "@/lib/prisma";
import { Category, ContentItem } from "@/generated/prisma/client";
import { getFreshnessRange } from "@/lib/freshness";
import { ingestAllFollowedSources } from "@/lib/ingest";
import { getAlgorithmicPick } from "@/lib/recommendations";
import { syncLetterboxdAccount } from "@/lib/letterboxd-sync";
import { syncSpotifyAccount } from "@/lib/spotify-sync";

function toDateOnly(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

type PickedItem = ContentItem & { reason: "FOLLOWED" | "EDITORIAL" | "ALGORITHMIC" };

/**
 * Builds one module's ranked, capped list of ContentItems: followed sources first
 * (most recent first), with one reserved slot each for that category's editorial
 * pick and its algorithmic suggestion, when available. This is the "hybrid
 * curation" rule from PRODUCT_SPEC.md §4 — followed sources are the majority,
 * editorial + algorithmic are small, fixed allotments, not the bulk of a module.
 */
async function pickContentForModule(
  userId: string,
  category: Category,
  cap: number,
  excludeContentItemIds: Set<string>,
): Promise<PickedItem[]> {
  const { from, to } = getFreshnessRange(category);

  const followedSourceIds = (
    await prisma.follow.findMany({
      where: { userId, source: { category } },
      select: { sourceId: true },
    })
  ).map((f) => f.sourceId);

  const followedItemsRaw = followedSourceIds.length
    ? await prisma.contentItem.findMany({
        where: {
          sourceId: { in: followedSourceIds },
          publishedAt: { gte: from, lte: to },
          id: { notIn: Array.from(excludeContentItemIds) },
        },
        orderBy: { publishedAt: "desc" },
      })
    : [];

  const editorialSource = await prisma.source.findFirst({
    where: { category, isEditorial: true },
  });

  const editorialItemsRaw = editorialSource
    ? await prisma.contentItem.findMany({
        where: {
          sourceId: editorialSource.id,
          publishedAt: { gte: from, lte: to },
          id: { notIn: Array.from(excludeContentItemIds) },
        },
        orderBy: { publishedAt: "desc" },
        take: 1,
      })
    : [];

  const editorialSlot = editorialItemsRaw.length > 0 && cap > 0 ? 1 : 0;

  // Only take an algorithmic slot if doing so still leaves followed content with
  // strictly more slots than editorial+algorithmic combined — otherwise a small
  // cap (e.g. 3, with 1 editorial already reserved) would let non-followed picks
  // outnumber followed ones, breaking the "followed is the majority" rule this
  // function is supposed to guarantee.
  const otherSlotsIfAlgo = editorialSlot + 1;
  const followedSlotsIfAlgo = cap - otherSlotsIfAlgo;
  const algorithmicEligible = followedSlotsIfAlgo > otherSlotsIfAlgo;

  const algorithmicItem = algorithmicEligible
    ? await getAlgorithmicPick(userId, category, excludeContentItemIds)
    : null;
  const algorithmicSlot = algorithmicItem ? 1 : 0;

  const followedSlice = followedItemsRaw.slice(
    0,
    Math.max(cap - editorialSlot - algorithmicSlot, 0),
  );

  return [
    ...followedSlice.map((item) => ({ ...item, reason: "FOLLOWED" as const })),
    ...editorialItemsRaw.slice(0, editorialSlot).map((item) => ({ ...item, reason: "EDITORIAL" as const })),
    ...(algorithmicItem ? [{ ...algorithmicItem, reason: "ALGORITHMIC" as const }] : []),
  ];
}

export async function generateDigestForUser(userId: string, forDate = new Date()) {
  const [letterboxdAccount, spotifyAccount] = await Promise.all([
    prisma.letterboxdAccount.findUnique({ where: { userId } }),
    prisma.spotifyAccount.findUnique({ where: { userId } }),
  ]);
  await Promise.allSettled([
    letterboxdAccount ? syncLetterboxdAccount(userId) : Promise.resolve(),
    spotifyAccount ? syncSpotifyAccount(userId) : Promise.resolve(),
  ]);

  await ingestAllFollowedSources();

  const modules = await prisma.module.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
  });

  const digestDate = toDateOnly(forDate);
  const digest = await prisma.dailyDigest.upsert({
    where: { userId_digestDate: { userId, digestDate } },
    create: { userId, digestDate },
    update: {},
  });

  // Don't repeat something already shown on an earlier day (freshness windows can
  // span up to two weeks for Movies/TV, so without this the same item would
  // resurface every day it stays "fresh") — but today's own prior generation
  // doesn't count, so re-clicking "Regenerate today" isn't self-defeating.
  const [alreadyShown, notInterested] = await Promise.all([
    prisma.digestItem.findMany({
      where: { dailyDigest: { userId, digestDate: { lt: digestDate } } },
      select: { contentItemId: true },
    }),
    prisma.reaction.findMany({
      where: { userId, type: "NOT_INTERESTED" },
      select: { contentItemId: true },
    }),
  ]);
  const excludeContentItemIds = new Set([
    ...alreadyShown.map((d) => d.contentItemId),
    ...notInterested.map((r) => r.contentItemId),
  ]);

  await prisma.digestItem.deleteMany({ where: { dailyDigestId: digest.id } });

  for (const mod of modules) {
    const items = await pickContentForModule(userId, mod.category, mod.itemCap, excludeContentItemIds);
    if (items.length === 0) continue;

    await prisma.digestItem.createMany({
      data: items.map((item, rank) => ({
        dailyDigestId: digest.id,
        moduleId: mod.id,
        contentItemId: item.id,
        rank,
        reason: item.reason,
      })),
    });
  }

  return digest;
}

export async function getDigestForDate(userId: string, forDate: Date) {
  const digestDate = toDateOnly(forDate);
  return prisma.dailyDigest.findUnique({
    where: { userId_digestDate: { userId, digestDate } },
    include: {
      items: {
        orderBy: { rank: "asc" },
        include: { contentItem: { include: { source: true } }, module: true },
      },
    },
  });
}
