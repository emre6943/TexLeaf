"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { firebaseSignOut } from "@/lib/firebase-client";

export function SignOutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signOut() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      // A failed revoke must not look like a sign-out: the session row is still
      // live, so staying put with a visible error is the honest outcome.
      if (!res.ok) throw new Error(`Sign-out failed (${res.status})`);
      // Clears the Firebase SDK's own persisted session too, so the next sign-in
      // asks which account instead of silently reusing the last one.
      await firebaseSignOut();
      router.replace("/login");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign-out failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <button disabled={busy} onClick={signOut} className="rounded border px-4 py-2">
        {busy ? "Signing out…" : "Sign out"}
      </button>
      {error && <p role="alert" className="text-red-600">{error}</p>}
    </div>
  );
}
