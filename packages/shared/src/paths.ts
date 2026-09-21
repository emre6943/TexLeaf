/**
 * A project-relative file path as users may create it: `chapters/intro.tex`.
 * Rejects anything the compiler could turn into an escape (`..`, absolute,
 * backslashes, NUL) and anything Postgres or R2 would choke on (length).
 */
const SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]{0,254}$/;

export function isSafeProjectPath(path: string): boolean {
  if (path.length === 0 || path.length > 1024) return false;
  if (path.includes("\\") || path.includes("\u0000")) return false;
  if (path.startsWith("/")) return false;
  const segments = path.split("/");
  return segments.every((s) => s !== "." && s !== ".." && SEGMENT.test(s));
}
