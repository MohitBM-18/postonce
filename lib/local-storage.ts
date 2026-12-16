import fs from "node:fs/promises";
import path from "node:path";

export const UPLOADS_DIR = path.join(process.cwd(), ".uploads");

export async function ensureUploadsDir(): Promise<void> {
  await fs.mkdir(UPLOADS_DIR, { recursive: true });
}

/** Resolves a `local:<filename>` storagePath safely inside `.uploads/`. */
export function resolveLocalUploadPath(storagePath: string): string {
  const filename = storagePath.startsWith("local:")
    ? storagePath.slice("local:".length)
    : path.basename(storagePath);
  const safeName = path.basename(filename);
  return path.join(UPLOADS_DIR, safeName);
}

export function buildMediaPublicUrl(storagePath: string): string {
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
  const filename = storagePath.startsWith("local:")
    ? storagePath.slice("local:".length)
    : path.basename(storagePath);
  return `${appUrl}/api/media/${encodeURIComponent(path.basename(filename))}`;
}
