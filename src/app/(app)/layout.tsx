import Link from "next/link";
import { ThemeSwitcher } from "@/components/ThemeSwitcher";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <nav className="flex items-center justify-between border-b border-[var(--surface-border)] bg-[var(--surface)]/80 px-6 py-3 backdrop-blur-[length:var(--surface-blur)]">
        <div className="flex items-center gap-5 text-sm">
          <Link href="/today" className="font-semibold text-[var(--text)]">
            Rasa
          </Link>
          <Link href="/today" className="text-[var(--text-muted)] hover:text-[var(--text)]">
            Today
          </Link>
          <Link href="/onboarding" className="text-[var(--text-muted)] hover:text-[var(--text)]">
            Sources
          </Link>
          <Link href="/archive" className="text-[var(--text-muted)] hover:text-[var(--text)]">
            Archive
          </Link>
        </div>
        <div className="flex items-center gap-4">
          <ThemeSwitcher />
          <form action="/auth/signout" method="post">
            <button
              type="submit"
              className="text-sm text-[var(--text-muted)] hover:text-[var(--text)]"
            >
              Sign out
            </button>
          </form>
        </div>
      </nav>
      {children}
    </div>
  );
}
