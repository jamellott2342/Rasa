"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";

export function DisconnectButton({ endpoint, label = "Disconnect" }: { endpoint: string; label?: string }) {
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  return (
    <button
      disabled={isPending}
      onClick={() =>
        startTransition(async () => {
          await fetch(endpoint, { method: "DELETE" });
          router.refresh();
        })
      }
      className="text-xs text-neutral-400 hover:text-neutral-700 disabled:opacity-50 dark:hover:text-neutral-200"
    >
      {isPending ? "…" : label}
    </button>
  );
}
