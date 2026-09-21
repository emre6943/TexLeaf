import { expect, it } from "vitest";
import { isSafeProjectPath } from "@texleaf/shared";

it("web can import the shared package", () => {
  expect(isSafeProjectPath("main.tex")).toBe(true);
});
