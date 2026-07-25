import { NextRequest, NextResponse } from "next/server";
import { getOrCreateCurrentUser } from "@/lib/current-user";
import { buildAuthorizeUrl, getSpotifyRedirectUri } from "@/lib/integrations/spotify-oauth";
import { isSpotifyConfigured } from "@/lib/integrations/spotify";

const STATE_COOKIE = "spotify_oauth_state";

export async function GET(request: NextRequest) {
  const user = await getOrCreateCurrentUser();
  if (!user) return NextResponse.redirect(new URL("/login", request.url));

  if (!isSpotifyConfigured()) {
    const onboardingUrl = new URL("/onboarding", request.url);
    onboardingUrl.searchParams.set("spotify_error", "not_configured");
    return NextResponse.redirect(onboardingUrl);
  }

  const state = crypto.randomUUID();
  const redirectUri = getSpotifyRedirectUri();

  const response = NextResponse.redirect(buildAuthorizeUrl(redirectUri, state));
  response.cookies.set(STATE_COOKIE, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    maxAge: 600,
    path: "/",
  });
  return response;
}
