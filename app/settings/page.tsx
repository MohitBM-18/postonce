"use client";

import { useCallback, useEffect, useState } from "react";
import { signOut, type User } from "firebase/auth";
import { AuthGate } from "@/components/AuthGate";
import { BottomNav } from "@/components/BottomNav";
import { getClientAuth } from "@/lib/firebase-client";

interface ConnectionsState {
  youtube: {
    connected: boolean;
    channelId: string | null;
    channelTitle: string | null;
    updatedAt: number | null;
  };
  meta: {
    connected: boolean;
    pageId: string | null;
    pageName: string | null;
    instagramUserId: string | null;
    updatedAt: number | null;
  };
}

function SettingsContent({ user }: { user: User }) {
  const [data, setData] = useState<ConnectionsState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [pageIdInput, setPageIdInput] = useState("");
  const [igIdInput, setIgIdInput] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const connected = params.get("connected");
    const err = params.get("error");
    if (connected) {
      setBanner({
        type: "ok",
        text: `${connected === "youtube" ? "YouTube" : "Meta (Instagram & Facebook)"} connected successfully.`,
      });
    } else if (err) {
      setBanner({ type: "err", text: err });
    }
  }, []);

  const loadConnections = useCallback(async () => {
    setLoading(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/connections", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load connections");
      setData(json);
      setPageIdInput(json.meta?.pageId || "");
      setIgIdInput(json.meta?.instagramUserId || "");
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to load connections",
      });
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadConnections();
  }, [loadConnections]);

  const startOAuth = async (provider: "youtube" | "meta") => {
    setBusy(provider);
    setBanner(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`/api/oauth/${provider}/start`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok || !json.authUrl) {
        throw new Error(json.error || `Failed to start ${provider} OAuth`);
      }
      window.location.href = json.authUrl;
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "OAuth start failed",
      });
      setBusy(null);
    }
  };

  const disconnect = async (provider: "youtube" | "meta") => {
    setBusy(`disconnect-${provider}`);
    setBanner(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`/api/connections?provider=${provider}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const json = await res.json();
        throw new Error(json.error || "Failed to disconnect");
      }
      await loadConnections();
      setBanner({ type: "ok", text: `Disconnected ${provider}.` });
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Disconnect failed",
      });
    } finally {
      setBusy(null);
    }
  };

  const saveMetaIds = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy("save-meta-ids");
    setBanner(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/connections", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          pageId: pageIdInput,
          instagramUserId: igIdInput,
        }),
      });
      if (!res.ok) {
        const json = await res.json();
        throw new Error(json.error || "Failed to save IDs");
      }
      await loadConnections();
      setBanner({ type: "ok", text: "Saved Meta Page & Instagram IDs." });
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Save failed",
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4 p-4">
      <header className="flex items-center justify-between pt-1">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Settings</h1>
          <p className="text-xs text-zinc-400">Connected accounts &amp; owner session</p>
        </div>
        <button
          type="button"
          onClick={() => signOut(getClientAuth())}
          className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
        >
          Sign out
        </button>
      </header>

      {banner && (
        <div
          className={`rounded-xl border px-3 py-2 text-xs ${
            banner.type === "ok"
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
              : "border-rose-500/40 bg-rose-500/10 text-rose-300"
          }`}
        >
          {banner.text}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 text-xs text-zinc-400">
          Loading connections...
        </div>
      ) : (
        <>
          <section className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold">YouTube</h2>
                <p className="text-xs text-zinc-400">
                  {data?.youtube.connected
                    ? data.youtube.channelTitle || "Connected"
                    : "Not connected"}
                </p>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                  data?.youtube.connected
                    ? "bg-emerald-500/15 text-emerald-300"
                    : "bg-zinc-800 text-zinc-400"
                }`}
              >
                {data?.youtube.connected ? "Connected" : "Disconnected"}
              </span>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => startOAuth("youtube")}
                className="flex-1 rounded-xl bg-indigo-500 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-400 disabled:opacity-50"
              >
                {busy === "youtube"
                  ? "Redirecting..."
                  : data?.youtube.connected
                    ? "Reconnect YouTube"
                    : "Connect YouTube"}
              </button>
              {data?.youtube.connected && (
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => disconnect("youtube")}
                  className="rounded-xl border border-zinc-700 px-3 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800 disabled:opacity-50"
                >
                  Disconnect
                </button>
              )}
            </div>
          </section>

          <section className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold">Meta (Instagram &amp; Facebook)</h2>
                <p className="text-xs text-zinc-400">
                  {data?.meta.connected
                    ? data.meta.pageName || data.meta.pageId || "Connected"
                    : "Not connected"}
                </p>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                  data?.meta.connected
                    ? "bg-emerald-500/15 text-emerald-300"
                    : "bg-zinc-800 text-zinc-400"
                }`}
              >
                {data?.meta.connected ? "Connected" : "Disconnected"}
              </span>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => startOAuth("meta")}
                className="flex-1 rounded-xl bg-indigo-500 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-400 disabled:opacity-50"
              >
                {busy === "meta"
                  ? "Redirecting..."
                  : data?.meta.connected
                    ? "Reconnect Meta"
                    : "Connect Meta"}
              </button>
              {data?.meta.connected && (
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => disconnect("meta")}
                  className="rounded-xl border border-zinc-700 px-3 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800 disabled:opacity-50"
                >
                  Disconnect
                </button>
              )}
            </div>

            <form onSubmit={saveMetaIds} className="space-y-2 border-t border-zinc-800 pt-3">
              <p className="text-[11px] text-zinc-400">Target IDs (auto-detected on OAuth)</p>
              <input
                type="text"
                value={pageIdInput}
                onChange={(e) => setPageIdInput(e.target.value)}
                placeholder="Facebook Page ID"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder-zinc-500"
              />
              <input
                type="text"
                value={igIdInput}
                onChange={(e) => setIgIdInput(e.target.value)}
                placeholder="Instagram Business User ID"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder-zinc-500"
              />
              <button
                type="submit"
                disabled={busy !== null}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-700 disabled:opacity-50"
              >
                {busy === "save-meta-ids" ? "Saving..." : "Save Meta IDs"}
              </button>
            </form>
          </section>
        </>
      )}
    </div>
  );
}

export default function SettingsPage() {
  return (
    <AuthGate>
      {(user) => (
        <>
          <SettingsContent user={user} />
          <BottomNav />
        </>
      )}
    </AuthGate>
  );
}
