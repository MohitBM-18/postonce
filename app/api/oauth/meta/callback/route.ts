import { NextRequest, NextResponse } from "next/server";
import { encryptSecret } from "@/lib/crypto";
import { getAdminDb } from "@/lib/firebase-admin";

interface MetaPage {
  id: string;
  name?: string;
  access_token?: string;
  instagram_business_account?: { id: string };
}

export async function GET(req: NextRequest) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const settingsUrl = new URL("/settings", appUrl);

  try {
    const code = req.nextUrl.searchParams.get("code");
    const state = req.nextUrl.searchParams.get("state");
    const error = req.nextUrl.searchParams.get("error");

    if (error) {
      settingsUrl.searchParams.set("error", `Meta OAuth denied: ${error}`);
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

    if (stateData.provider !== "meta" || Date.now() > stateData.expiresAt) {
      settingsUrl.searchParams.set("error", "OAuth state expired");
      return NextResponse.redirect(settingsUrl);
    }

    const appId = process.env.META_APP_ID || "";
    const appSecret = process.env.META_APP_SECRET || "";
    const redirectUri = process.env.META_REDIRECT_URI || `${appUrl}/api/oauth/meta/callback`;

    const tokenParams = new URLSearchParams({
      client_id: appId,
      client_secret: appSecret,
      redirect_uri: redirectUri,
      code,
    });
    const shortRes = await fetch(
      `https://graph.facebook.com/v26.0/oauth/access_token?${tokenParams.toString()}`
    );
    const shortJson = await shortRes.json();
    if (!shortRes.ok || !shortJson.access_token) {
      settingsUrl.searchParams.set(
        "error",
        shortJson.error?.message || "Meta token exchange failed"
      );
      return NextResponse.redirect(settingsUrl);
    }

    // Exchange for long-lived user token
    const longParams = new URLSearchParams({
      grant_type: "fb_exchange_token",
      client_id: appId,
      client_secret: appSecret,
      fb_exchange_token: shortJson.access_token,
    });
    const longRes = await fetch(
      `https://graph.facebook.com/v26.0/oauth/access_token?${longParams.toString()}`
    );
    const longJson = await longRes.json();
    const userAccessToken: string = longJson.access_token || shortJson.access_token;

    // Discover Facebook Page & linked Instagram Business Account
    let pageId = process.env.FACEBOOK_PAGE_ID || null;
    let pageName: string | null = null;
    let pageAccessToken: string | null = null;
    let instagramUserId = process.env.INSTAGRAM_USER_ID || null;

    const pagesRes = await fetch(
      `https://graph.facebook.com/v26.0/me/accounts?fields=id,name,access_token,instagram_business_account&access_token=${encodeURIComponent(
        userAccessToken
      )}`
    );
    if (pagesRes.ok) {
      const pagesJson = await pagesRes.json();
      const pages: MetaPage[] = pagesJson.data || [];
      const chosen = (pageId ? pages.find((p) => p.id === pageId) : null) || pages[0];
      if (chosen) {
        pageId = chosen.id;
        pageName = chosen.name || null;
        pageAccessToken = chosen.access_token || null;
        if (!instagramUserId && chosen.instagram_business_account?.id) {
          instagramUserId = chosen.instagram_business_account.id;
        }
      }
    }

    await db
      .collection("secrets")
      .doc("meta")
      .set({
        provider: "meta",
        ownerUid: stateData.ownerUid,
        userAccessTokenEnc: encryptSecret(userAccessToken),
        pageAccessTokenEnc: pageAccessToken ? encryptSecret(pageAccessToken) : null,
        pageId,
        pageName,
        instagramUserId,
        updatedAt: Date.now(),
      });

    settingsUrl.searchParams.set("connected", "meta");
    return NextResponse.redirect(settingsUrl);
  } catch (err) {
    settingsUrl.searchParams.set(
      "error",
      err instanceof Error ? err.message : "Meta OAuth callback failed"
    );
    return NextResponse.redirect(settingsUrl);
  }
}
