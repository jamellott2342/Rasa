"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Category } from "@/generated/prisma/client";

export type SuggestedSource = { externalId: string; name: string; imageUrl?: string; score: number };

export function SuggestedList({
  category,
  suggestions,
}: {
  category: Category;
  suggestions: SuggestedSource[];
}) {
  const [items, setItems] = useState(suggestions);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  if (items.length === 0) return null;

  function follow(item: SuggestedSource) {
    startTransition(async () => {
      await fetch("/api/follows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          externalId: item.externalId,
          name: item.name,
          imageUrl: item.imageUrl,
        }),
      });
      setItems((prev) => prev.filter((i) => i.externalId !== item.externalId));
      router.refresh();
    });
  }

  return (
    <div className="mt-3 border-t border-neutral-100 pt-3 dark:border-neutral-800">
      <p className="mb-2 text-xs text-neutral-500">
        Suggested for you, based on what you follow and rate
      </p>
      <ul className="flex flex-col gap-1">
        {items.map((item) => (
          <li key={item.externalId} className="flex items-center justify-between text-sm">
            <span>{item.name}</span>
            <button
              disabled={isPending}
              onClick={() => follow(item)}
              className="rounded border border-neutral-300 px-2 py-0.5 text-xs disabled:opacity-50 dark:border-neutral-700"
            >
              Follow
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
