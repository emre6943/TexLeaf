import { createHash, randomBytes } from "node:crypto";

export const SESSION_COOKIE = "texleaf_session";
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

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
