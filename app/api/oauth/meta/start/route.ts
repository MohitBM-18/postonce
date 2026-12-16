import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { verifyOwnerRequest } from "@/lib/auth";
import { getAdminDb } from "@/lib/firebase-admin";

export async function POST(req: NextRequest) {
  try {
    const owner = await verifyOwnerRequest(req);
    const appId = process.env.META_APP_ID;
    const redirectUri =
      process.env.META_REDIRECT_URI ||
      `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/api/oauth/meta/callback`;

    if (!appId) {
      return NextResponse.json({ error: "META_APP_ID is not configured" }, { status: 500 });
    }

    const state = crypto.randomBytes(24).toString("hex");
    await getAdminDb()
      .collection("secrets")
      .doc(`oauth_state_${state}`)
      .set({
        provider: "meta",
        ownerUid: owner.uid,
        createdAt: Date.now(),
        expiresAt: Date.now() + 10 * 60 * 1000,
      });

    const params = new URLSearchParams({
      client_id: appId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: [
        "pages_show_list",
        "pages_read_engagement",
        "pages_manage_posts",
        "instagram_basic",
        "instagram_content_publish",
      ].join(","),
      state,
    });

    return NextResponse.json({
      authUrl: `https://www.facebook.com/v26.0/dialog/oauth?${params.toString()}`,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to start Meta OAuth";
    const status = msg.startsWith("UNAUTHORIZED") ? 401 : msg.startsWith("FORBIDDEN") ? 403 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
