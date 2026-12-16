import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { verifyOwnerRequest } from "@/lib/auth";
import { getAdminDb } from "@/lib/firebase-admin";

export async function POST(req: NextRequest) {
  try {
    const owner = await verifyOwnerRequest(req);
    const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
    const redirectUri =
      process.env.GOOGLE_OAUTH_REDIRECT_URI ||
      `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/api/oauth/youtube/callback`;

    if (!clientId) {
      return NextResponse.json(
        { error: "GOOGLE_OAUTH_CLIENT_ID is not configured" },
        { status: 500 }
      );
    }

    const state = crypto.randomBytes(24).toString("hex");
    await getAdminDb()
      .collection("secrets")
      .doc(`oauth_state_${state}`)
      .set({
        provider: "youtube",
        ownerUid: owner.uid,
        createdAt: Date.now(),
        expiresAt: Date.now() + 10 * 60 * 1000,
      });

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: [
        "https://www.googleapis.com/auth/youtube.upload",
        "https://www.googleapis.com/auth/youtube.readonly",
      ].join(" "),
      access_type: "offline",
      prompt: "consent",
      state,
    });

    return NextResponse.json({
      authUrl: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to start YouTube OAuth";
    const status = msg.startsWith("UNAUTHORIZED") ? 401 : msg.startsWith("FORBIDDEN") ? 403 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
