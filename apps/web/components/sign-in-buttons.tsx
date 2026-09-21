"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { firebaseConfigured, signInWithApple, signInWithGoogle } from "@/lib/firebase-client";
import { safeNext } from "./safe-next";

export function SignInButtons({ next, stale = false }: { next: string | null; stale?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<"google" | "apple" | null>(null);
  const [error, setError] = useState<string | null>(null);

  // A cookie that no longer resolves to a session (expired, or revoked elsewhere)
  // gets us bounced here by app/page.tsx with ?stale=1. A server component cannot
  // clear a cookie, so the clearing happens from the client, through the same
  // CSRF-checked, idempotent logout route.
  useEffect(() => {
    if (!stale) return;
    void fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
  }, [stale]);

  if (!firebaseConfigured()) return <p>Sign-in is not configured on this deployment.</p>;

  async function run(kind: "google" | "apple") {
    setBusy(kind);
    setError(null);
    try {
      const idToken = kind === "google" ? await signInWithGoogle() : await signInWithApple();
      const res = await fetch("/api/auth/exchange", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ firebase_id_token: idToken }),
      });
      if (!res.ok) throw new Error(`Sign-in failed (${res.status})`);
      router.replace(safeNext(next) ?? "/");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign-in failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <button disabled={busy !== null} onClick={() => run("google")} className="rounded border px-4 py-2">
        {busy === "google" ? "Signing in…" : "Continue with Google"}
      </button>
      {process.env.NEXT_PUBLIC_APPLE_SIGNIN === "1" && (
        <button disabled={busy !== null} onClick={() => run("apple")} className="rounded border px-4 py-2">
          {busy === "apple" ? "Signing in…" : "Continue with Apple"}
        </button>
      )}
      {error && <p role="alert" className="text-red-600">{error}</p>}
    </div>
  );
}
