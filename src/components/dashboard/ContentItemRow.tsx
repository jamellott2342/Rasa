"use client";

import { useState } from "react";
import { DigestItemView } from "@/lib/types";

type ReactionType = "INTERESTED" | "NOT_INTERESTED";

async function postReaction(contentItemId: string, type: ReactionType) {
  await fetch("/api/reactions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ contentItemId, type }),
  });
}

function reasonLabel(item: DigestItemView) {
  if (item.reason === "ALGORITHMIC") return "Suggested for you";
  if (item.reason === "EDITORIAL") return "Editorial pick";
  return item.sourceName;
}

export function ContentItemRow({ item, onHide }: { item: DigestItemView; onHide: () => void }) {
  const [menuPos, setMenuPos] = useState<{ x: number; y: number } | null>(null);
  const [markedInterested, setMarkedInterested] = useState(false);

  function handleContextMenu(e: React.MouseEvent) {
    e.preventDefault();
    setMenuPos({ x: e.clientX, y: e.clientY });
  }

  async function handleReact(type: ReactionType) {
    setMenuPos(null);
    if (type === "NOT_INTERESTED") {
      onHide();
    } else {
      setMarkedInterested(true);
    }
    await postReaction(item.id, type);
  }

  return (
    <li className="relative">
      <a
        href={item.url}
        target="_blank"
        rel="noreferrer"
        onContextMenu={handleContextMenu}
        className="flex items-center gap-3 rounded-lg p-1 hover:bg-neutral-50 dark:hover:bg-neutral-800"
      >
        {item.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.imageUrl} alt="" className="h-12 w-12 shrink-0 rounded-md object-cover" />
        ) : (
          <div className="h-12 w-12 shrink-0 rounded-md bg-neutral-100 dark:bg-neutral-800" />
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{item.title}</p>
          <p className="truncate text-xs text-neutral-500">{reasonLabel(item)}</p>
        </div>
        {markedInterested && (
          <span className="shrink-0 text-xs text-neutral-400" title="Marked interested">
            ✓
          </span>
        )}
      </a>

      {menuPos && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setMenuPos(null)}
            role="presentation"
          />
          <div
            role="menu"
            className="fixed z-50 min-w-[10rem] overflow-hidden rounded-md border border-neutral-200 bg-white py-1 text-sm shadow-lg dark:border-neutral-700 dark:bg-neutral-900"
            style={{ top: menuPos.y, left: menuPos.x }}
          >
            <button
              role="menuitem"
              onClick={() => handleReact("INTERESTED")}
              className="block w-full px-3 py-1.5 text-left hover:bg-neutral-50 dark:hover:bg-neutral-800"
            >
              Interested
            </button>
            <button
              role="menuitem"
              onClick={() => handleReact("NOT_INTERESTED")}
              className="block w-full px-3 py-1.5 text-left hover:bg-neutral-50 dark:hover:bg-neutral-800"
            >
              Not interested
            </button>
          </div>
        </>
      )}
    </li>
  );
}
