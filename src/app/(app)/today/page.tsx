import { prisma } from "@/lib/prisma";
import { getOrCreateCurrentUser } from "@/lib/current-user";
import { getDigestForDate } from "@/lib/digest";
import { CATEGORY_META } from "@/lib/categories";
import { ModuleView } from "@/lib/types";
import { BentoGrid } from "@/components/dashboard/BentoGrid";
import { RegenerateButton } from "./RegenerateButton";

export default async function TodayPage() {
  const user = await getOrCreateCurrentUser();
  if (!user) return null;

  const [modules, digest] = await Promise.all([
    prisma.module.findMany({ where: { userId: user.id }, orderBy: { createdAt: "asc" } }),
    getDigestForDate(user.id, new Date()),
  ]);

  const itemsByModule = new Map<string, ModuleView["items"]>();
  for (const digestItem of digest?.items ?? []) {
    const list = itemsByModule.get(digestItem.moduleId) ?? [];
    list.push({
      id: digestItem.contentItem.id,
      title: digestItem.contentItem.title,
      url: digestItem.contentItem.url,
      imageUrl: digestItem.contentItem.imageUrl,
      sourceName: digestItem.contentItem.source.name,
      isEditorial: digestItem.contentItem.source.isEditorial,
      reason: digestItem.reason,
    });
    itemsByModule.set(digestItem.moduleId, list);
  }

  const moduleViews: ModuleView[] = modules.map((m) => ({
    id: m.id,
    category: m.category,
    label: CATEGORY_META[m.category].label,
    itemCap: m.itemCap,
    items: itemsByModule.get(m.id) ?? [],
    x: m.x,
    y: m.y,
    w: m.w,
    h: m.h,
  }));

  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <header className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--text)]">Today</h1>
          <p className="text-sm text-[var(--text-muted)]">
            {new Date().toLocaleDateString(undefined, {
              weekday: "long",
              month: "long",
              day: "numeric",
            })}
          </p>
        </div>
        <RegenerateButton hasDigestToday={Boolean(digest)} />
      </header>

      {!digest && (
        <p className="mb-6 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-600 dark:text-amber-300">
          Today&apos;s digest hasn&apos;t been generated yet — click &quot;Refresh today&quot; above.
        </p>
      )}

      <BentoGrid modules={moduleViews} />
    </main>
  );
}
