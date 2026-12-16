"use client";

import { AuthGate } from "@/components/AuthGate";
import { BottomNav } from "@/components/BottomNav";
import { PostForm } from "@/components/PostForm";

export default function HomePage() {
  return (
    <AuthGate>
      {(user) => (
        <>
          <PostForm user={user} />
          <BottomNav />
        </>
      )}
    </AuthGate>
  );
}
