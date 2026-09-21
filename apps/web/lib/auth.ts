import { and, eq, gt } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { SESSION_COOKIE, SESSION_TTL_MS, hashToken, newSessionToken } from "@/lib/session";
import { originAllowed } from "@/lib/origin";
import type { User } from "@/lib/db/schema";

export async function createSession(userId: string): Promise<{ token: string; expiresAt: Date }> {
  const token = newSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.insert(schema.sessions).values({ userId, tokenHash: hashToken(token), expiresAt });
  return { token, expiresAt };
}

/**
 * Returns the session token, or null if there is not exactly one cookie of that
 * name. Two cookies of the same name is the signature of cookie tossing: a
 * sibling host setting a `Domain=`-scoped cookie so the browser sends both and we
 * pick the attacker's. There is no way to tell them apart at this layer, so the
 * only safe answer is to trust neither and make the user sign in again. (The
 * `__Host-` prefix in production prevents the attack; this is the belt to that
 * suspenders, and it is what protects development.)
 */
export function readSessionCookie(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;
  const values: string[] = [];
  for (const part of cookieHeader.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === SESSION_COOKIE) values.push(v.join("="));
  }
  if (values.length !== 1) return null;
  return values[0] || null;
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

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function withUser(
  handler: (req: Request, user: User, ctx: RouteContext) => Promise<Response>,
): (req: Request, ctx: RouteContext) => Promise<Response> {
  return async (req, ctx) => {
    // CSRF, at the guard rather than in each handler. `proxy.ts` already rejects a
    // cross-*host* mutating call, but this check is stricter (scheme included) and,
    // more importantly, it is in the same file as the thing it protects: a route
    // added later cannot forget it the way `/api/auth/*` had to remember it.
    if (MUTATING_METHODS.has(req.method) && !originAllowed(req, process.env.APP_ORIGIN ?? "")) {
      return Response.json({ error: "Cross-origin request blocked." }, { status: 403 });
    }
    const user = await getUserFromCookie(req.headers.get("cookie"));
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    return handler(req, user, ctx);
  };
}

export function publicUser(u: User) {
  return { id: u.id, email: u.email, displayName: u.displayName, avatarUrl: u.avatarUrl };
}
