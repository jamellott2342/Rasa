import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { generateDigestForUser } from "@/lib/digest";

// Intended to be hit once/day by an external scheduler (Vercel Cron, Trigger.dev, etc.)
// for every user. Manual trigger for now — see PRODUCT_SPEC.md §9 for the eventual
// managed-scheduler recommendation (Trigger.dev/Inngest).
export async function POST(request: NextRequest) {
  const secret = request.headers.get("authorization")?.replace("Bearer ", "");
  if (!process.env.CRON_SECRET || secret !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const users = await prisma.user.findMany({ select: { id: true } });
  const results = await Promise.allSettled(users.map((u) => generateDigestForUser(u.id)));
  const failed = results.filter((r) => r.status === "rejected").length;

  return NextResponse.json({ total: users.length, failed });
}
