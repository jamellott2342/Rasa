"use client";

import { useState, useTransition } from "react";
import { ModuleView } from "@/lib/types";
import { CATEGORY_ACCENT } from "@/lib/categories";
import { updateModuleCap } from "@/app/(app)/today/actions";
import { ContentItemRow } from "./ContentItemRow";

export function ModuleCard({ module }: { module: ModuleView }) {
  const [isPending, startTransition] = useTransition();
  const [items, setItems] = useState(module.items);

  return (
    <div
      style={{ "--category-accent": CATEGORY_ACCENT[module.category] } as React.CSSProperties}
      className="flex h-full flex-col overflow-hidden rounded-[var(--radius)] border border-[var(--surface-border)] bg-[var(--surface)] shadow-[var(--surface-shadow)] backdrop-blur-[length:var(--surface-blur)]"
    >
      {/* Vibrant-only accent stripe: --accent-stripe-h is 0px everywhere except the vibrant theme */}
      <div
        className="shrink-0"
        style={{ height: "var(--accent-stripe-h, 0px)", background: "var(--category-accent)" }}
      />

      <div className="flex min-h-0 flex-1 flex-col p-4">
        <div className="mb-3 flex shrink-0 items-center justify-between">
          <button
            className="module-drag-handle cursor-grab touch-none text-sm font-semibold tracking-tight text-[var(--text)] active:cursor-grabbing"
            aria-label={`Drag to move or resize ${module.label}`}
          >
            ⠿ {module.label}
          </button>
          <select
            value={module.itemCap}
            disabled={isPending}
            onChange={(e) =>
              startTransition(() => updateModuleCap(module.id, Number(e.target.value)))
            }
            className="rounded border border-[var(--surface-border)] bg-transparent text-xs text-[var(--text-muted)]"
            aria-label={`Max items for ${module.label}`}
          >
            {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => (
              <option key={n} value={n}>
                max {n}
              </option>
            ))}
          </select>
        </div>

        {items.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">Nothing new today.</p>
        ) : (
          <ul className="flex flex-1 flex-col gap-3 overflow-y-auto">
            {items.map((item) => (
              <ContentItemRow
                key={item.id}
                item={item}
                onHide={() => setItems((prev) => prev.filter((i) => i.id !== item.id))}
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
