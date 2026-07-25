import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Category, Source } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getOrCreateCurrentUser } from "@/lib/current-user";
import { ALL_CATEGORIES } from "@/lib/categories";
import { recordTasteSignals } from "@/lib/taste";
import { isSpotifyConfigured, getArtistGenres } from "@/lib/integrations/spotify";

/** A manual follow is a taste signal too, just a smaller one than a rating or
 * reaction — see src/lib/taste.ts for how these combine into recommendations. */
async function recordFollowSignal(userId: string, source: Source) {
  if (source.category === "MOVIE_TV" && source.externalId?.startsWith("person:")) {
    await recordTasteSignals(userId, "MOVIE_TV", [`person:${source.name}`], 0.75);
  } else if (source.category === "MUSIC" && isSpotifyConfigured() && source.externalId) {
    const genres = await getArtistGenres(source.externalId);
    if (genres.length) {
      await recordTasteSignals(userId, "MUSIC", genres.map((g) => `genre:${g}`), 0.5);
    }
  }
}

const followSchema = z.object({
  category: z.enum(ALL_CATEGORIES as [Category, ...Category[]]),
  externalId: z.string().min(1),
  name: z.string().min(1),
  imageUrl: z.string().url().optional(),
});

export async function POST(request: NextRequest) {
  const user = await getOrCreateCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = followSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  const { category, externalId, name, imageUrl } = parsed.data;

  const source = await prisma.source.upsert({
    where: { category_externalId: { category, externalId } },
    create: { category, externalId, name, imageUrl },
    update: { name, imageUrl },
  });

  const follow = await prisma.follow.upsert({
    where: { userId_sourceId: { userId: user.id, sourceId: source.id } },
    create: { userId: user.id, sourceId: source.id },
    update: {},
  });

  await recordFollowSignal(user.id, source);

  return NextResponse.json({ follow, source });
}

export async function DELETE(request: NextRequest) {
  const user = await getOrCreateCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const sourceId = request.nextUrl.searchParams.get("sourceId");
  if (!sourceId) return NextResponse.json({ error: "sourceId required" }, { status: 400 });

  await prisma.follow.deleteMany({ where: { userId: user.id, sourceId } });
  return NextResponse.json({ ok: true });
}
