import { NextRequest, NextResponse } from "next/server";
import { encryptSecret } from "@/lib/crypto";
import { getAdminDb } from "@/lib/firebase-admin";

export async function GET(req: NextRequest) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const settingsUrl = new URL("/settings", appUrl);

  try {
    const code = req.nextUrl.searchParams.get("code");
    const state = req.nextUrl.searchParams.get("state");
    const error = req.nextUrl.searchParams.get("error");

    if (error) {
      settingsUrl.searchParams.set("error", `YouTube OAuth denied: ${error}`);
      return NextResponse.redirect(settingsUrl);
    }
    if (!code || !state) {
      settingsUrl.searchParams.set("error", "Missing OAuth code or state");
      return NextResponse.redirect(settingsUrl);
    }

    const db = getAdminDb();
    const stateRef = db.collection("secrets").doc(`oauth_state_${state}`);
    const stateSnap = await stateRef.get();
    if (!stateSnap.exists) {
      settingsUrl.searchParams.set("error", "Invalid or expired OAuth state");
      return NextResponse.redirect(settingsUrl);
    }
    const stateData = stateSnap.data()!;
    await stateRef.delete();

    if (stateData.provider !== "youtube" || Date.now() > stateData.expiresAt) {
      settingsUrl.searchParams.set("error", "OAuth state expired");
      return NextResponse.redirect(settingsUrl);
    }

    const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID || "";
    const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET || "";
    const redirectUri =
      process.env.GOOGLE_OAUTH_REDIRECT_URI || `${appUrl}/api/oauth/youtube/callback`;

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });

    const tokenJson = await tokenRes.json();
    if (!tokenRes.ok || !tokenJson.access_token) {
      settingsUrl.searchParams.set(
        "error",
        tokenJson.error_description || tokenJson.error || "Token exchange failed"
      );
      return NextResponse.redirect(settingsUrl);
    }

    let channelTitle = "Connected Channel";
    let channelId: string | null = null;
    try {
      const chRes = await fetch(
        "https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true",
        { headers: { Authorization: `Bearer ${tokenJson.access_token}` } }
      );
      if (chRes.ok) {
        const chJson = await chRes.json();
        const first = chJson.items?.[0];
        if (first) {
          channelId = first.id || null;
          channelTitle = first.snippet?.title || channelTitle;
        }
      }
    } catch {
      // Non-fatal; channel metadata is optional
    }

    const existing = await db.collection("secrets").doc("youtube").get();
    const existingRefresh = existing.exists ? existing.data()?.refreshTokenEnc : null;

    await db
      .collection("secrets")
      .doc("youtube")
      .set({
        provider: "youtube",
        ownerUid: stateData.ownerUid,
        accessTokenEnc: encryptSecret(tokenJson.access_token),
        refreshTokenEnc: tokenJson.refresh_token
          ? encryptSecret(tokenJson.refresh_token)
          : existingRefresh,
        expiresAt: Date.now() + (Number(tokenJson.expires_in) || 3600) * 1000,
        channelId,
        channelTitle,
        updatedAt: Date.now(),
      });

    settingsUrl.searchParams.set("connected", "youtube");
    return NextResponse.redirect(settingsUrl);
  } catch (err) {
    settingsUrl.searchParams.set(
      "error",
      err instanceof Error ? err.message : "YouTube OAuth callback failed"
    );
    return NextResponse.redirect(settingsUrl);
  }
}
