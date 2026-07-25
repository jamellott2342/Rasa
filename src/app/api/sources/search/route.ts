import { NextRequest, NextResponse } from "next/server";
import { Category } from "@/generated/prisma/client";
import { getOrCreateCurrentUser } from "@/lib/current-user";
import { getIntegration } from "@/lib/integrations";
import { ALL_CATEGORIES } from "@/lib/categories";

export async function GET(request: NextRequest) {
  const user = await getOrCreateCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const category = request.nextUrl.searchParams.get("category") as Category | null;
  const query = request.nextUrl.searchParams.get("q");

  if (!category || !ALL_CATEGORIES.includes(category)) {
    return NextResponse.json({ error: "Invalid category" }, { status: 400 });
  }
  if (!query || query.trim().length < 2) {
    return NextResponse.json({ results: [] });
  }

  try {
    const results = await getIntegration(category).search(query.trim());
    return NextResponse.json({ results });
  } catch (err) {
    console.error("Source search failed", err);
    return NextResponse.json({ error: "Search failed" }, { status: 502 });
  }
}
