import { and, eq, gt } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { SESSION_COOKIE, SESSION_TTL_MS, hashToken, newSessionToken } from "@/lib/session";
import type { User } from "@/lib/db/schema";

export async function createSession(userId: string): Promise<{ token: string; expiresAt: Date }> {
  const token = newSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.insert(schema.sessions).values({ userId, tokenHash: hashToken(token), expiresAt });
  return { token, expiresAt };
}

export function readSessionCookie(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === SESSION_COOKIE) return v.join("=") || null;
  }
  return null;
}

export async function getUserFromCookie(cookieHeader: string | null): Promise<User | null> {
  const token = readSessionCookie(cookieHeader);
  if (!token) return null;
  const rows = await db
    .select({ user: schema.users })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .where(and(eq(schema.sessions.tokenHash, hashToken(token)), gt(schema.sessions.expiresAt, new Date())))
    .limit(1);
  return rows[0]?.user ?? null;
}

export async function deleteSessionByToken(token: string): Promise<void> {
  await db.delete(schema.sessions).where(eq(schema.sessions.tokenHash, hashToken(token)));
}

/**
 * Route-handler guard. A thrown `Response` is NOT caught by the App Router — it
 * surfaces as a 500 — so the guard is a wrapper rather than an assertion:
 *
 *     export const GET = withUser(async (_req, user) => NextResponse.json(...));
 */
export type RouteContext = { params: Promise<Record<string, string>> };

export function withUser(
  handler: (req: Request, user: User, ctx: RouteContext) => Promise<Response>,
): (req: Request, ctx: RouteContext) => Promise<Response> {
  return async (req, ctx) => {
    const user = await getUserFromCookie(req.headers.get("cookie"));
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    return handler(req, user, ctx);
  };
}

export function publicUser(u: User) {
  return { id: u.id, email: u.email, displayName: u.displayName, avatarUrl: u.avatarUrl };
}
