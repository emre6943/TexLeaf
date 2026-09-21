import "dotenv/config";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { sql } from "drizzle-orm";
import { assertLocalTestDb } from "./guard";

vi.mock("@/lib/firebase-admin", () => ({
  verifyFirebaseIdToken: async (t: string) => {
    if (t !== "good") throw new Error("bad token");
    return { uid: "uid-1", email: "a@example.com", name: "Ada", picture: null };
  },
}));

const { POST: exchange } = await import("@/app/api/auth/exchange/route");
const { GET: me } = await import("@/app/api/me/route");
const { POST: logout } = await import("@/app/api/auth/logout/route");
const { db, schema } = await import("@/lib/db");
const { withUser } = await import("@/lib/auth");
const { SESSION_COOKIE, hashToken, newSessionToken } = await import("@/lib/session");

// A throwaway route that does nothing but prove the wrapper let the call through.
const guarded = withUser(async () => Response.json({ ok: true }));

const ORIGIN = "http://localhost:3013";
process.env.APP_ORIGIN = ORIGIN;

// The route handlers wrapped in `withUser` take Next's (req, ctx) pair.
const ctx = { params: Promise.resolve({}) };

function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  return new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN, ...headers },
    body: JSON.stringify(body),
  });
}

describe("auth exchange", () => {
  beforeAll(async () => {
    assertLocalTestDb();
    await db.delete(schema.users).where(sql`${schema.users.firebaseUid} = 'uid-1'`);
  });

  it("rejects a bad Firebase token", async () => {
    const res = await exchange(post("/api/auth/exchange", { firebase_id_token: "nope" }));
    expect(res.status).toBe(401);
  });

  it("rejects a cross-origin request before touching Firebase", async () => {
    const res = await exchange(post("/api/auth/exchange", { firebase_id_token: "good" }, { origin: "https://evil.example" }));
    expect(res.status).toBe(403);
  });

  it("refuses /api/me with no cookie, through the withUser wrapper", async () => {
    const res = await me(new Request(`${ORIGIN}/api/me`), ctx);
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Unauthorized" });
  });

  it("creates the user, sets the cookie, serves /api/me, and logout revokes", async () => {
    const res = await exchange(post("/api/auth/exchange", { firebase_id_token: "good" }));
    expect(res.status).toBe(200);
    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(setCookie).toMatch(/^texleaf_session=[A-Za-z0-9_-]+; /);
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/SameSite=Lax/i);
    const cookie = setCookie.split(";")[0];

    const meRes = await me(new Request(`${ORIGIN}/api/me`, { headers: { cookie } }), ctx);
    expect(meRes.status).toBe(200);
    expect(await meRes.json()).toMatchObject({ user: { email: "a@example.com", displayName: "Ada" } });

    // Same Firebase uid again → same user row, second session.
    await exchange(post("/api/auth/exchange", { firebase_id_token: "good" }));
    const users = await db.select().from(schema.users).where(sql`${schema.users.firebaseUid} = 'uid-1'`);
    expect(users).toHaveLength(1);

    const out = await logout(post("/api/auth/logout", {}, { cookie }));
    expect(out.status).toBe(204);
    const after = await me(new Request(`${ORIGIN}/api/me`, { headers: { cookie } }), ctx);
    expect(after.status).toBe(401);
  });
});

describe("withUser", () => {
  beforeAll(async () => {
    assertLocalTestDb();
  });

  async function signedInCookie(): Promise<string> {
    const res = await exchange(post("/api/auth/exchange", { firebase_id_token: "good" }));
    expect(res.status).toBe(200);
    return (res.headers.get("set-cookie") ?? "").split(";")[0];
  }

  it("403s a mutating call from another origin even with a valid cookie", async () => {
    const cookie = await signedInCookie();
    const res = await guarded(
      new Request(`${ORIGIN}/api/whatever`, {
        method: "POST",
        headers: { cookie, origin: "https://evil.example" },
      }),
      ctx,
    );
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "Cross-origin request blocked." });
  });

  it("200s the same call from our own origin", async () => {
    const cookie = await signedInCookie();
    const res = await guarded(
      new Request(`${ORIGIN}/api/whatever`, { method: "POST", headers: { cookie, origin: ORIGIN } }),
      ctx,
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it("401s an expired session — the proxy sees a cookie, only the DB knows it is dead", async () => {
    await signedInCookie();
    const [user] = await db.select().from(schema.users).where(sql`${schema.users.firebaseUid} = 'uid-1'`);
    const token = newSessionToken();
    await db.insert(schema.sessions).values({
      userId: user.id,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() - 1000),
    });

    const res = await me(new Request(`${ORIGIN}/api/me`, { headers: { cookie: `${SESSION_COOKIE}=${token}` } }), ctx);
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Unauthorized" });
  });

  it("401s when two cookies of the session name arrive (cookie tossing)", async () => {
    const cookie = await signedInCookie();
    const res = await me(
      new Request(`${ORIGIN}/api/me`, { headers: { cookie: `${cookie}; ${SESSION_COOKIE}=attacker` } }),
      ctx,
    );
    expect(res.status).toBe(401);
  });
});
