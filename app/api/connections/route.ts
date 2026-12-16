import { NextRequest, NextResponse } from "next/server";
import { verifyOwnerRequest } from "@/lib/auth";
import { getAdminDb } from "@/lib/firebase-admin";

export async function GET(req: NextRequest) {
  try {
    await verifyOwnerRequest(req);
    const db = getAdminDb();
    const [ytSnap, metaSnap] = await Promise.all([
      db.collection("secrets").doc("youtube").get(),
      db.collection("secrets").doc("meta").get(),
    ]);

    const ytData = ytSnap.exists ? ytSnap.data() : null;
    const metaData = metaSnap.exists ? metaSnap.data() : null;

    return NextResponse.json({
      youtube: {
        connected: Boolean(ytData?.accessTokenEnc),
        channelId: ytData?.channelId || null,
        channelTitle: ytData?.channelTitle || null,
        updatedAt: ytData?.updatedAt || null,
      },
      meta: {
        connected: Boolean(metaData?.userAccessTokenEnc || metaData?.pageAccessTokenEnc),
        pageId: metaData?.pageId || process.env.FACEBOOK_PAGE_ID || null,
        pageName: metaData?.pageName || null,
        instagramUserId: metaData?.instagramUserId || process.env.INSTAGRAM_USER_ID || null,
        updatedAt: metaData?.updatedAt || null,
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to load connections";
    const status = msg.startsWith("UNAUTHORIZED") ? 401 : msg.startsWith("FORBIDDEN") ? 403 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    await verifyOwnerRequest(req);
    const body = await req.json();
    const pageId = typeof body.pageId === "string" ? body.pageId.trim() || null : undefined;
    const instagramUserId =
      typeof body.instagramUserId === "string" ? body.instagramUserId.trim() || null : undefined;

    const updates: Record<string, unknown> = { updatedAt: Date.now() };
    if (pageId !== undefined) updates.pageId = pageId;
    if (instagramUserId !== undefined) updates.instagramUserId = instagramUserId;

    await getAdminDb().collection("secrets").doc("meta").set(updates, { merge: true });
    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to update Meta IDs";
    const status = msg.startsWith("UNAUTHORIZED") ? 401 : msg.startsWith("FORBIDDEN") ? 403 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    await verifyOwnerRequest(req);
    const provider = req.nextUrl.searchParams.get("provider");
    if (provider !== "youtube" && provider !== "meta") {
      return NextResponse.json({ error: "Invalid provider" }, { status: 400 });
    }
    await getAdminDb().collection("secrets").doc(provider).delete();
    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to disconnect";
    const status = msg.startsWith("UNAUTHORIZED") ? 401 : msg.startsWith("FORBIDDEN") ? 403 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
