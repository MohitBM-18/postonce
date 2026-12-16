"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { collection, doc, limit, onSnapshot, orderBy, query, updateDoc } from "firebase/firestore";
import { AuthGate } from "@/components/AuthGate";
import { BottomNav } from "@/components/BottomNav";
import { getClientDb } from "@/lib/firebase-client";

interface InboxItem {
  id: string;
  jobId?: string;
  title: string;
  body: string;
  level: "info" | "success" | "warning" | "error";
  read: boolean;
  createdAt: number;
}

function InboxContent() {
  const [items, setItems] = useState<InboxItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const db = getClientDb();
    const q = query(collection(db, "inbox"), orderBy("createdAt", "desc"), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<InboxItem, "id">) })));
        setLoading(false);
      },
      () => setLoading(false)
    );
    return () => unsub();
  }, []);

  const markRead = async (id: string) => {
    await updateDoc(doc(getClientDb(), "inbox", id), { read: true });
  };

  return (
    <div className="space-y-4 p-4">
      <header className="pt-1">
        <h1 className="text-xl font-bold tracking-tight">Inbox</h1>
        <p className="text-xs text-zinc-400">Publishing alerts &amp; completion summaries</p>
      </header>

      {loading ? (
        <p className="text-xs text-zinc-400">Loading inbox...</p>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-6 text-center text-xs text-zinc-400">
          No notifications yet.
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => (
            <div
              key={item.id}
              onClick={() => {
                if (!item.read) void markRead(item.id);
              }}
              className={`space-y-1.5 rounded-2xl border p-4 ${
                item.read
                  ? "border-zinc-800/70 bg-zinc-900/50 opacity-75"
                  : "border-indigo-500/40 bg-zinc-900"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold">{item.title}</span>
                <span className="text-[11px] text-zinc-500">
                  {new Date(item.createdAt).toLocaleString()}
                </span>
              </div>
              <p className="text-xs text-zinc-300">{item.body}</p>
              {item.jobId && (
                <Link
                  href={`/jobs/${item.jobId}`}
                  className="inline-block pt-1 text-xs font-medium text-indigo-400 underline"
                >
                  Open job ↗
                </Link>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function InboxPage() {
  return (
    <AuthGate>
      {() => (
        <>
          <InboxContent />
          <BottomNav />
        </>
      )}
    </AuthGate>
  );
}
