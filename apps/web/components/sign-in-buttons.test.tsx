// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }) }));

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.resetModules();
});

/**
 * `lib/firebase-client` snapshots the NEXT_PUBLIC_* vars into a module-scope
 * `config` object at import time, so stubbing the env is only half the job — the
 * module has to be re-imported afterwards. (Skip the reset and this test passes or
 * fails depending on what happens to be in the environment: inside the Docker
 * image, Docker exposes the build ARGs to RUN steps, so the vars ARE set and a
 * stub-only version of this test failed there and nowhere else.)
 */
async function renderWithFirebase(vars: Record<string, string>) {
  for (const [k, v] of Object.entries(vars)) vi.stubEnv(k, v);
  vi.resetModules();
  const { SignInButtons } = await import("./sign-in-buttons");
  render(<SignInButtons next={null} />);
}

describe("SignInButtons", () => {
  it("says so instead of rendering a dead button when Firebase is unconfigured", async () => {
    // Exactly the production failure the Dockerfile ARGs exist to prevent: empty
    // NEXT_PUBLIC_* values. The component must not offer a button that cannot work.
    await renderWithFirebase({
      NEXT_PUBLIC_FIREBASE_API_KEY: "",
      NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "",
      NEXT_PUBLIC_FIREBASE_PROJECT_ID: "",
      NEXT_PUBLIC_FIREBASE_APP_ID: "",
    });

    expect(screen.getByText("Sign-in is not configured on this deployment.")).toBeTruthy();
    expect(screen.queryByText("Continue with Google")).toBeNull();
  });

  it("renders the Google button once it is configured", async () => {
    await renderWithFirebase({
      NEXT_PUBLIC_FIREBASE_API_KEY: "k",
      NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "d",
      NEXT_PUBLIC_FIREBASE_PROJECT_ID: "p",
      NEXT_PUBLIC_FIREBASE_APP_ID: "a",
    });

    expect(screen.getByText("Continue with Google")).toBeTruthy();
  });
});
