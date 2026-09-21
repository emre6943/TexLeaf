import { createHash, randomBytes } from "node:crypto";

// Re-exported so every server-side caller keeps one import site; `proxy.ts` imports
// them from lib/session-constants directly to stay free of node:crypto.
export { SESSION_COOKIE, SESSION_TTL_MS, sessionCookieName } from "./session-constants";

export function newSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

/**
 * The database stores only this hash, never the token itself, so a leaked dump
 * cannot be replayed as a session.
 */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function cookieOptions(expires: Date, nodeEnv: string = process.env.NODE_ENV ?? "development") {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: nodeEnv !== "development",
    expires,
  };
}
