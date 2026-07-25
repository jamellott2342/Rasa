# Rasa

One calm page a day for everything new and worth your attention. See [PRODUCT_SPEC.md](./PRODUCT_SPEC.md) for the full product spec.

MVP scope currently implemented: **Movies & TV**, **Podcasts**, **Music** — modular drag-to-reorder dashboard, hybrid curation (followed sources + editorial pick + algorithmic recommendation per module), once-daily digest generation, an Archive of past days, right-click Interested/Not Interested feedback, and account-linking with **Spotify** (real followed artists/shows) and **Letterboxd** (diary ratings + watchlist) that feed a taste-based recommendation engine.

## Stack

Next.js (App Router) + TypeScript + Tailwind, Prisma + Postgres, Supabase Auth, dnd-kit for the dashboard grid. See PRODUCT_SPEC.md §9 for the full rationale.

## First-time setup

### 1. Install dependencies

```bash
npm install
```

### 2. Create a Supabase project (free tier is enough)

1. Go to [supabase.com](https://supabase.com) → New project.
2. Once it's provisioned, go to **Project Settings → Database → Connection string**:
   - Copy the **Transaction pooler** URL → this is `DATABASE_URL`.
   - Copy the **Session pooler** (or direct) URL → this is `DIRECT_URL`.
   - Both need your DB password filled into the `[YOUR-PASSWORD]` placeholder (set when the project was created).
3. Go to **Project Settings → API**:
   - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
   - **Publishable key** (`sb_publishable_...`) → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (older projects may show this as the legacy **anon / public** key instead — same purpose)
   - **Secret key** (`sb_secret_...`) → `SUPABASE_SECRET_KEY` (legacy: **service_role** key) — server-only, never expose to the browser. Not currently used by any code path (we go through Prisma directly, not Supabase's PostgREST layer), so it's fine to leave blank for now.
4. Go to **Authentication → Providers** and confirm **Email** is enabled (it is by default). We use magic-link sign-in, no password.
5. Go to **Authentication → URL Configuration** and add `http://127.0.0.1:3000/auth/callback` as a redirect URL (add your production URL too once deployed). Use `127.0.0.1`, not `localhost` — see the note in step 4 about why.

Fill all of the above into `.env` (copy from `.env.example` if starting fresh — `.env` already exists locally and is gitignored).

### 3. Run the first migration + seed the editorial sources

```bash
npx prisma migrate dev --name init
npx prisma db seed
```

This creates all tables and seeds one "Rasa Editorial" source per MVP category with a placeholder pick — replace these with real picks via Prisma Studio (`npx prisma studio`) or re-run the seed script logic from an admin tool once one exists (see PRODUCT_SPEC.md §11 — editorial curation ownership is still an open question).

### 4. Run the app

```bash
npm run dev
```

Visit [http://127.0.0.1:3000](http://127.0.0.1:3000) → redirects to `/login` → enter your email → click the magic link → lands on `/today`.

**Use `127.0.0.1:3000`, not `localhost:3000`, consistently** — Spotify's OAuth flow (§6) only accepts loopback IP literals as redirect URIs now, not `localhost`, and browser cookies are scoped per-origin. If you sign into Rasa via `localhost:3000` and then connect Spotify (which redirects back to `127.0.0.1:3000`), your session cookie won't carry over and you'll appear logged out. Pick one and stick with it — `127.0.0.1:3000` works for everything, `localhost:3000` doesn't work for Spotify connect.

On first login, three default modules (Movies & TV, Podcasts, Music) are created automatically. Go to **Sources** in the nav to follow people/shows/artists, then hit **Generate today's digest** on the Today page (digest generation is manually triggered for now — see below).

### 5. Real Movies/TV and Music/Podcasts data (do this before step 6)

Without these, the app runs in **mock mode** — search and follow return a small fixed catalog so you can test the full flow end-to-end without any of the below.

- **TMDB** (Movies & TV): [themoviedb.org/settings/api](https://www.themoviedb.org/settings/api) → free, instant. Set `TMDB_API_KEY`. Also required for Letterboxd sync (§6) — that's how genres/directors get resolved for taste scoring.
- **Spotify** (Music + Podcasts): [developer.spotify.com/dashboard](https://developer.spotify.com/dashboard) → Create app → set `SPOTIFY_CLIENT_ID` / `SPOTIFY_CLIENT_SECRET`. **Also add a Redirect URI** in the app settings: `http://127.0.0.1:3000/api/integrations/spotify/callback` — required for "Connect Spotify" (§6), even though basic search/follow only needs the client ID/secret. Must be `127.0.0.1`, not `localhost` — Spotify stopped accepting `localhost` redirect URIs on 2025-11-27, only literal loopback IPs work for local HTTP dev now.

Restart `npm run dev` after adding either — the integration layer (`src/lib/integrations/index.ts`) automatically switches from mock to live per category based on which env vars are present.

### 6. Connect Spotify / Letterboxd for real follows + recommendations

From the **Sources** page:

- **Connect Spotify** — real OAuth login (Authorization Code flow, scopes `user-follow-read user-library-read`, separate from the Client Credentials flow used for search). Imports your actual followed artists and saved podcast shows as Follows, and records their genres as taste signal.
- **Connect Letterboxd** — just a username, no login (Letterboxd has no public OAuth API for third-party apps). Pulls your public diary (last 50 rated films) and watchlist via RSS. Diary ratings become taste signal (rated above/below 3★ nudges genre/director affinity up/down); watchlist titles get auto-followed by title, so they surface once their release date is within a week either side of today.

Both re-sync automatically on every `generateDigestForUser` run, not just at connect time.

## Recommendations

`src/lib/taste.ts` is a sparse tag-affinity model — not a trained ML model, since neither Spotify (restricted their recommendation/related-artist endpoints for new apps in late 2024) nor Letterboxd (no public API at all) leave a real recommendation API to lean on, and there's no cross-user dataset yet to train one ourselves. Every signal — Letterboxd ratings, follows, and right-click Interested/Not Interested reactions — nudges a per-user weight on tags like `genre:Science Fiction` or `person:Denis Villeneuve`; `src/lib/recommendations.ts` scores discovery candidates (TMDB `/discover/movie`, Spotify `/browse/new-releases`) against those weights. A candidate only surfaces if it scores strictly positive — a brand-new user with no signal yet gets no algorithmic pick rather than an arbitrary "popular" one dressed up as personalized.

Right-click any item on the Today page for **Interested** / **Not Interested** — the latter also hides that item from future digests immediately.

## Digest generation

`generateDigestForUser` (`src/lib/digest.ts`) does the account re-sync + ingest + rank + cap + snapshot for one user. Ranking reserves at most 1 editorial slot and 1 algorithmic slot per module, and only takes the algorithmic slot if followed-source content would still outnumber editorial+algorithmic combined — see the comment in `pickContentForModule` for the exact rule. Right now generation is triggered manually from the Today page button, or via `POST /api/cron/generate-digest` with header `Authorization: Bearer $CRON_SECRET` (loops every user). Wire that route to a real scheduler (Vercel Cron, Trigger.dev, Inngest — see PRODUCT_SPEC.md §9) once you're ready to make it actually run once a day unattended.

## Project structure

```
prisma/schema.prisma            Data model
prisma/seed.ts                   Seeds the 3 editorial Sources
src/lib/integrations/            TMDB, Spotify (catalog + OAuth), Letterboxd RSS, mock fallback
src/lib/ingest.ts                Pulls new content from integrations into ContentItem
src/lib/letterboxd-sync.ts       Diary/watchlist sync → taste signal + title-follows
src/lib/spotify-sync.ts          Followed-artist/saved-show sync → Follows + taste signal
src/lib/taste.ts                 Tag-affinity scoring engine
src/lib/recommendations.ts       Algorithmic digest picks + "Suggested for you"
src/lib/digest.ts                Ranks + caps content into a DailyDigest snapshot
src/app/(app)/today/             Dashboard (dnd-kit grid) + server actions
src/app/(app)/onboarding/        Search/follow, Connect Spotify/Letterboxd, Suggested for you
src/app/(app)/archive/           Read-only history of past digests
src/app/api/reactions/           Interested / Not Interested
src/app/login, src/app/auth/     Supabase magic-link auth
```
