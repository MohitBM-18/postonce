import { getAdminDb } from "../lib/firebase-admin";
import type { JobDocument, JobStage, PlatformJobState, PlatformName } from "../lib/types";

export function computeOverallStage(job: Pick<JobDocument, "youtube" | "instagram" | "facebook">): JobStage {
  const states: PlatformJobState[] = [job.youtube, job.instagram, job.facebook].filter(
    (s) => s.enabled
  );
  if (states.length === 0) return "done";

  const anyActive = states.some(
    (s) => s.status === "pending" || s.status === "uploading" || s.status === "processing"
  );
  if (anyActive) return "publishing";

  const publishedCount = states.filter((s) => s.status === "published").length;
  const failedCount = states.filter((s) => s.status === "failed").length;

  if (publishedCount === states.length) return "done";
  if (failedCount === states.length) return "failed";
  return "partial";
}

export async function updatePlatformState(
  jobId: string,
  platform: PlatformName,
  patch: Partial<PlatformJobState>
): Promise<void> {
  const db = getAdminDb();
  const updates: Record<string, unknown> = { updatedAt: Date.now() };
  for (const [k, v] of Object.entries(patch)) {
    updates[`${platform}.${k}`] = v;
  }
  await db.collection("jobs").doc(jobId).update(updates);
}

export async function addJobMessage(
  jobId: string,
  platform: "system" | PlatformName,
  level: "info" | "success" | "warning" | "error",
  text: string,
  postUrl?: string
): Promise<void> {
  const db = getAdminDb();
  const payload: Record<string, unknown> = {
    createdAt: Date.now(),
    platform,
    level,
    text,
  };
  if (postUrl) payload.postUrl = postUrl;
  await db.collection("jobs").doc(jobId).collection("messages").add(payload);
}
