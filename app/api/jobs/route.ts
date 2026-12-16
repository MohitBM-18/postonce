import fs from "node:fs/promises";
import { NextRequest, NextResponse } from "next/server";
import { verifyOwnerRequest } from "@/lib/auth";
import { getAdminDb } from "@/lib/firebase-admin";
import { buildMediaPublicUrl, resolveLocalUploadPath } from "@/lib/local-storage";
import { CreateJobSchema } from "@/lib/schemas";
import type { JobDocument, PlatformJobState } from "@/lib/types";
import { buildYouTubeTitle } from "@/lib/youtube-title";

function makeInitialPlatformState(enabled: boolean): PlatformJobState {
  return {
    enabled,
    status: "pending",
    percent: enabled ? 0 : null,
    message: enabled ? "Queued" : "Skipped",
    error: null,
    canRetry: false,
    postUrl: null,
    attempts: 0,
  };
}

export async function POST(req: NextRequest) {
  try {
    const owner = await verifyOwnerRequest(req);
    const body = await req.json();
    const parsed = CreateJobSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid request payload" },
        { status: 400 }
      );
    }

    const input = parsed.data;
    if (!input.storagePath.startsWith(`local:${owner.uid}_`)) {
      return NextResponse.json({ error: "Invalid storagePath for owner" }, { status: 403 });
    }

    const fullPath = resolveLocalUploadPath(input.storagePath);
    const stat = await fs.stat(fullPath).catch(() => null);
    if (!stat || !stat.isFile()) {
      return NextResponse.json({ error: "Uploaded video not found on server" }, { status: 404 });
    }

    const signedUrl = buildMediaPublicUrl(input.storagePath);

    const db = getAdminDb();
    const now = Date.now();
    const jobRef = db.collection("jobs").doc();
    const cleanupHours = Number(process.env.STORAGE_CLEANUP_DELAY_HOURS || "24");

    const jobDoc: Omit<JobDocument, "id"> = {
      ownerUid: owner.uid,
      createdAt: now,
      updatedAt: now,
      caption: input.caption.trim(),
      title: buildYouTubeTitle(input.caption, input.title),
      privacy: input.privacy,
      storagePath: input.storagePath,
      publicUrl: signedUrl,
      fileSizeBytes: input.fileSizeBytes,
      mimeType: input.mimeType,
      stage: "queued",
      storage: { status: "uploaded", percent: 100 },
      deleteAfterAt: now + cleanupHours * 60 * 60 * 1000,
      youtube: makeInitialPlatformState(input.platforms.youtube),
      instagram: makeInitialPlatformState(input.platforms.instagram),
      facebook: makeInitialPlatformState(input.platforms.facebook),
    };

    await jobRef.set(jobDoc);
    await jobRef.collection("messages").add({
      createdAt: now,
      platform: "system",
      level: "info",
      text: "Video uploaded to Storage. Publishing job queued.",
    });

    // Trigger worker service if configured
    const workerUrl = process.env.WORKER_URL?.replace(/\/$/, "");
    if (workerUrl) {
      fetch(`${workerUrl}/jobs/${jobRef.id}/run`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-worker-secret": process.env.WORKER_SHARED_SECRET || "",
        },
      }).catch((err) => {
        console.error("Failed to dispatch job to worker:", err);
      });
    }

    return NextResponse.json({ jobId: jobRef.id }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to create job";
    const status = msg.startsWith("UNAUTHORIZED")
      ? 401
      : msg.startsWith("FORBIDDEN")
        ? 403
        : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
