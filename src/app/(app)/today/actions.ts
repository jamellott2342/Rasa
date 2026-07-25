"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getOrCreateCurrentUser } from "@/lib/current-user";
import { generateDigestForUser } from "@/lib/digest";

export async function regenerateTodayDigest() {
  const user = await getOrCreateCurrentUser();
  if (!user) throw new Error("Not signed in");
  await generateDigestForUser(user.id);
  revalidatePath("/today");
}

export async function updateModuleLayout(
  layout: { id: string; x: number; y: number; w: number; h: number }[],
) {
  const user = await getOrCreateCurrentUser();
  if (!user) throw new Error("Not signed in");

  // No revalidatePath here — the grid already reflects the new layout client-side
  // from the drag/resize interaction itself, and a forced re-render would fight
  // with react-grid-layout's own animation and cause a visible snap/flash.
  await prisma.$transaction(
    layout.map(({ id, x, y, w, h }) =>
      prisma.module.update({
        where: { id, userId: user.id },
        data: { x, y, w, h },
      }),
    ),
  );
}

export async function updateModuleCap(moduleId: string, itemCap: number) {
  const user = await getOrCreateCurrentUser();
  if (!user) throw new Error("Not signed in");

  await prisma.module.update({
    where: { id: moduleId, userId: user.id },
    data: { itemCap: Math.max(1, Math.min(itemCap, 10)) },
  });
  revalidatePath("/today");
}
