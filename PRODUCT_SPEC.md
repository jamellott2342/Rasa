# Rasa — Daily Curated Homepage

A single, calm, once-a-day homepage that pulls together everything new and worth your attention — movies/TV, documentaries, books, podcasts, music, news, Substacks/newsletters, blogs, YouTube, and live events/concerts near you — into a small, modular grid instead of an infinite scroll.

## 1. Problem Statement

The internet defaults to infinite feeds optimized for engagement, not for finishing. Users who deliberately follow many sources (podcasts, newsletters, artists, shows, books) have no single place to see "what's new today" without opening 8 apps or scrolling a feed that never ends. Rasa is a homepage, not a feed: it refreshes once a day, shows a bounded number of items per category, and then stops.

## 2. Core Principles

- **Daily, not real-time.** The page updates once per day (per user, based on their timezone). No live refresh, no infinite scroll, no "new since you last checked" badge chase.
- **Bounded, not infinite.** Every module has a hard cap (e.g., 3–5 podcast episodes, 2 albums, 1–2 movies). If more qualifies than fits, it's ranked and trimmed — never just piled on.
- **Modular rectangles.** The page is a grid of self-contained widgets ("modules"), one per category. Users control which modules exist and how they're arranged.
- **Yours, but not only yours.** Content is primarily drawn from sources the user explicitly follows, supplemented by a light editorial/algorithmic layer so the page doesn't turn into an echo chamber.
- **Finishable.** A user should be able to read the entire page in a few minutes and feel "caught up," not behind.

## 3. Content Categories (v1)

| Category | Example module content |
|---|---|
| Movies & TV | New releases/premieres from watchlisted titles, franchises, or followed people (directors/actors) |
| Documentaries | New documentary releases/premieres, filtered from the same release data as Movies & TV but surfaced as its own module |
| Books | New releases from followed authors/series, plus curated "notable releases this week" |
| Podcasts | New episodes from followed shows |
| Music | New albums/singles from followed artists |
| News | Top stories from followed publications/topics |
| Substacks & Newsletters | New posts from followed writers |
| Blogs | New posts from followed independent blogs/personal sites (RSS-based, distinct from Substack) |
| YouTube | New videos from followed channels |
| Live Events & Concerts | New/upcoming shows near the user from followed artists, or notable events nearby regardless of follow status |

Designed to be extensible — further additions (e.g., video games, webcomics) can use the same module pattern later if desired, though they're intentionally out of scope for now.

## 4. Curation Model: Hybrid

Each module's content comes from three layers, blended and ranked, then capped:

1. **Followed sources (primary, ~majority of slots).** Content from things the user explicitly follows — an artist, a podcast, a newsletter, an author, a publication.
2. **Editorial layer (small, fixed allotment, e.g. 1 slot/module).** A human- or rules-curated "notable today" pick, sourced from an internal curation list/admin tool. Same-ish across users, gives everyone a shared reference point and surfaces things outside their bubble.
3. **Light algorithmic layer (small, optional).** Recommendations based on the user's taste graph (what they follow + engage with), used to fill remaining slots or suggest new follows — never the majority of the module.

Ranking within a module (when more qualifies than the cap allows) considers: recency, source priority (explicit follow > algorithmic), and a simple relevance/popularity score. No engagement-optimized ranking (no "trending because everyone's clicking").

## 5. Sourcing & Integrations (per category, hybrid: API where good ones exist, manual/RSS fallback otherwise)

| Category | Preferred integration | Fallback / manual |
|---|---|---|
| Movies & TV | TMDB API (metadata, release dates, watchlists); Trakt API (watchlist/follow sync) | Manual "track this title/person" |
| Documentaries | Same TMDB/Trakt integration as Movies & TV, filtered to the Documentary genre; can also filter by followed people/studios known for documentary work | Manual "track this title/person" |
| Books | Google Books API / Open Library API for metadata; note: Goodreads API has been deprecated/closed to new keys since 2020, so it is **not** a reliable integration target — plan around Google Books/Open Library, and revisit Hardcover's API as it matures | Manual "track this author/series" |
| Podcasts | Spotify Web API (`/me/shows` for followed shows, `/shows/{id}/episodes` for new episodes) — reuses the same Spotify OAuth connection as Music, so one account link powers both modules; covers most major podcasts but not every show (e.g. some Apple-exclusive shows) | Podcast Index API or Listen Notes API (RSS-backed, full catalog coverage) for shows not on Spotify; or user pastes a podcast RSS feed URL directly |
| Music | Spotify Web API (new releases, following artists) — note some discovery endpoints (e.g. related-artists, some recommendation endpoints) were restricted in late 2024, so lean on new-release + follow endpoints, not recommendations; MusicBrainz as an open fallback | Manual "track this artist" |
| News | NewsAPI or publisher RSS feeds | User adds a publication's RSS feed |
| Substacks & Newsletters | RSS (every Substack publishes `/feed`) | User pastes any newsletter's RSS/Atom URL |
| Blogs | RSS/Atom (auto-discovered from a site URL where possible) | User pastes a blog's RSS/Atom URL directly — this category is manual/RSS-first by nature, no unified "blog API" exists |
| YouTube | YouTube Data API v3 (subscriptions, `search`/`playlistItems` for new uploads) | Per-channel RSS feed (`youtube.com/feeds/videos.xml?channel_id=...`) needs no API key/quota, useful as a low-cost fallback |
| Live Events & Concerts | Bandsintown API or Ticketmaster Discovery API for artist tour dates near a location; note Songkick closed its public API to new developers, so avoid depending on it | Manual "track this artist for events" plus a user-set location; user can also manually add a specific event/venue |

Because API terms of service change, treat this table as a starting point to re-verify before integration work begins, not a locked commitment.

## 6. Product Experience

### 6.1 Onboarding
1. Create account.
2. Pick starter categories (can change anytime).
3. For each category, connect an account (Spotify, TMDB/Trakt, etc.) and/or manually add sources (paste RSS, search & follow an artist/author/show).
4. Land on an empty-but-primed "Today" page; first real digest generates at the next scheduled run.

### 6.2 The Daily Page
- A grid of module rectangles, one per category the user has enabled.
- Each module shows a capped list (configurable cap per module, default 3–5) with title, thumbnail, source, and one-line context ("new episode," "new album," "premieres today").
- Clicking an item deep-links out to the actual content (Spotify, the article, etc.) — Rasa is a discovery layer, not a player/reader.
- A subtle "editorial pick" tag distinguishes the curated slot from followed-source items.
- Page is generated once per day per user (at a user-configurable local time, e.g. 6am) and stays static until the next day — no pull-to-refresh surprises.

### 6.3 Customization — Fully Customizable Dashboard
- Users can add/remove module rectangles from a library of category modules.
- Modules can be resized (e.g., 1x1 vs 2x1) and freely reordered via drag-and-drop.
- Per-module settings: item cap, source mix (e.g., "no editorial picks in this module," "more algorithmic discovery in Music").
- Layout persists per user; a "reset to default layout" option exists for new/overwhelmed users.

### 6.4 History / Archive
- Because the page overwrites daily, a lightweight "Archive" view lets users scroll back through past days' digests (read-only, chronological) — preserves the "doesn't overwhelm today" property while not losing anything.

## 7. Data Model (core entities)

- **User** — auth identity, timezone, location (city/lat-lon, needed for Live Events & Concerts), digest generation time, layout preferences.
- **Source** — a followable thing (artist, show, author, publication, podcast, newsletter, YouTube channel, blog); has a `category`, external IDs (TMDB ID, Spotify artist ID, YouTube channel ID, RSS URL, etc.).
- **Follow** — join of User ↔ Source.
- **ContentItem** — a discrete piece of new content (an episode, album, article, release, video, or event) tied to a Source, with `published_at`, dedup key, and metadata; event items additionally carry `venue`, `event_date`, and `location` fields.
- **Module** — a User's instance of a category widget: position, size, cap, source-mix settings.
- **DailyDigest** — generated per User per day: a snapshot of which ContentItems were shown in which Module, for the Archive view.
- **CurationPick** — admin/editorial entries feeding the editorial layer, scoped by category and date.

## 8. Ingestion & Digest Generation Pipeline

1. **Ingestion (continuous/scheduled per source type):** background workers poll each integration (APIs on their own cadence, RSS feeds periodically) and normalize results into `ContentItem`s, deduped by external ID/URL.
2. **Freshness window:** a ContentItem is "new" if `published_at` falls within the last digest cycle (typically 24h, configurable per category since e.g. movie releases vs. news have different cadences). Live Events & Concerts use a different rule: "new" means newly announced *or* newly falling inside a rolling look-ahead window (e.g. next 60 days), filtered by distance from the user's saved location rather than by publish time alone.
3. **Digest generation (once daily per user, at their local scheduled time):** for each of the user's Modules, gather candidate ContentItems from (a) followed Sources, (b) that day's CurationPicks for the category, (c) algorithmic candidates; rank; apply the module's cap; write a DailyDigest snapshot.
4. **Serve:** the Today page reads the latest DailyDigest snapshot — it does not query live at page-load time, keeping the "static until tomorrow" guarantee and keeping page loads fast.

## 9. Recommended Tech Stack

| Layer | Recommendation | Why |
|---|---|---|
| Frontend | Next.js (React) + TypeScript + Tailwind CSS | Server-rendered pages for a fast daily "Today" view; one codebase for marketing + app |
| Drag-and-drop dashboard | `dnd-kit` | Actively maintained, accessible, works well for a resizable widget grid |
| Backend/API | Next.js API routes or a small dedicated Node/TypeScript service (tRPC or REST) | Keeps stack unified; tRPC gives end-to-end type safety with the frontend |
| Database | PostgreSQL (via Supabase or Neon) | Relational model fits Users/Sources/ContentItems/Follows well; Supabase also bundles auth + storage |
| Auth | Supabase Auth or Clerk | Handles OAuth (Spotify, Google, etc.) needed for integrations anyway |
| Background jobs / scheduling | A managed queue/scheduler such as Trigger.dev or Inngest (or self-hosted BullMQ + Redis) | Ingestion polling and once-daily digest generation are exactly the recurring/scheduled-job pattern these tools are built for |
| Hosting | Vercel (frontend/API) + Supabase/Neon (DB) + Trigger.dev/Inngest (jobs) | Low-ops, scales from solo project to real product without a rewrite |
| External integrations | TMDB, Trakt, Spotify Web API, Podcast Index/Listen Notes, Google Books/Open Library, NewsAPI, generic RSS parser (e.g. `rss-parser`) | See §5 |

This stack is chosen to minimize infrastructure work for a solo/small-team build while still being a credible foundation for a real multi-user product later.

## 10. MVP Scope

Given the fully-customizable-dashboard decision, the MVP can still be trimmed on *content*, not *interaction model*:

- **In scope for MVP:** 3 categories to start (suggest Movies/TV, Podcasts, Music — best API support), full drag/resize/reorder dashboard, manual + one API integration per category, once-daily generation, basic Archive view, no algorithmic layer yet (editorial + followed-sources only).
- **Fast-follow:** remaining low-complexity categories (Books, News, Substacks, Blogs, YouTube, Documentaries — Documentaries in particular is cheap once Movies/TV ships, since it reuses the same TMDB integration with a genre filter).
- **Later:** Live Events & Concerts (requires user location capture, a new third-party events API, and a distance-based freshness rule not shared by any other category — meaningfully more setup than the rest), algorithmic layer, richer per-module settings (source mix sliders), social features (see what friends are following), notifications/reminders (currently explicitly out of scope per delivery decision — web page only, no email).

## 11. Open Questions / Assumptions (flag before building)

- **Monetization** is intentionally left TBD per your input — worth revisiting once there's real usage data, but doesn't block MVP build.
- Assumed the digest generates at a **user-set local time** (default 6am) rather than a fixed global time — confirm this is desired vs. a single fixed time for everyone.
- Assumed **deep-linking out** to the source platform (Spotify, article, etc.) rather than Rasa hosting/playing content itself — confirm this matches your vision.
- Per-module item caps default to **3–5**, adjustable per user — confirm defaults per category (e.g., is 1 movie/day right, or should that flex more than podcasts?).
- Editorial layer requires **some curation process** (a person, a team, or a rules engine pulling from "best of" lists) — this needs an owner/process defined before it can ship, even at small scale.
- Archive view is assumed **read-only chronological scroll**; no search/filter specified yet — flag if that's needed for MVP.
- **Live Events & Concerts needs a location source** — assumed a user-entered city (simplest, privacy-friendly, works for "near me" without browser permissions) rather than live browser geolocation; confirm that's acceptable or if precise geolocation is preferred.
