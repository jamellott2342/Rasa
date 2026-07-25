import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getOrCreateCurrentUser } from "@/lib/current-user";
import { validateLetterboxdUsername } from "@/lib/integrations/letterboxd";
import { syncLetterboxdAccount } from "@/lib/letterboxd-sync";

const connectSchema = z.object({ username: z.string().min(1).max(50) });

export async function POST(request: NextRequest) {
  const user = await getOrCreateCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = connectSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  const { username } = parsed.data;

  const isValid = await validateLetterboxdUsername(username);
  if (!isValid) {
    return NextResponse.json(
      { error: `Couldn't find a public Letterboxd profile for "${username}"` },
      { status: 404 },
    );
  }

  await prisma.letterboxdAccount.upsert({
    where: { userId: user.id },
    create: { userId: user.id, username },
    update: { username },
  });

  // One-time import on connect; ongoing re-sync happens via generateDigestForUser.
  await syncLetterboxdAccount(user.id);

  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  const user = await getOrCreateCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await prisma.letterboxdAccount.deleteMany({ where: { userId: user.id } });
  return NextResponse.json({ ok: true });
}
