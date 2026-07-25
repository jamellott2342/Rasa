"use client";

import { useTransition } from "react";
import { regenerateTodayDigest } from "./actions";

export function RegenerateButton({ hasDigestToday }: { hasDigestToday: boolean }) {
  const [isPending, startTransition] = useTransition();

  return (
    <button
      onClick={() => startTransition(() => regenerateTodayDigest())}
      disabled={isPending}
      className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm font-medium disabled:opacity-50 dark:border-neutral-700"
    >
      {isPending ? "Refreshing…" : hasDigestToday ? "Regenerate today" : "Generate today's digest"}
    </button>
  );
}
