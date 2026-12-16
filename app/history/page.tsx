"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { User } from "firebase/auth";
import { collection, limit, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { AuthGate } from "@/components/AuthGate";
import { BottomNav } from "@/components/BottomNav";
import { getClientDb } from "@/lib/firebase-client";
import type { JobDocument, PlatformName } from "@/lib/types";

function HistoryContent({ user }: { user: User }) {
  const [jobs, setJobs] = useState<JobDocument[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const db = getClientDb();
    const q = query(
      collection(db, "jobs"),
      where("ownerUid", "==", user.uid),
      orderBy("createdAt", "desc"),
      limit(30)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setJobs(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<JobDocument, "id">) })));
        setLoading(false);
      },
      () => setLoading(false)
    );
    return () => unsub();
  }, [user.uid]);

  const platforms: PlatformName[] = ["youtube", "instagram", "facebook"];

  return (
    <div className="space-y-4 p-4">
      <header className="pt-1">
        <h1 className="text-xl font-bold tracking-tight">History</h1>
        <p className="text-xs text-zinc-400">Recent multi-platform publishing jobs</p>
      </header>

      {loading ? (
        <p className="text-xs text-zinc-400">Loading jobs...</p>
      ) : jobs.length === 0 ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-6 text-center text-xs text-zinc-400">
          No posts yet.{" "}
          <Link href="/" className="text-indigo-400 underline">
            Create your first post
          </Link>
          .
        </div>
      ) : (
        <div className="space-y-2.5">
          {jobs.map((job) => (
            <Link
              key={job.id}
              href={`/jobs/${job.id}`}
              className="block space-y-2 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 transition hover:border-zinc-700"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">
                    {job.title || job.caption || "Untitled Video"}
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    {new Date(job.createdAt).toLocaleString()}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-zinc-800 px-2.5 py-0.5 text-[11px] font-medium uppercase text-zinc-300">
                  {job.stage}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {platforms.map((p) => {
                  const st = job[p];
                  if (!st.enabled) return null;
                  const color =
                    st.status === "published"
                      ? "bg-emerald-500/15 text-emerald-300"
                      : st.status === "failed"
                        ? "bg-rose-500/15 text-rose-300"
                        : "bg-zinc-800 text-zinc-300";
                  return (
                    <span
                      key={p}
                      className={`rounded-full px-2 py-0.5 text-[10px] font-medium capitalize ${color}`}
                    >
                      {p}: {st.status}
                    </span>
                  );
                })}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export default function HistoryPage() {
  return (
    <AuthGate>
      {(user) => (
        <>
          <HistoryContent user={user} />
          <BottomNav />
        </>
      )}
    </AuthGate>
  );
}
