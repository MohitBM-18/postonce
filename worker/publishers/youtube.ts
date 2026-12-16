import fs from "node:fs/promises";
import { decryptSecret, encryptSecret } from "../../lib/crypto";
import { getAdminDb } from "../../lib/firebase-admin";
import { resolveLocalUploadPath } from "../../lib/local-storage";
import type { JobDocument } from "../../lib/types";
import { buildYouTubeTitle } from "../../lib/youtube-title";

const CHUNK_SIZE = 8 * 1024 * 1024; // 8 MB (must be multiple of 256 KB for YouTube resumable)

async function getValidYouTubeAccessToken(): Promise<string> {
  const db = getAdminDb();
  const snap = await db.collection("secrets").doc("youtube").get();
  if (!snap.exists) {
    throw new Error("YouTube is not connected. Connect it in Settings.");
  }
  const data = snap.data()!;
  const accessToken = decryptSecret(data.accessTokenEnc);
  const expiresAt = Number(data.expiresAt || 0);

  if (Date.now() < expiresAt - 60_000) {
    return accessToken;
  }

  if (!data.refreshTokenEnc) {
    throw new Error("YouTube token expired and no refresh token is stored. Reconnect in Settings.");
  }

  const refreshToken = decryptSecret(data.refreshTokenEnc);
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_OAUTH_CLIENT_ID || "",
      client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET || "",
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const json = await res.json();
  if (!res.ok || !json.access_token) {
    throw new Error(json.error_description || json.error || "Failed to refresh YouTube token");
  }

  await db
    .collection("secrets")
    .doc("youtube")
    .update({
      accessTokenEnc: encryptSecret(json.access_token),
      expiresAt: Date.now() + (Number(json.expires_in) || 3600) * 1000,
      updatedAt: Date.now(),
    });

  return json.access_token as string;
}

export async function publishToYouTube(
  job: JobDocument,
  onProgress: (percent: number, message: string) => Promise<void>
): Promise<{ postUrl: string }> {
  const accessToken = await getValidYouTubeAccessToken();
  await onProgress(5, "Starting YouTube resumable upload...");

  const initRes = await fetch(
    "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Length": String(job.fileSizeBytes),
        "X-Upload-Content-Type": job.mimeType || "video/mp4",
      },
      body: JSON.stringify({
        snippet: {
          title: buildYouTubeTitle(job.caption, job.title),
          description: job.caption,
        },
        status: {
          privacyStatus: job.privacy || "private",
        },
      }),
    }
  );

  if (!initRes.ok) {
    const errText = await initRes.text();
    throw new Error(`YouTube upload init failed (${initRes.status}): ${errText}`);
  }

  const uploadUrl = initRes.headers.get("location");
  if (!uploadUrl) {
    throw new Error("YouTube did not return a resumable upload Location header");
  }

  const fullPath = resolveLocalUploadPath(job.storagePath);
  const handle = await fs.open(fullPath, "r");
  const stat = await handle.stat();
  const totalSize = stat.size;

  let offset = 0;
  let videoId: string | null = null;

  try {
    while (offset < totalSize) {
      const length = Math.min(CHUNK_SIZE, totalSize - offset);
      const buf = Buffer.alloc(length);
      await handle.read(buf, 0, length, offset);
      const end = offset + length - 1;

      const putRes = await fetch(uploadUrl, {
        method: "PUT",
        headers: {
          "Content-Length": String(length),
          "Content-Range": `bytes ${offset}-${end}/${totalSize}`,
          "Content-Type": job.mimeType || "video/mp4",
        },
        body: new Uint8Array(buf),
      });

      if (putRes.status === 308) {
        offset = end + 1;
        const pct = Math.min(95, Math.round((offset / totalSize) * 100));
        await onProgress(pct, `Uploading to YouTube (${pct}%)...`);
        continue;
      }

      if (!putRes.ok) {
        const errText = await putRes.text();
        throw new Error(`YouTube chunk upload failed (${putRes.status}): ${errText}`);
      }

      const doneJson = await putRes.json();
      videoId = doneJson.id || null;
      break;
    }
  } finally {
    await handle.close();
  }

  if (!videoId) {
    throw new Error("YouTube upload finished without returning a video ID");
  }

  await onProgress(100, "Published to YouTube");
  return { postUrl: `https://www.youtube.com/watch?v=${videoId}` };
}
