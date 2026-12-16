import fs from "node:fs/promises";
import { NextRequest, NextResponse } from "next/server";
import { verifyOwnerRequest } from "@/lib/auth";
import { getAdminDb } from "@/lib/firebase-admin";
import { buildMediaPublicUrl, resolveLocalUploadPath } from "@/lib/local-storage";
import { RetryPlatformSchema } from "@/lib/schemas";
import type { JobDocument } from "@/lib/types";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const owner = await verifyOwnerRequest(req);
    const { id } = await context.params;
    const body = await req.json();
    const parsed = RetryPlatformSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid retry request" },
        { status: 400 }
      );
    }

    const { platform } = parsed.data;
    const db = getAdminDb();
    const jobRef = db.collection("jobs").doc(id);
    const snap = await jobRef.get();
    if (!snap.exists) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }

    const job = snap.data() as Omit<JobDocument, "id">;
    if (job.ownerUid !== owner.uid) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const fullPath = resolveLocalUploadPath(job.storagePath);
    const stat = await fs.stat(fullPath).catch(() => null);
    if (!stat || !stat.isFile()) {
      return NextResponse.json(
        { error: "Source video has already been cleaned up from disk" },
        { status: 410 }
      );
    }
    const publicUrl = buildMediaPublicUrl(job.storagePath);

    const now = Date.now();
    await jobRef.update({
      updatedAt: now,
      stage: "queued",
      publicUrl,
      [`${platform}.enabled`]: true,
      [`${platform}.status`]: "pending",
      [`${platform}.percent`]: 0,
      [`${platform}.message`]: "Queued for retry",
      [`${platform}.error`]: null,
      [`${platform}.canRetry`]: false,
    });

    await jobRef.collection("messages").add({
      createdAt: now,
      platform,
      level: "info",
      text: `Retrying ${platform} publish...`,
    });

    const workerUrl = process.env.WORKER_URL?.replace(/\/$/, "");
    if (workerUrl) {
      fetch(`${workerUrl}/jobs/${id}/run`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-worker-secret": process.env.WORKER_SHARED_SECRET || "",
        },
        body: JSON.stringify({ platforms: [platform] }),
      }).catch((err) => {
        console.error("Failed to dispatch retry to worker:", err);
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to retry job";
    const status = msg.startsWith("UNAUTHORIZED") ? 401 : msg.startsWith("FORBIDDEN") ? 403 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
