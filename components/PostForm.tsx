"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { User } from "firebase/auth";
import type { YouTubePrivacy } from "@/lib/types";

const MAX_MB = Number(process.env.NEXT_PUBLIC_MAX_VIDEO_SIZE_MB || "512");

export function PostForm({ user }: { user: User }) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [title, setTitle] = useState("");
  const [privacy, setPrivacy] = useState<YouTubePrivacy>("private");
  const [platforms, setPlatforms] = useState({
    youtube: true,
    instagram: true,
    facebook: true,
  });

  const [uploading, setUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [bytesProgress, setBytesProgress] = useState({ transferred: 0, total: 0 });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    if (!uploading) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [uploading]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const picked = e.target.files?.[0] || null;
    if (!picked) return;
    if (!picked.type.startsWith("video/")) {
      setError("Please select a valid video file.");
      return;
    }
    if (picked.size > MAX_MB * 1024 * 1024) {
      setError(`Video exceeds the ${MAX_MB} MB limit.`);
      return;
    }
    setFile(picked);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploading) return;
    setError(null);

    if (!file) {
      setError("Select a video first.");
      return;
    }
    if (!platforms.youtube && !platforms.instagram && !platforms.facebook) {
      setError("Select at least one platform.");
      return;
    }

    setUploading(true);
    setUploadPercent(0);

    try {
      const idToken = await user.getIdToken();
      const formData = new FormData();
      formData.append("file", file);

      const uploadData = await new Promise<{ storagePath: string }>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", "/api/upload");
        xhr.setRequestHeader("Authorization", `Bearer ${idToken}`);
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable && ev.total > 0) {
            const pct = Math.round((ev.loaded / ev.total) * 100);
            setUploadPercent(pct);
            setBytesProgress({ transferred: ev.loaded, total: ev.total });
          }
        };
        xhr.onload = () => {
          try {
            const json = JSON.parse(xhr.responseText || "{}");
            if (xhr.status >= 200 && xhr.status < 300) {
              resolve(json);
            } else {
              reject(new Error(json.error || `Upload failed (${xhr.status})`));
            }
          } catch {
            reject(new Error(`Upload failed (${xhr.status})`));
          }
        };
        xhr.onerror = () => reject(new Error("Network error during upload"));
        xhr.send(formData);
      });

      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          caption,
          title,
          privacy,
          storagePath: uploadData.storagePath,
          fileSizeBytes: file.size,
          mimeType: file.type,
          platforms,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to start publishing job");
      }

      router.push(`/jobs/${data.jobId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
      setUploading(false);
    }
  };

  const formatMb = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

  return (
    <form onSubmit={handleSubmit} className="space-y-4 p-4">
      <header className="flex items-center justify-between pt-1">
        <div>
          <h1 className="text-xl font-bold tracking-tight">PostOnce</h1>
          <p className="text-xs text-zinc-400">One tap to YouTube, Instagram &amp; Facebook</p>
        </div>
        <span className="rounded-full bg-zinc-800 px-2.5 py-1 text-[11px] text-zinc-300">
          {user.email}
        </span>
      </header>

      <label className="block cursor-pointer rounded-2xl border border-dashed border-zinc-700 bg-zinc-900/70 p-4 text-center transition hover:border-indigo-500">
        <input
          type="file"
          accept="video/*"
          onChange={handleFileChange}
          disabled={uploading}
          className="hidden"
        />
        {previewUrl ? (
          <div className="space-y-2">
            <video
              src={previewUrl}
              controls
              playsInline
              className="max-h-64 w-full rounded-xl bg-black object-contain"
            />
            <p className="text-xs text-zinc-400">
              {file?.name} • {file ? formatMb(file.size) : ""} (tap to change)
            </p>
          </div>
        ) : (
          <div className="py-8">
            <p className="text-sm font-medium text-zinc-200">Tap to pick a video</p>
            <p className="mt-1 text-xs text-zinc-500">MP4 / MOV • Up to {MAX_MB} MB</p>
          </div>
        )}
      </label>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label htmlFor="caption" className="text-xs font-medium text-zinc-300">
            Caption
          </label>
          <span className={`text-[11px] ${caption.length > 2100 ? "text-amber-400" : "text-zinc-500"}`}>
            {caption.length} / 2200
          </span>
        </div>
        <textarea
          id="caption"
          rows={4}
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          disabled={uploading}
          placeholder="Write your caption & hashtags…"
          className="w-full rounded-xl border border-zinc-800 bg-zinc-900 p-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-3 gap-2">
        {(["youtube", "instagram", "facebook"] as const).map((p) => (
          <button
            key={p}
            type="button"
            disabled={uploading}
            onClick={() => setPlatforms((prev) => ({ ...prev, [p]: !prev[p] }))}
            className={`min-h-12 rounded-xl border px-3 py-2 text-xs font-semibold capitalize transition ${
              platforms[p]
                ? "border-indigo-500 bg-indigo-500/20 text-indigo-200"
                : "border-zinc-800 bg-zinc-900 text-zinc-500"
            }`}
          >
            {p}
          </button>
        ))}
      </div>

      {platforms.youtube && (
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3 sm:grid-cols-2">
          <div>
            <label htmlFor="yt-title" className="mb-1 block text-[11px] font-medium text-zinc-400">
              YouTube Title (optional)
            </label>
            <input
              id="yt-title"
              type="text"
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={uploading}
              placeholder="Defaults to first line of caption"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="yt-privacy" className="mb-1 block text-[11px] font-medium text-zinc-400">
              YouTube Privacy
            </label>
            <select
              id="yt-privacy"
              value={privacy}
              onChange={(e) => setPrivacy(e.target.value as YouTubePrivacy)}
              disabled={uploading}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 focus:border-indigo-500 focus:outline-none"
            >
              <option value="public">Public</option>
              <option value="unlisted">Unlisted</option>
              <option value="private">Private</option>
            </select>
          </div>
        </div>
      )}

      {uploading && (
        <div className="space-y-1.5 rounded-xl border border-indigo-500/30 bg-indigo-950/30 p-3">
          <div className="flex justify-between text-xs font-medium text-indigo-200">
            <span>Uploading to Storage…</span>
            <span>{uploadPercent}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
            <div
              className="h-full bg-indigo-500 transition-all"
              style={{ width: `${uploadPercent}%` }}
            />
          </div>
          <p className="text-[11px] text-zinc-400">
            {formatMb(bytesProgress.transferred)} / {formatMb(bytesProgress.total)} — keep this tab open until upload finishes
          </p>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={uploading}
        className="min-h-13 w-full rounded-xl bg-indigo-600 px-5 py-3.5 text-sm font-semibold text-white shadow-lg transition hover:bg-indigo-500 disabled:opacity-50"
      >
        {uploading ? `Uploading (${uploadPercent}%)…` : "Post Video"}
      </button>
    </form>
  );
}
