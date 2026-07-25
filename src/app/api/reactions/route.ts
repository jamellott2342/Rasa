import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ContentItem, ReactionType } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getOrCreateCurrentUser } from "@/lib/current-user";
import { recordTasteSignals } from "@/lib/taste";

const REACTION_DELTA: Record<ReactionType, number> = {
  INTERESTED: 1.0,
  NOT_INTERESTED: -1.5, // explicit negative feedback is a stronger signal than implicit positive
};

async function applyReactionSignal(
  userId: string,
  contentItem: ContentItem,
  type: ReactionType,
  sign: 1 | -1,
) {
  const tags = (contentItem.metadata as { tags?: string[] } | null)?.tags ?? [];
  if (tags.length === 0) return;
  await recordTasteSignals(userId, contentItem.category, tags, REACTION_DELTA[type] * sign);
}

const reactionSchema = z.object({
  contentItemId: z.string().min(1),
  type: z.enum(["INTERESTED", "NOT_INTERESTED"]),
});

export async function POST(request: NextRequest) {
  const user = await getOrCreateCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = reactionSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  const { contentItemId, type } = parsed.data;

  const contentItem = await prisma.contentItem.findUnique({ where: { id: contentItemId } });
  if (!contentItem) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const existing = await prisma.reaction.findUnique({
    where: { userId_contentItemId: { userId: user.id, contentItemId } },
  });
  if (existing?.type === type) {
    return NextResponse.json({ reaction: existing });
  }
  if (existing) {
    await applyReactionSignal(user.id, contentItem, existing.type, -1);
  }

  const reaction = await prisma.reaction.upsert({
    where: { userId_contentItemId: { userId: user.id, contentItemId } },
    create: { userId: user.id, contentItemId, type },
    update: { type },
  });
  await applyReactionSignal(user.id, contentItem, type, 1);

  return NextResponse.json({ reaction });
}

export async function DELETE(request: NextRequest) {
  const user = await getOrCreateCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const contentItemId = request.nextUrl.searchParams.get("contentItemId");
  if (!contentItemId) return NextResponse.json({ error: "contentItemId required" }, { status: 400 });

  const existing = await prisma.reaction.findUnique({
    where: { userId_contentItemId: { userId: user.id, contentItemId } },
  });
  if (existing) {
    const contentItem = await prisma.contentItem.findUnique({ where: { id: contentItemId } });
    if (contentItem) await applyReactionSignal(user.id, contentItem, existing.type, -1);
    await prisma.reaction.delete({ where: { id: existing.id } });
  }

  return NextResponse.json({ ok: true });
}
