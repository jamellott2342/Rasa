import { prisma } from "@/lib/prisma";
import { getOrCreateCurrentUser } from "@/lib/current-user";
import { ALL_CATEGORIES, CATEGORY_META } from "@/lib/categories";
import { getSuggestedSources } from "@/lib/recommendations";
import { isTmdbConfigured } from "@/lib/integrations/tmdb";
import { CategoryFollowPanel } from "@/components/onboarding/CategoryFollowPanel";
import { SuggestedList } from "@/components/onboarding/SuggestedList";
import { LetterboxdConnectForm } from "@/components/onboarding/LetterboxdConnectForm";
import { DisconnectButton } from "@/components/onboarding/DisconnectButton";

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ spotify_connected?: string; spotify_error?: string }>;
}) {
  const user = await getOrCreateCurrentUser();
  if (!user) return null;

  const { spotify_connected, spotify_error } = await searchParams;

  const [follows, spotifyAccount, letterboxdAccount, movieSuggestions, musicSuggestions] =
    await Promise.all([
      prisma.follow.findMany({ where: { userId: user.id }, include: { source: true } }),
      prisma.spotifyAccount.findUnique({ where: { userId: user.id } }),
      prisma.letterboxdAccount.findUnique({ where: { userId: user.id } }),
      getSuggestedSources(user.id, "MOVIE_TV"),
      getSuggestedSources(user.id, "MUSIC"),
    ]);

  const suggestionsByCategory = { MOVIE_TV: movieSuggestions, MUSIC: musicSuggestions, PODCAST: [] };

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold">Follow your sources</h1>
        <p className="text-sm text-neutral-500">
          Add the people, shows, and artists you want to hear about. Rasa surfaces what&apos;s new
          from these each day.
        </p>
      </header>

      {spotify_connected && (
        <p className="mb-6 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
          Spotify connected — imported your followed artists and saved shows.
        </p>
      )}
      {spotify_error && (
        <p className="mb-6 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
          {spotify_error === "not_configured"
            ? "Spotify isn't set up yet — add SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET to .env first (see README §5)."
            : "Couldn't connect Spotify — mind trying again?"}
        </p>
      )}

      <section className="mb-8 flex flex-col gap-3 rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
        <h2 className="font-semibold">Connect accounts</h2>
        <p className="text-xs text-neutral-500">
          Import your real follows/ratings instead of adding sources one at a time — also improves
          the &quot;Suggested for you&quot; recommendations below.
        </p>

        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium">Spotify</p>
            <p className="text-xs text-neutral-500">
              {spotifyAccount ? "Connected — followed artists & saved shows synced" : "Music + Podcasts"}
            </p>
          </div>
          {spotifyAccount ? (
            <DisconnectButton endpoint="/api/integrations/spotify" />
          ) : (
            <a
              href="/api/integrations/spotify/connect"
              className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm font-medium dark:border-neutral-700"
            >
              Connect Spotify
            </a>
          )}
        </div>

        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm font-medium">Letterboxd</p>
            <p className="truncate text-xs text-neutral-500">
              {letterboxdAccount
                ? `Connected as @${letterboxdAccount.username} — diary ratings & watchlist synced`
                : "Movies & TV, via your public diary + watchlist"}
            </p>
          </div>
          {letterboxdAccount ? (
            <DisconnectButton endpoint="/api/integrations/letterboxd" />
          ) : (
            <LetterboxdConnectForm />
          )}
        </div>
        {!isTmdbConfigured() && (
          <p className="text-xs text-amber-600 dark:text-amber-400">
            Letterboxd sync needs TMDB_API_KEY set to resolve genres/directors — connecting works
            without it, but won&apos;t do anything useful until it&apos;s set (see README §5).
          </p>
        )}
      </section>

      <div className="flex flex-col gap-6">
        {ALL_CATEGORIES.map((category) => (
          <div key={category}>
            <CategoryFollowPanel
              category={category}
              label={CATEGORY_META[category].label}
              initialFollows={follows
                .filter((f) => f.source.category === category)
                .map((f) => ({ sourceId: f.sourceId, name: f.source.name, imageUrl: f.source.imageUrl }))}
            />
            <SuggestedList category={category} suggestions={suggestionsByCategory[category]} />
          </div>
        ))}
      </div>

      <a
        href="/today"
        className="mt-8 inline-block rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white dark:bg-white dark:text-neutral-900"
      >
        Go to Today →
      </a>
    </main>
  );
}
