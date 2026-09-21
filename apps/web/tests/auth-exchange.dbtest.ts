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
