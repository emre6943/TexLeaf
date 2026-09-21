/**
 * A project-relative file path as users may create it: `chapters/intro.tex`.
 *
 * What is allowed, and why (controller ruling, 2026-09-21). The first cut was
 * `[A-Za-z0-9][A-Za-z0-9._-]*`, which quietly rejected three things real LaTeX
 * projects contain:
 *
 * - **Unicode.** `figür.tex` and `图.tex` are ordinary filenames, and TexLeaf is
 *   for people whose papers are not in English. Letters and digits are matched by
 *   the Unicode properties `\p{L}` and `\p{N}`, not by an ASCII range.
 * - **Spaces inside a segment.** `Figure 1.png` is what a download gives you.
 *   Spaces are allowed in the middle only — a leading or trailing space is
 *   invisible in every UI and makes two files look identical, so it is rejected.
 * - **A leading `_` or `.`.** `_minted-main/` is created by the `minted` package
 *   and `.latexmkrc` configures the build. A leading `-` is still rejected: it
 *   turns a filename into an option the first time anything shells out.
 *
 * What is still rejected is unchanged, and is the part that matters: absolute
 * paths, `.` and `..` segments, backslashes, NUL and every other control
 * character, empty segments (`a//b`), segments over 255 characters, and paths
 * over 1024 characters. Those are the escapes a compiler or a storage key could
 * be turned into; the relaxations above are cosmetic by comparison.
 */
const CONTROL = /[\u0000-\u001f\u007f]/;
const SEGMENT = /^[\p{L}\p{N}_.][\p{L}\p{N}_.\- ]{0,254}$/u;

function segmentOk(s: string): boolean {
  if (s === "." || s === "..") return false;
  if (s.endsWith(" ")) return false; // leading space is excluded by the first char class
  return SEGMENT.test(s);
}

export function isSafeProjectPath(path: string): boolean {
  if (path.length === 0 || path.length > 1024) return false;
  if (path.includes("\\") || CONTROL.test(path)) return false;
  if (path.startsWith("/")) return false;
  return path.split("/").every(segmentOk);
}
