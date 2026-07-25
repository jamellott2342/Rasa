import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";
import { ALL_CATEGORIES, CATEGORY_META } from "@/lib/categories";

/** Looks up (or provisions on first login) the app-level User + default dashboard modules. */
export async function getOrCreateCurrentUser() {
  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser?.email) return null;

  let user = await prisma.user.findUnique({ where: { authId: authUser.id } });

  if (!user) {
    user = await prisma.user.create({
      data: {
        authId: authUser.id,
        email: authUser.email,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? "UTC",
      },
    });

    await prisma.module.createMany({
      data: ALL_CATEGORIES.map((category, index) => ({
        userId: user!.id,
        category,
        x: index * 2,
        y: 0,
        w: 2,
        h: 2,
        itemCap: CATEGORY_META[category].defaultCap,
      })),
    });
  }

  return user;
}
