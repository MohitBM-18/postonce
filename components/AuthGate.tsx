"use client";

import { useEffect, useState } from "react";
import { onAuthStateChanged, signInWithPopup, signOut, type User } from "firebase/auth";
import { getClientAuth, googleProvider } from "@/lib/firebase-client";

interface AuthGateProps {
  children: (user: User) => React.ReactNode;
}

export function AuthGate({ children }: AuthGateProps) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const ownerEmail = process.env.NEXT_PUBLIC_OWNER_EMAIL?.trim().toLowerCase();

  useEffect(() => {
    const auth = getClientAuth();
    return onAuthStateChanged(auth, async (u) => {
      if (u && ownerEmail && u.email?.trim().toLowerCase() !== ownerEmail) {
        setError(`Access denied for ${u.email}. Owner-only app.`);
        await signOut(auth);
        setUser(null);
      } else {
        setError(null);
        setUser(u);
      }
      setLoading(false);
    });
  }, [ownerEmail]);

  const handleLogin = async () => {
    setError(null);
    try {
      await signInWithPopup(getClientAuth(), googleProvider);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed");
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="text-sm text-zinc-400">Checking session…</div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-5 p-6 text-center">
        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight">PostOnce</h1>
          <p className="text-sm text-zinc-400">
            Salvotore Posting Machine — single-owner video publisher
          </p>
        </div>

        {error && (
          <div className="w-full rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={handleLogin}
          className="w-full rounded-xl bg-indigo-600 px-5 py-3.5 text-sm font-semibold text-white shadow-lg active:scale-[0.99]"
        >
          Sign in with Google
        </button>
      </div>
    );
  }

  return <>{children(user)}</>;
}
