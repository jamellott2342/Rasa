// Authorization Code flow ("Connect Spotify") — separate from the Client Credentials
// flow in spotify.ts, which only reads the public catalog. This flow reads the
// signed-in user's own library: their followed artists and saved podcast shows.

const ACCOUNTS_BASE = "https://accounts.spotify.com";
const API_BASE = "https://api.spotify.com/v1";

export const SPOTIFY_OAUTH_SCOPES = "user-follow-read user-library-read";

// Spotify stopped accepting `localhost` as a redirect URI on 2025-11-27 — only
// literal loopback IPs (127.0.0.1) work for local HTTP dev now. We deliberately
// don't derive this from the incoming request's host header (which would still
// say "localhost" if that's how you're browsing) — it must match whatever's
// registered in the Spotify app dashboard exactly, so it's config, not inferred.
export function getSpotifyRedirectUri(): string {
  const appUrl = process.env.APP_URL ?? "http://127.0.0.1:3000";
  return new URL("/api/integrations/spotify/callback", appUrl).toString();
}

function credentials() {
  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error("SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET not configured");
  }
  return { clientId, clientSecret };
}

export function buildAuthorizeUrl(redirectUri: string, state: string) {
  const { clientId } = credentials();
  const url = new URL(`${ACCOUNTS_BASE}/authorize`);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("scope", SPOTIFY_OAUTH_SCOPES);
  url.searchParams.set("state", state);
  return url.toString();
}

type TokenResponse = {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  scope: string;
};

async function tokenRequest(body: Record<string, string>): Promise<TokenResponse> {
  const { clientId, clientSecret } = credentials();
  const res = await fetch(`${ACCOUNTS_BASE}/api/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
    },
    body: new URLSearchParams(body).toString(),
  });
  if (!res.ok) {
    throw new Error(`Spotify token request failed: ${res.status} ${await res.text()}`);
  }
  return res.json();
}

export async function exchangeCodeForToken(code: string, redirectUri: string) {
  return tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirectUri });
}

export async function refreshUserToken(refreshToken: string) {
  return tokenRequest({ grant_type: "refresh_token", refresh_token: refreshToken });
}

async function userFetch<T>(accessToken: string, path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(`Spotify user request failed: ${res.status} ${await res.text()}`);
  }
  return res.json();
}

export async function getSpotifyProfile(accessToken: string) {
  return userFetch<{ id: string; display_name?: string }>(accessToken, "/me");
}

export async function getFollowedArtists(accessToken: string) {
  const artists: { id: string; name: string; images?: { url: string }[] }[] = [];
  let after: string | undefined;

  do {
    const query = new URLSearchParams({ type: "artist", limit: "50" });
    if (after) query.set("after", after);
    const data = await userFetch<{
      artists: {
        items: { id: string; name: string; images?: { url: string }[] }[];
        cursors: { after?: string };
      };
    }>(accessToken, `/me/following?${query.toString()}`);

    artists.push(...data.artists.items);
    after = data.artists.cursors?.after;
  } while (after);

  return artists;
}

export async function getSavedShows(accessToken: string) {
  const shows: { id: string; name: string; images?: { url: string }[] }[] = [];
  let offset = 0;
  const limit = 50;

  while (true) {
    const data = await userFetch<{
      items: { show: { id: string; name: string; images?: { url: string }[] } }[];
      next: string | null;
    }>(accessToken, `/me/shows?limit=${limit}&offset=${offset}`);

    shows.push(...data.items.map((i) => i.show));
    if (!data.next) break;
    offset += limit;
  }

  return shows;
}
