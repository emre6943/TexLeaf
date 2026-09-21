import { describe, expect, it } from "vitest";
import { originAllowed } from "./origin";

const req = (h: Record<string, string>) => ({ headers: new Headers(h) });
const APP = "https://texleaf.versesoftware.org";

describe("originAllowed", () => {
  it("allows the exact app origin", () => {
    expect(originAllowed(req({ origin: APP }), APP)).toBe(true);
  });
  it("rejects sibling subdomains and other schemes", () => {
    expect(originAllowed(req({ origin: "https://merak.versesoftware.org" }), APP)).toBe(false);
    expect(originAllowed(req({ origin: "http://texleaf.versesoftware.org" }), APP)).toBe(false);
  });
  it("without Origin, trusts only same-origin/same-site Sec-Fetch-Site or no fetch metadata", () => {
    expect(originAllowed(req({}), APP)).toBe(true);
    expect(originAllowed(req({ "sec-fetch-site": "same-origin" }), APP)).toBe(true);
    expect(originAllowed(req({ "sec-fetch-site": "cross-site" }), APP)).toBe(false);
  });
});
