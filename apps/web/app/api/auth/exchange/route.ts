import { NextResponse } from "next/server";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { verifyFirebaseIdToken, type VerifiedIdentity } from "@/lib/firebase-admin";
import { createSession, publicUser } from "@/lib/auth";
import { SESSION_COOKIE, cookieOptions } from "@/lib/session";
import { originAllowed } from "@/lib/origin";

export const dynamic = "force-dynamic";

const Body = z.object({ firebase_id_token: z.string().min(1) });

export async function POST(req: Request) {
  if (!originAllowed(req, process.env.APP_ORIGIN ?? "")) {
    return NextResponse.json({ error: "Cross-origin request blocked." }, { status: 403 });
  }
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "firebase_id_token required" }, { status: 400 });

  let identity: VerifiedIdentity;
  try {
    identity = await verifyFirebaseIdToken(parsed.data.firebase_id_token);
  } catch {
    return NextResponse.json({ error: "Invalid sign-in token" }, { status: 401 });
  }

  const [user] = await db
    .insert(schema.users)
    .values({
      firebaseUid: identity.uid,
      email: identity.email,
      displayName: identity.name,
      avatarUrl: identity.picture,
    })
    .onConflictDoUpdate({
      target: schema.users.firebaseUid,
      set: { email: identity.email, displayName: identity.name, avatarUrl: identity.picture },
    })
    .returning();

  const { token, expiresAt } = await createSession(user.id);
  const res = NextResponse.json({ user: publicUser(user) });
  res.cookies.set(SESSION_COOKIE, token, cookieOptions(expiresAt));
  return res;
}
