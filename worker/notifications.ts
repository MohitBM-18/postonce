import { Resend } from "resend";
import { getAdminDb } from "../lib/firebase-admin";
import type { JobDocument, JobStage } from "../lib/types";

export async function notifyJobFinished(jobId: string, job: JobDocument, stage: JobStage) {
  const db = getAdminDb();
  const now = Date.now();
  const level = stage === "done" ? "success" : stage === "partial" ? "warning" : "error";
  const title =
    stage === "done"
      ? `Published: ${job.title}`
      : stage === "partial"
        ? `Partially published: ${job.title}`
        : `Publish failed: ${job.title}`;

  const summaryParts = (["youtube", "instagram", "facebook"] as const)
    .filter((p) => job[p].enabled)
    .map((p) => `${p}: ${job[p].status}`);
  const body = summaryParts.join(" • ");

  await db.collection("inbox").add({
    jobId,
    title,
    body,
    level,
    read: false,
    createdAt: now,
  });

  if (
    process.env.ENABLE_EMAIL_NOTIFICATIONS === "true" &&
    process.env.RESEND_API_KEY &&
    process.env.OWNER_EMAIL
  ) {
    try {
      const resend = new Resend(process.env.RESEND_API_KEY);
      const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
      await resend.emails.send({
        from: process.env.RESEND_FROM_EMAIL || "PostOnce <onboarding@resend.dev>",
        to: process.env.OWNER_EMAIL,
        subject: title,
        text: `${title}\n\n${body}\n\nView details: ${appUrl}/jobs/${jobId}`,
      });
    } catch (err) {
      console.error("Failed to send Resend notification:", err);
    }
  }
}
