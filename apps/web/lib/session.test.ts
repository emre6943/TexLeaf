import { describe, expect, it } from "vitest";
import { SESSION_COOKIE, SESSION_TTL_MS, cookieOptions, hashToken, newSessionToken } from "./session";

describe("session primitives", () => {
  it("makes distinct, url-safe tokens of at least 32 bytes entropy", () => {
    const a = newSessionToken();
    const b = newSessionToken();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9_-]{43,}$/);
  });
  it("hashes deterministically to sha256 hex", () => {
    expect(hashToken("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
  it("cookie is httpOnly, lax, path=/ and secure outside development", () => {
    const exp = new Date(Date.now() + SESSION_TTL_MS);
    const o = cookieOptions(exp, "production");
    expect(SESSION_COOKIE).toBe("texleaf_session");
    expect(o).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/", secure: true, expires: exp });
    expect(cookieOptions(exp, "development").secure).toBe(false);
  });
});
