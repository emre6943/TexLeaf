"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { firebaseSignOut } from "@/lib/firebase-client";

export function SignOutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function signOut() {
    setBusy(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      // Clears the Firebase SDK's own persisted session too, so the next sign-in
      // asks which account instead of silently reusing the last one.
      await firebaseSignOut();
      router.replace("/login");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <button disabled={busy} onClick={signOut} className="rounded border px-4 py-2">
      {busy ? "Signing out…" : "Sign out"}
    </button>
  );
}
