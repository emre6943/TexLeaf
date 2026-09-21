/**
 * CSRF guard. A SameSite=Lax cookie still rides on a top-level cross-site POST
 * form and on any request from a sibling `*.versesoftware.org` app, so mutating
 * routes require the Origin to be exactly ours. Non-browser clients send no
 * Origin and no fetch metadata; they are allowed here and authenticated later.
 */
export function originAllowed(req: { headers: Headers }, appOrigin: string): boolean {
  const origin = req.headers.get("origin");
  if (origin !== null) return origin === appOrigin;
  const site = req.headers.get("sec-fetch-site");
  if (site === null) return true;
  return site === "same-origin" || site === "same-site" || site === "none";
}
