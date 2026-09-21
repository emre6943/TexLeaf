import { describe, expect, it } from "vitest";
import { isSafeProjectPath } from "./paths";

describe("isSafeProjectPath", () => {
  it("accepts plain relative paths", () => {
    expect(isSafeProjectPath("main.tex")).toBe(true);
    expect(isSafeProjectPath("chapters/intro.tex")).toBe(true);
    expect(isSafeProjectPath("figs/plot-1.png")).toBe(true);
  });
  it("accepts what real LaTeX projects actually contain", () => {
    expect(isSafeProjectPath("Figure 1.png")).toBe(true); // spaces inside a segment
    expect(isSafeProjectPath("_minted-main/x.tex")).toBe(true); // created by the minted package
    expect(isSafeProjectPath(".latexmkrc")).toBe(true); // a leading dot is not a dot segment
    expect(isSafeProjectPath("fig\u00fcr.tex")).toBe(true); // Unicode letters
    expect(isSafeProjectPath("\u56fe.tex")).toBe(true);
  });
  it("rejects traversal, absolute paths and control characters", () => {
    expect(isSafeProjectPath("../etc/passwd")).toBe(false);
    expect(isSafeProjectPath("a/../../b")).toBe(false);
    expect(isSafeProjectPath("/etc/passwd")).toBe(false);
    expect(isSafeProjectPath("a\\b.tex")).toBe(false);
    expect(isSafeProjectPath("a\u0000.tex")).toBe(false);
    expect(isSafeProjectPath("a\tb.tex")).toBe(false);
    expect(isSafeProjectPath("")).toBe(false);
    expect(isSafeProjectPath("a//b")).toBe(false);
    expect(isSafeProjectPath("./a")).toBe(false);
  });
  it("rejects a leading or trailing space, which is invisible in every UI", () => {
    expect(isSafeProjectPath(" leading.tex")).toBe(false);
    expect(isSafeProjectPath("trailing.tex ")).toBe(false);
    expect(isSafeProjectPath("dir /x.tex")).toBe(false);
    // NB: "trailing .tex" IS accepted — that space is internal, like "Figure 1.png".
    expect(isSafeProjectPath("trailing .tex")).toBe(true);
  });
  it("rejects a leading dash, which becomes an option the moment anything shells out", () => {
    expect(isSafeProjectPath("-rf.tex")).toBe(false);
  });
  it("rejects paths over 255 chars per segment or 1024 total", () => {
    expect(isSafeProjectPath("a".repeat(256) + ".tex")).toBe(false);
    expect(isSafeProjectPath(Array(20).fill("b".repeat(60)).join("/"))).toBe(false);
  });
});
