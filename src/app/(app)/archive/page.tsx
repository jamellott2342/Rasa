import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getOrCreateCurrentUser } from "@/lib/current-user";

export default async function ArchivePage() {
  const user = await getOrCreateCurrentUser();
  if (!user) return null;

  const digests = await prisma.dailyDigest.findMany({
    where: { userId: user.id },
    orderBy: { digestDate: "desc" },
    select: { digestDate: true, _count: { select: { items: true } } },
  });

  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <h1 className="mb-6 text-2xl font-semibold">Archive</h1>

      {digests.length === 0 ? (
        <p className="text-sm text-neutral-500">No past digests yet.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-neutral-200 dark:divide-neutral-800">
          {digests.map((d) => {
            const iso = d.digestDate.toISOString().slice(0, 10);
            return (
              <li key={iso} className="flex items-center justify-between py-3">
                <Link href={`/archive/${iso}`} className="text-sm font-medium hover:underline">
                  {d.digestDate.toLocaleDateString(undefined, {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                    year: "numeric",
                    timeZone: "UTC",
                  })}
                </Link>
                <span className="text-xs text-neutral-500">{d._count.items} items</span>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
