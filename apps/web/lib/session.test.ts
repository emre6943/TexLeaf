import { describe, expect, it } from "vitest";
import {
  SESSION_COOKIE,
  SESSION_TTL_MS,
  cookieOptions,
  hashToken,
  newSessionToken,
  sessionCookieName,
} from "./session";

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
    expect(o).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/", secure: true, expires: exp });
    expect(cookieOptions(exp, "development").secure).toBe(false);
  });
});

describe("sessionCookieName", () => {
  // The naming rule is tested as a pure function rather than by re-importing the
  // module under a stubbed NODE_ENV: SESSION_COOKIE is a module-scope constant, so
  // vi.resetModules() would be testing the module registry, not the decision.
  it("uses the __Host- prefix in production so a sibling host cannot toss a cookie", () => {
    expect(sessionCookieName("production")).toBe("__Host-texleaf_session");
    expect(sessionCookieName("production").startsWith("__Host-")).toBe(true);
  });
  it("uses the plain name everywhere else, because __Host- requires Secure", () => {
    expect(sessionCookieName("development")).toBe("texleaf_session");
    expect(sessionCookieName("test")).toBe("texleaf_session");
    expect(sessionCookieName(undefined)).toBe("texleaf_session");
  });
  it("binds SESSION_COOKIE to the current NODE_ENV", () => {
    expect(SESSION_COOKIE).toBe(sessionCookieName(process.env.NODE_ENV));
  });
});
