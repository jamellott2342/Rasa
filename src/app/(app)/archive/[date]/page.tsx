import { notFound } from "next/navigation";
import { getOrCreateCurrentUser } from "@/lib/current-user";
import { getDigestForDate } from "@/lib/digest";

export default async function ArchiveDayPage({
  params,
}: {
  params: Promise<{ date: string }>;
}) {
  const { date } = await params;
  const user = await getOrCreateCurrentUser();
  if (!user) return null;

  const parsedDate = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsedDate.getTime())) notFound();

  const digest = await getDigestForDate(user.id, parsedDate);
  if (!digest) notFound();

  const itemsByModule = new Map<string, typeof digest.items>();
  for (const item of digest.items) {
    const list = itemsByModule.get(item.moduleId) ?? [];
    list.push(item);
    itemsByModule.set(item.moduleId, list);
  }

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <h1 className="mb-8 text-2xl font-semibold">
        {parsedDate.toLocaleDateString(undefined, {
          weekday: "long",
          month: "long",
          day: "numeric",
          year: "numeric",
          timeZone: "UTC",
        })}
      </h1>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from(itemsByModule.entries()).map(([moduleId, items]) => (
          <div
            key={moduleId}
            className="rounded-xl border border-neutral-200 p-4 dark:border-neutral-800"
          >
            <h2 className="mb-3 text-sm font-semibold">{items[0].module.category}</h2>
            <ul className="flex flex-col gap-3">
              {items.map((item) => (
                <li key={item.id}>
                  <a
                    href={item.contentItem.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm hover:underline"
                  >
                    {item.contentItem.title}
                  </a>
                  <p className="text-xs text-neutral-500">
                    {item.reason === "ALGORITHMIC"
                      ? "Suggested for you"
                      : item.reason === "EDITORIAL"
                        ? "Editorial pick"
                        : item.contentItem.source.name}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </main>
  );
}
