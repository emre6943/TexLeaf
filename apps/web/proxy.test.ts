import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "./proxy";
import { SESSION_COOKIE } from "@/lib/session-constants";

const HOST = "localhost:3013";
const ORIGIN = `http://${HOST}`;

function req(path: string, init: { method?: string; headers?: Record<string, string> } = {}) {
  return new NextRequest(`${ORIGIN}${path}`, {
    method: init.method ?? "GET",
    headers: { host: HOST, ...(init.headers ?? {}) },
  });
}

/** `NextResponse.next()` is "let this through"; it carries no status of its own. */
const passedThrough = (res: Response) => res.headers.get("x-middleware-next") === "1";

afterEach(() => vi.unstubAllEnvs());

describe("proxy: logged-out allowlist", () => {
  it.each(["/login", "/support", "/api/health", "/api/health/ready", "/api/auth/exchange"])(
    "lets %s through with no cookie",
    (path) => {
      expect(passedThrough(proxy(req(path)))).toBe(true);
    },
  );
});

describe("proxy: session gate", () => {
  it("401s a cookie-less API call", async () => {
    const res = proxy(req("/api/foo"));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Unauthorized" });
  });

  it("redirects a cookie-less page to login, KEEPING the query string", () => {
    const res = proxy(req("/p/x?tab=log"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(`${ORIGIN}/login?next=%2Fp%2Fx%3Ftab%3Dlog`);
  });

  it("lets a cookie-bearing request through (the real lookup happens in the handler)", () => {
    expect(passedThrough(proxy(req("/p/x", { headers: { cookie: `${SESSION_COOKIE}=anything` } })))).toBe(true);
  });
});

describe("proxy: CSRF", () => {
  it("403s a cross-origin mutating API call", async () => {
    const res = proxy(req("/api/foo", { method: "POST", headers: { origin: "https://evil.example" } }));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "Cross-origin request blocked." });
  });

  it("allows a same-origin mutating API call on to the session gate", async () => {
    const res = proxy(req("/api/foo", { method: "POST", headers: { origin: ORIGIN } }));
    expect(res.status).toBe(401);
  });
});

describe("proxy: /api/internal/*", () => {
  it("401s when INTERNAL_SECRET is unset, whatever header is sent", async () => {
    vi.stubEnv("INTERNAL_SECRET", "");
    const res = proxy(req("/api/internal/x", { headers: { "x-internal-secret": "guess" } }));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Internal endpoint." });
  });

  it("401s when the header is missing or wrong", async () => {
    vi.stubEnv("INTERNAL_SECRET", "s3cret");
    expect(proxy(req("/api/internal/x")).status).toBe(401);
    const wrong = proxy(req("/api/internal/x", { headers: { "x-internal-secret": "s3crey" } }));
    expect(wrong.status).toBe(401);
    expect(await wrong.json()).toEqual({ error: "Internal endpoint." });
  });

  it("passes a correct secret on to the cookie check", async () => {
    vi.stubEnv("INTERNAL_SECRET", "s3cret");
    const res = proxy(req("/api/internal/x", { headers: { "x-internal-secret": "s3cret" } }));
    expect(res.status).toBe(401);
    // Not the internal 401 — it got past that gate and fell through to the session one.
    expect(await res.json()).toEqual({ error: "Unauthorized" });
  });
});
