import fs from "node:fs/promises";
import { NextRequest, NextResponse } from "next/server";
import { verifyOwnerRequest } from "@/lib/auth";
import { ensureUploadsDir, resolveLocalUploadPath } from "@/lib/local-storage";

export async function POST(req: NextRequest) {
  try {
    const owner = await verifyOwnerRequest(req);
    const formData = await req.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Missing video file" }, { status: 400 });
    }
    if (!file.type.startsWith("video/")) {
      return NextResponse.json({ error: "File must be a video" }, { status: 400 });
    }

    const maxMb = Number(process.env.MAX_VIDEO_SIZE_MB || "512");
    if (file.size > maxMb * 1024 * 1024) {
      return NextResponse.json({ error: `Video exceeds ${maxMb} MB limit` }, { status: 400 });
    }

    await ensureUploadsDir();
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const storedName = `${owner.uid}_${Date.now()}_${safeName}`;
    const storagePath = `local:${storedName}`;
    const fullPath = resolveLocalUploadPath(storagePath);

    const buffer = Buffer.from(await file.arrayBuffer());
    await fs.writeFile(fullPath, buffer);

    return NextResponse.json({
      storagePath,
      fileSizeBytes: file.size,
      mimeType: file.type,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Upload failed";
    const status = msg.startsWith("UNAUTHORIZED") ? 401 : msg.startsWith("FORBIDDEN") ? 403 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
