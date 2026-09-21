import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/session-constants";

// The page/API gate. It checks only that a session cookie is PRESENT: the proxy
// runs on an edge-style runtime with no database, so it cannot look the session
// up. Every route handler and server component that needs the user calls
// `withUser` / `getUserFromCookie`, which does the real lookup — a stale or
// forged cookie gets past the proxy and is rejected there.
// State-changing methods we require a same-origin check for (CSRF defense beyond
// SameSite=Lax).
const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Length-independent-ish equality. `===` on a secret leaks its prefix through
 * timing; `node:crypto.timingSafeEqual` is unavailable here by design (see
 * lib/session-constants.ts), so compare every character unconditionally.
 */
function secretMatches(given: string, expected: string): boolean {
  if (given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < given.length; i++) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Service-to-service surface (plan 3: the Hocuspocus sync service calls these).
  // A shared secret in `x-internal-secret` is the only key. If INTERNAL_SECRET is
  // unset the prefix is closed entirely rather than open — an unconfigured deploy
  // must not expose internal routes to the internet.
  //
  // Note for plan 3: a valid secret gets past THIS check and then still meets the
  // session-cookie gate below. When the sync service lands, add the prefix to the
  // logged-out allowlist so a secret-authenticated, cookie-less call can proceed.
  if (pathname.startsWith("/api/internal/")) {
    const expected = process.env.INTERNAL_SECRET;
    const given = req.headers.get("x-internal-secret");
    if (!expected || !given || !secretMatches(given, expected)) {
      return NextResponse.json({ error: "Internal endpoint." }, { status: 401 });
    }
  }

  // CSRF: a cross-origin browser POST/PUT/DELETE to an API route is rejected. Only
  // fires when an Origin header is present AND its host differs from the request
  // host, so same-origin browser calls and non-browser clients (no Origin) are
  // unaffected. Each mutating route re-checks with `originAllowed` against
  // APP_ORIGIN, which is stricter (scheme included).
  if (pathname.startsWith("/api/") && MUTATING_METHODS.has(req.method)) {
    const origin = req.headers.get("origin");
    const secFetchSite = req.headers.get("sec-fetch-site");
    if (origin) {
      let originHost: string | null = null;
      try {
        originHost = new URL(origin).host;
      } catch {
        originHost = null;
      }
      const host = req.headers.get("host");
      if (originHost === null || originHost !== host) {
        return NextResponse.json({ error: "Cross-origin request blocked." }, { status: 403 });
      }
    } else if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "same-site") {
      return NextResponse.json({ error: "Cross-site request blocked." }, { status: 403 });
    }
  }

  // The login page, the support page, the auth endpoints and the health probes
  // must stay reachable while logged out (the Docker/Coolify probe and external
  // monitoring are unauthenticated). /api/health/ready leaks nothing (see its route).
  if (
    pathname === "/login" ||
    pathname === "/support" ||
    pathname === "/api/health" ||
    pathname === "/api/health/ready" ||
    pathname.startsWith("/api/auth/")
  ) {
    return NextResponse.next();
  }

  const hasCookie = Boolean(req.cookies.get(SESSION_COOKIE)?.value);
  if (hasCookie) return NextResponse.next();

  // APIs get a clean 401; pages get redirected to the branded login (with a return path).
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  // The query string is part of where the user was going — `/p/x?tab=log` must come
  // back as `/p/x?tab=log`, not `/p/x`. It is encoded whole into one `next` param.
  url.search = `?next=${encodeURIComponent(pathname + req.nextUrl.search)}`;
  return NextResponse.redirect(url);
}

// Gate everything except Next's static asset pipeline.
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
