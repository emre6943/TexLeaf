/**
 * The two session values that `proxy.ts` needs. They live apart from
 * `lib/session.ts` on purpose: that module imports `node:crypto` at module scope,
 * and the proxy runs on an edge-style runtime where pulling Node built-ins in is
 * at best wasteful and at worst fatal. Nothing here has any dependency at all.
 */
export const SESSION_COOKIE = "texleaf_session";
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
