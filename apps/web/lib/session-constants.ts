/**
 * The two session values that `proxy.ts` needs. They live apart from
 * `lib/session.ts` on purpose: that module imports `node:crypto` at module scope,
 * and the proxy runs on an edge-style runtime where pulling Node built-ins in is
 * at best wasteful and at worst fatal. Nothing here has any dependency at all.
 */

/**
 * In production the cookie is `__Host-`-prefixed. TexLeaf shares the
 * `versesoftware.org` apex with every other app on the VPS, and any sibling that
 * is compromised can set a `Domain=.versesoftware.org` cookie named
 * `texleaf_session` — the browser then sends two cookies of that name and the
 * server cannot tell which is ours ("cookie tossing"). The `__Host-` prefix is
 * enforced by the browser: such a cookie may only be set with `Secure`, `Path=/`
 * and **no `Domain`**, which makes it unforgeable by a sibling host.
 *
 * Development keeps the plain name because `__Host-` demands `Secure`, and
 * `http://localhost:3013` cannot set a Secure cookie in every browser.
 *
 * This is a deliberate deviation from the spec's flat `texleaf_session`.
 */
export function sessionCookieName(nodeEnv: string | undefined): string {
  return nodeEnv === "production" ? "__Host-texleaf_session" : "texleaf_session";
}

export const SESSION_COOKIE = sessionCookieName(process.env.NODE_ENV);
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
