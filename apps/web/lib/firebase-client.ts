/**
 * Firebase, loaded only when someone actually signs in.
 *
 * A static top-level `import "firebase/app"` + `import "firebase/auth"` here would
 * put ~100KB gzipped of SDK into the bundle of every route that touches this
 * module — including the page loads that never reach a sign-in button.
 *
 * `firebaseConfigured()` stays synchronous and SDK-free: it only reads env vars,
 * and the login screen calls it during render to pick its copy.
 *
 * (Copied from Merak's `merak-web/lib/firebase.ts`, with `signInWithGoogleIdToken`
 * renamed to `signInWithGoogle` and Apple added.)
 */
import type { FirebaseApp } from "firebase/app";
import type { Auth } from "firebase/auth";

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export function firebaseConfigured(): boolean {
  return Boolean(config.apiKey && config.authDomain && config.projectId && config.appId);
}

let app: FirebaseApp | null = null;
let auth: Auth | null = null;

async function ensureAuth(): Promise<Auth> {
  if (!firebaseConfigured()) {
    throw new Error("Firebase is not configured (missing NEXT_PUBLIC_FIREBASE_* env vars).");
  }
  if (!auth) {
    const [{ getApps, initializeApp }, { getAuth }] = await Promise.all([
      import("firebase/app"),
      import("firebase/auth"),
    ]);
    app = app ?? getApps()[0] ?? initializeApp(config as Required<typeof config>);
    auth = getAuth(app);
  }
  return auth;
}

export async function signInWithGoogle(): Promise<string> {
  const [a, { GoogleAuthProvider, signInWithPopup }] = await Promise.all([
    ensureAuth(),
    import("firebase/auth"),
  ]);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const cred = await signInWithPopup(a, provider);
  return cred.user.getIdToken();
}

export async function signInWithApple(): Promise<string> {
  const [a, { OAuthProvider, signInWithPopup }] = await Promise.all([ensureAuth(), import("firebase/auth")]);
  const provider = new OAuthProvider("apple.com");
  provider.addScope("email");
  provider.addScope("name");
  const cred = await signInWithPopup(a, provider);
  return cred.user.getIdToken();
}

export async function firebaseSignOut(): Promise<void> {
  if (!firebaseConfigured()) return;
  /* Nothing to sign out of if the SDK was never loaded — loading 100KB to no-op
     would be absurd. */
  if (!auth) return;
  const { signOut } = await import("firebase/auth");
  await signOut(auth);
}
