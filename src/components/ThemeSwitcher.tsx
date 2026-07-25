"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";

const THEMES = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "shiny", label: "Shiny" },
  { value: "vibrant", label: "Vibrant" },
];

export function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const handle = setTimeout(() => setMounted(true), 0);
    return () => clearTimeout(handle);
  }, []);

  return (
    <select
      value={mounted ? theme : "system"}
      onChange={(e) => setTheme(e.target.value)}
      aria-label="Theme"
      className="rounded-md border border-[var(--surface-border)] bg-[var(--surface)] px-2 py-1 text-xs text-[var(--text)]"
    >
      {THEMES.map((t) => (
        <option key={t.value} value={t.value}>
          {t.label}
        </option>
      ))}
    </select>
  );
}
