"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Category } from "@/generated/prisma/client";
import { SourceResult } from "@/lib/integrations/types";

type FollowedSource = { sourceId: string; name: string; imageUrl: string | null };

export function CategoryFollowPanel({
  category,
  label,
  initialFollows,
}: {
  category: Category;
  label: string;
  initialFollows: FollowedSource[];
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SourceResult[]>([]);
  const [follows, setFollows] = useState(initialFollows);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  useEffect(() => {
    const handle = setTimeout(async () => {
      if (query.trim().length < 2) {
        setResults([]);
        return;
      }
      const res = await fetch(
        `/api/sources/search?category=${category}&q=${encodeURIComponent(query)}`,
      );
      const data = await res.json();
      setResults(data.results ?? []);
    }, 300);
    return () => clearTimeout(handle);
  }, [query, category]);

  async function follow(result: SourceResult) {
    startTransition(async () => {
      const res = await fetch("/api/follows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          externalId: result.externalId,
          name: result.name,
          imageUrl: result.imageUrl,
        }),
      });
      const data = await res.json();
      setFollows((prev) => [...prev, { sourceId: data.source.id, name: result.name, imageUrl: result.imageUrl ?? null }]);
      setQuery("");
      setResults([]);
      router.refresh();
    });
  }

  async function unfollow(sourceId: string) {
    startTransition(async () => {
      await fetch(`/api/follows?sourceId=${sourceId}`, { method: "DELETE" });
      setFollows((prev) => prev.filter((f) => f.sourceId !== sourceId));
      router.refresh();
    });
  }

  return (
    <section className="rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
      <h2 className="mb-3 font-semibold">{label}</h2>

      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={`Search ${label.toLowerCase()}…`}
        className="mb-3 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-900"
      />

      {results.length > 0 && (
        <ul className="mb-3 flex flex-col gap-1">
          {results.map((r) => (
            <li key={r.externalId} className="flex items-center justify-between text-sm">
              <span>{r.name}</span>
              <button
                disabled={isPending}
                onClick={() => follow(r)}
                className="rounded border border-neutral-300 px-2 py-0.5 text-xs disabled:opacity-50 dark:border-neutral-700"
              >
                Follow
              </button>
            </li>
          ))}
        </ul>
      )}

      {follows.length > 0 && (
        <div>
          <p className="mb-1 text-xs text-neutral-500">Following</p>
          <ul className="flex flex-wrap gap-2">
            {follows.map((f) => (
              <li
                key={f.sourceId}
                className="flex items-center gap-1 rounded-full bg-neutral-100 px-3 py-1 text-xs dark:bg-neutral-800"
              >
                {f.name}
                <button
                  disabled={isPending}
                  onClick={() => unfollow(f.sourceId)}
                  aria-label={`Unfollow ${f.name}`}
                  className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
