import { decryptSecret } from "../../lib/crypto";
import { getAdminDb } from "../../lib/firebase-admin";
import type { JobDocument } from "../../lib/types";

const GRAPH_BASE = "https://graph.facebook.com/v26.0";

export async function publishToFacebook(
  job: JobDocument,
  onProgress: (percent: number, message: string) => Promise<void>
): Promise<{ postUrl: string }> {
  if (!job.publicUrl) {
    throw new Error("Missing signed publicUrl for Facebook video fetch");
  }

  const snap = await getAdminDb().collection("secrets").doc("meta").get();
  if (!snap.exists) {
    throw new Error("Meta is not connected. Connect it in Settings.");
  }
  const data = snap.data()!;
  const pageId = data.pageId || process.env.FACEBOOK_PAGE_ID;
  if (!pageId) {
    throw new Error("Facebook Page ID is not configured in Settings.");
  }
  const tokenEnc = data.pageAccessTokenEnc || data.userAccessTokenEnc;
  if (!tokenEnc) {
    throw new Error("Missing Facebook Page access token. Reconnect Meta in Settings.");
  }
  const accessToken = decryptSecret(tokenEnc);

  await onProgress(30, "Uploading video to Facebook Page...");
  const res = await fetch(`${GRAPH_BASE}/${pageId}/videos`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      file_url: job.publicUrl,
      title: job.title || job.caption.slice(0, 90),
      description: job.caption,
      access_token: accessToken,
    }),
  });
  const json = await res.json();
  if (!res.ok || !json.id) {
    throw new Error(json.error?.message || "Failed to publish video to Facebook Page");
  }

  await onProgress(100, "Published to Facebook");
  return { postUrl: `https://www.facebook.com/${json.id}` };
}
