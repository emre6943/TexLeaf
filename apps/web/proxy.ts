import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/session-constants";

// The page/API gate. It checks only that a session cookie is PRESENT: the proxy
// runs on an edge-style runtime with no database, so it cannot look the session
// up. Every route handler and server component that needs the user calls
// `requireUser` / `getUserFromCookie`, which does the real lookup — a stale or
// forged cookie gets past the proxy and is rejected there.
// State-changing methods we require a same-origin check for (CSRF defense beyond
// SameSite=Lax).
const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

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
  url.search = `?next=${encodeURIComponent(pathname)}`;
  return NextResponse.redirect(url);
}

// Gate everything except Next's static asset pipeline.
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
