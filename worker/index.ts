import fs from "node:fs/promises";
import http from "node:http";
import { getAdminDb } from "../lib/firebase-admin";
import { resolveLocalUploadPath } from "../lib/local-storage";
import type { JobDocument, PlatformName } from "../lib/types";
import { addJobMessage, computeOverallStage, updatePlatformState } from "./job-state";
import { notifyJobFinished } from "./notifications";
import { publishToFacebook } from "./publishers/facebook";
import { publishToInstagram } from "./publishers/instagram";
import { publishToYouTube } from "./publishers/youtube";

const PORT = Number(process.env.PORT || 8080);

async function runSinglePlatform(job: JobDocument, platform: PlatformName): Promise<void> {
  const attempts = (job[platform].attempts || 0) + 1;
  await updatePlatformState(job.id, platform, {
    status: "uploading",
    percent: 5,
    message: `Starting ${platform} publish...`,
    error: null,
    canRetry: false,
    attempts,
  });

  const onProgress = async (percent: number, message: string) => {
    await updatePlatformState(job.id, platform, {
      status: percent >= 40 && platform === "instagram" ? "processing" : "uploading",
      percent,
      message,
    });
  };

  try {
    let result: { postUrl: string };
    if (platform === "youtube") {
      result = await publishToYouTube(job, onProgress);
    } else if (platform === "instagram") {
      result = await publishToInstagram(job, onProgress);
    } else {
      result = await publishToFacebook(job, onProgress);
    }

    await updatePlatformState(job.id, platform, {
      status: "published",
      percent: 100,
      message: `Published to ${platform}`,
      error: null,
      canRetry: false,
      postUrl: result.postUrl,
    });
    await addJobMessage(job.id, platform, "success", `Published to ${platform}`, result.postUrl);
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : `Failed to publish to ${platform}`;
    await updatePlatformState(job.id, platform, {
      status: "failed",
      percent: null,
      message: `Failed on ${platform}`,
      error: errorMsg,
      canRetry: true,
    });
    await addJobMessage(job.id, platform, "error", errorMsg);
  }
}

async function processJob(jobId: string, onlyPlatforms?: PlatformName[]): Promise<void> {
  const db = getAdminDb();
  const jobRef = db.collection("jobs").doc(jobId);
  const snap = await jobRef.get();
  if (!snap.exists) {
    console.error(`Job ${jobId} not found`);
    return;
  }

  const job = { id: snap.id, ...(snap.data() as Omit<JobDocument, "id">) };
  await jobRef.update({ stage: "publishing", updatedAt: Date.now() });

  const allPlatforms: PlatformName[] = ["youtube", "instagram", "facebook"];
  const targets = allPlatforms.filter((p) => {
    if (!job[p].enabled) return false;
    if (onlyPlatforms && onlyPlatforms.length > 0) return onlyPlatforms.includes(p);
    return job[p].status !== "published";
  });

  await Promise.all(targets.map((p) => runSinglePlatform(job, p)));

  const updatedSnap = await jobRef.get();
  const updatedJob = { id: updatedSnap.id, ...(updatedSnap.data() as Omit<JobDocument, "id">) };
  const finalStage = computeOverallStage(updatedJob);
  await jobRef.update({ stage: finalStage, updatedAt: Date.now() });

  if (finalStage === "done" || finalStage === "partial" || finalStage === "failed") {
    await notifyJobFinished(jobId, updatedJob, finalStage);
  }
}

async function cleanupExpiredVideos(): Promise<void> {
  try {
    const db = getAdminDb();
    const now = Date.now();
    const snap = await db
      .collection("jobs")
      .where("storage.status", "==", "uploaded")
      .where("deleteAfterAt", "<=", now)
      .limit(20)
      .get();

    for (const docSnap of snap.docs) {
      const data = docSnap.data() as Omit<JobDocument, "id">;
      if (data.stage === "publishing" || data.stage === "queued") continue;
      try {
        await fs.rm(resolveLocalUploadPath(data.storagePath), { force: true });
        await docSnap.ref.update({
          "storage.status": "deleted",
          publicUrl: null,
          updatedAt: Date.now(),
        });
      } catch (err) {
        console.error(`Cleanup failed for job ${docSnap.id}:`, err);
      }
    }
  } catch (err) {
    console.error("Storage cleanup sweep error:", err);
  }
}

const server = http.createServer(async (req, res) => {
  const url = req.url || "/";
  if (req.method === "GET" && url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  const match = url.match(/^\/jobs\/([^/]+)\/run$/);
  if (req.method === "POST" && match) {
    const expectedSecret = process.env.WORKER_SHARED_SECRET;
    if (expectedSecret && req.headers["x-worker-secret"] !== expectedSecret) {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Unauthorized worker secret" }));
      return;
    }

    let bodyStr = "";
    req.on("data", (chunk) => {
      bodyStr += chunk;
    });
    req.on("end", () => {
      let onlyPlatforms: PlatformName[] | undefined;
      try {
        if (bodyStr) {
          const parsed = JSON.parse(bodyStr);
          if (Array.isArray(parsed.platforms)) {
            onlyPlatforms = parsed.platforms;
          }
        }
      } catch {
        // ignore malformed optional body
      }

      const jobId = match[1];
      res.writeHead(202, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ accepted: true, jobId }));

      void processJob(jobId, onlyPlatforms).catch((err) => {
        console.error(`Unhandled worker error for job ${jobId}:`, err);
      });
    });
    return;
  }

  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "Not found" }));
});

server.listen(PORT, () => {
  console.log(`PostOnce worker listening on port ${PORT}`);
  setInterval(() => {
    void cleanupExpiredVideos();
  }, 60 * 60 * 1000);
});
