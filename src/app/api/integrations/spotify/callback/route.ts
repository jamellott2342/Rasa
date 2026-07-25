import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getOrCreateCurrentUser } from "@/lib/current-user";
import { exchangeCodeForToken, getSpotifyProfile, getSpotifyRedirectUri } from "@/lib/integrations/spotify-oauth";
import { syncSpotifyAccount } from "@/lib/spotify-sync";

const STATE_COOKIE = "spotify_oauth_state";

export async function GET(request: NextRequest) {
  const user = await getOrCreateCurrentUser();
  if (!user) return NextResponse.redirect(new URL("/login", request.url));

  const onboardingUrl = new URL("/onboarding", request.url);
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const expectedState = request.cookies.get(STATE_COOKIE)?.value;

  if (!code || !state || !expectedState || state !== expectedState) {
    onboardingUrl.searchParams.set("spotify_error", "state_mismatch");
    return NextResponse.redirect(onboardingUrl);
  }

  try {
    const token = await exchangeCodeForToken(code, getSpotifyRedirectUri());
    const profile = await getSpotifyProfile(token.access_token);

    if (!token.refresh_token) {
      throw new Error("Spotify did not return a refresh token");
    }

    await prisma.spotifyAccount.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        spotifyUserId: profile.id,
        accessToken: token.access_token,
        refreshToken: token.refresh_token,
        expiresAt: new Date(Date.now() + token.expires_in * 1000),
      },
      update: {
        spotifyUserId: profile.id,
        accessToken: token.access_token,
        refreshToken: token.refresh_token,
        expiresAt: new Date(Date.now() + token.expires_in * 1000),
      },
    });

    await syncSpotifyAccount(user.id);
    onboardingUrl.searchParams.set("spotify_connected", "1");
  } catch (err) {
    console.error("Spotify OAuth callback failed", err);
    onboardingUrl.searchParams.set("spotify_error", "connect_failed");
  }

  const response = NextResponse.redirect(onboardingUrl);
  response.cookies.delete(STATE_COOKIE);
  return response;
}
