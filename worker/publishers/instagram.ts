import { decryptSecret } from "../../lib/crypto";
import { getAdminDb } from "../../lib/firebase-admin";
import type { JobDocument } from "../../lib/types";

const GRAPH_BASE = "https://graph.facebook.com/v26.0";

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function publishToInstagram(
  job: JobDocument,
  onProgress: (percent: number, message: string) => Promise<void>
): Promise<{ postUrl: string }> {
  if (!job.publicUrl) {
    throw new Error("Missing signed publicUrl for Instagram video fetch");
  }

  const snap = await getAdminDb().collection("secrets").doc("meta").get();
  if (!snap.exists) {
    throw new Error("Meta is not connected. Connect it in Settings.");
  }
  const data = snap.data()!;
  const igUserId = data.instagramUserId || process.env.INSTAGRAM_USER_ID;
  if (!igUserId) {
    throw new Error("Instagram Business User ID is not configured in Settings.");
  }
  const accessToken = decryptSecret(data.userAccessTokenEnc || data.pageAccessTokenEnc);

  await onProgress(15, "Creating Instagram Reels container...");
  const createRes = await fetch(`${GRAPH_BASE}/${igUserId}/media`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      media_type: "REELS",
      video_url: job.publicUrl,
      caption: job.caption,
      access_token: accessToken,
    }),
  });
  const createJson = await createRes.json();
  if (!createRes.ok || !createJson.id) {
    throw new Error(createJson.error?.message || "Failed to create Instagram media container");
  }

  const containerId: string = createJson.id;
  await onProgress(40, "Instagram is processing video...");

  // Poll container status up to ~5 minutes (60 * 5s)
  let finished = false;
  for (let i = 0; i < 60; i++) {
    await sleep(5000);
    const statusRes = await fetch(
      `${GRAPH_BASE}/${containerId}?fields=status_code,status&access_token=${encodeURIComponent(
        accessToken
      )}`
    );
    const statusJson = await statusRes.json();
    const code = statusJson.status_code;
    if (code === "FINISHED") {
      finished = true;
      break;
    }
    if (code === "ERROR" || code === "EXPIRED") {
      throw new Error(`Instagram processing failed: ${statusJson.status || code}`);
    }
    const pct = Math.min(85, 40 + Math.round((i / 60) * 45));
    await onProgress(pct, `Instagram processing (${code || "IN_PROGRESS"})...`);
  }

  if (!finished) {
    throw new Error("Timed out waiting for Instagram to process the video");
  }

  await onProgress(90, "Publishing Instagram Reel...");
  const pubRes = await fetch(`${GRAPH_BASE}/${igUserId}/media_publish`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      creation_id: containerId,
      access_token: accessToken,
    }),
  });
  const pubJson = await pubRes.json();
  if (!pubRes.ok || !pubJson.id) {
    throw new Error(pubJson.error?.message || "Failed to publish Instagram Reel");
  }

  let postUrl = "https://www.instagram.com/";
  try {
    const linkRes = await fetch(
      `${GRAPH_BASE}/${pubJson.id}?fields=permalink&access_token=${encodeURIComponent(accessToken)}`
    );
    const linkJson = await linkRes.json();
    if (linkJson.permalink) postUrl = linkJson.permalink;
  } catch {
    // Non-fatal
  }

  await onProgress(100, "Published to Instagram");
  return { postUrl };
}
