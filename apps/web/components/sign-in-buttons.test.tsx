// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { SignInButtons } from "./sign-in-buttons";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }) }));

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("SignInButtons", () => {
  it("says so instead of rendering a dead button when Firebase is unconfigured", () => {
    // This is exactly the production failure the Dockerfile ARGs exist to prevent:
    // empty NEXT_PUBLIC_* values. The component must not render a button that
    // cannot work.
    //
    // The stubs pin the intent rather than do the work: lib/firebase-client reads
    // these at module scope, and the unit config loads no .env, so they are already
    // empty here. Anything that changes that — a setup file, a loaded .env — makes
    // these lines load-bearing.
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_API_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN", "");
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID", "");
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_APP_ID", "");

    render(<SignInButtons next={null} />);

    expect(screen.getByText("Sign-in is not configured on this deployment.")).toBeTruthy();
    expect(screen.queryByText("Continue with Google")).toBeNull();
  });
});
