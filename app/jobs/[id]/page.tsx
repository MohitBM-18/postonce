"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import type { User } from "firebase/auth";
import { collection, doc, onSnapshot, orderBy, query } from "firebase/firestore";
import { AuthGate } from "@/components/AuthGate";
import { BottomNav } from "@/components/BottomNav";
import { getClientDb } from "@/lib/firebase-client";
import type { JobDocument, JobMessage, PlatformJobState, PlatformName } from "@/lib/types";

const PLATFORM_LABELS: Record<PlatformName, string> = {
  youtube: "YouTube",
  instagram: "Instagram",
  facebook: "Facebook",
};

function statusBadgeClass(status: PlatformJobState["status"]) {
  switch (status) {
    case "published":
      return "bg-emerald-500/15 text-emerald-300";
    case "failed":
      return "bg-rose-500/15 text-rose-300";
    case "uploading":
    case "processing":
      return "bg-indigo-500/15 text-indigo-300";
    default:
      return "bg-zinc-800 text-zinc-400";
  }
}

function JobDetailContent({ user, jobId }: { user: User; jobId: string }) {
  const [job, setJob] = useState<JobDocument | null>(null);
  const [messages, setMessages] = useState<JobMessage[]>([]);
  const [notFound, setNotFound] = useState(false);
  const [retrying, setRetrying] = useState<PlatformName | null>(null);
  const [retryErr, setRetryErr] = useState<string | null>(null);

  useEffect(() => {
    const db = getClientDb();
    const unsubJob = onSnapshot(doc(db, "jobs", jobId), (snap) => {
      if (!snap.exists()) {
        setNotFound(true);
        return;
      }
      setJob({ id: snap.id, ...(snap.data() as Omit<JobDocument, "id">) });
    });

    const q = query(collection(db, "jobs", jobId, "messages"), orderBy("createdAt", "desc"));
    const unsubMsgs = onSnapshot(q, (snap) => {
      setMessages(
        snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<JobMessage, "id">) }))
      );
    });

    return () => {
      unsubJob();
      unsubMsgs();
    };
  }, [jobId]);

  const handleRetry = async (platform: PlatformName) => {
    setRetrying(platform);
    setRetryErr(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`/api/jobs/${jobId}/retry`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ platform }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Retry failed");
    } catch (err) {
      setRetryErr(err instanceof Error ? err.message : "Retry failed");
    } finally {
      setRetrying(null);
    }
  };

  if (notFound) {
    return (
      <div className="space-y-3 p-4">
        <p className="text-sm text-zinc-300">Job not found.</p>
        <Link href="/history" className="text-xs text-indigo-400 underline">
          Back to History
        </Link>
      </div>
    );
  }

  if (!job) {
    return <div className="p-4 text-xs text-zinc-400">Loading job status...</div>;
  }

  const platforms: PlatformName[] = ["youtube", "instagram", "facebook"];

  return (
    <div className="space-y-4 p-4">
      <header className="flex items-center justify-between pt-1">
        <div>
          <Link href="/history" className="text-[11px] text-indigo-400">
            ← History
          </Link>
          <h1 className="text-lg font-bold tracking-tight line-clamp-1">
            {job.title || "Publishing Job"}
          </h1>
          <p className="text-xs text-zinc-400">Stage: {job.stage}</p>
        </div>
        <span className="rounded-full bg-zinc-800 px-2.5 py-1 text-[11px] font-medium uppercase text-zinc-300">
          {job.stage}
        </span>
      </header>

      {retryErr && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
          {retryErr}
        </div>
      )}

      <div className="space-y-3">
        {platforms.map((p) => {
          const state = job[p];
          if (!state.enabled) {
            return (
              <div
                key={p}
                className="flex items-center justify-between rounded-2xl border border-zinc-800/70 bg-zinc-900/50 p-3.5 opacity-60"
              >
                <span className="text-sm font-medium">{PLATFORM_LABELS[p]}</span>
                <span className="text-xs text-zinc-500">Skipped</span>
              </div>
            );
          }

          return (
            <div
              key={p}
              className="space-y-2 rounded-2xl border border-zinc-800 bg-zinc-900 p-4"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">{PLATFORM_LABELS[p]}</span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${statusBadgeClass(
                    state.status
                  )}`}
                >
                  {state.status}
                </span>
              </div>

              {state.percent !== null && state.status !== "published" && state.status !== "failed" && (
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className="h-full bg-indigo-500 transition-all"
                    style={{ width: `${Math.min(100, Math.max(0, state.percent))}%` }}
                  />
                </div>
              )}

              <p className="text-xs text-zinc-300">{state.message}</p>

              {state.error && (
                <p className="rounded-lg bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-300">
                  {state.error}
                </p>
              )}

              <div className="flex items-center gap-2 pt-1">
                {state.postUrl && (
                  <a
                    href={state.postUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-xl bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25"
                  >
                    View Post ↗
                  </a>
                )}
                {state.status === "failed" && state.canRetry && (
                  <button
                    type="button"
                    disabled={retrying !== null}
                    onClick={() => handleRetry(p)}
                    className="rounded-xl bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-400 disabled:opacity-50"
                  >
                    {retrying === p ? "Retrying..." : "Retry"}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <section className="space-y-2 rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          Activity Log
        </h2>
        {messages.length === 0 ? (
          <p className="text-xs text-zinc-500">No log entries yet.</p>
        ) : (
          <ul className="space-y-2">
            {messages.map((m) => (
              <li key={m.id} className="border-l-2 border-zinc-700 pl-2.5 text-xs">
                <div className="flex items-center justify-between text-[11px] text-zinc-500">
                  <span className="uppercase">{m.platform}</span>
                  <span>{new Date(m.createdAt).toLocaleTimeString()}</span>
                </div>
                <p
                  className={
                    m.level === "error"
                      ? "text-rose-300"
                      : m.level === "success"
                        ? "text-emerald-300"
                        : "text-zinc-200"
                  }
                >
                  {m.text}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function JobDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return (
    <AuthGate>
      {(user) => (
        <>
          <JobDetailContent user={user} jobId={id} />
          <BottomNav />
        </>
      )}
    </AuthGate>
  );
}
