import { describe, expect, it } from "vitest";
import { isSafeProjectPath } from "./paths";

describe("isSafeProjectPath", () => {
  it("accepts plain relative paths", () => {
    expect(isSafeProjectPath("main.tex")).toBe(true);
    expect(isSafeProjectPath("chapters/intro.tex")).toBe(true);
    expect(isSafeProjectPath("figs/plot-1.png")).toBe(true);
  });
  it("rejects traversal, absolute paths and control characters", () => {
    expect(isSafeProjectPath("../etc/passwd")).toBe(false);
    expect(isSafeProjectPath("a/../../b")).toBe(false);
    expect(isSafeProjectPath("/etc/passwd")).toBe(false);
    expect(isSafeProjectPath("a\\b.tex")).toBe(false);
    expect(isSafeProjectPath("a\u0000.tex")).toBe(false);
    expect(isSafeProjectPath("")).toBe(false);
    expect(isSafeProjectPath("a//b")).toBe(false);
    expect(isSafeProjectPath("./a")).toBe(false);
  });
  it("rejects paths over 255 chars per segment or 1024 total", () => {
    expect(isSafeProjectPath("a".repeat(256) + ".tex")).toBe(false);
    expect(isSafeProjectPath(Array(20).fill("b".repeat(60)).join("/"))).toBe(false);
  });
});
