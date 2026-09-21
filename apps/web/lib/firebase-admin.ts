import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

let app: App | null = null;

function adminApp(): App {
  if (app) return app;
  const b64 = process.env.FIREBASE_SERVICE_ACCOUNT_B64;
  if (!b64) throw new Error("FIREBASE_SERVICE_ACCOUNT_B64 is not set.");
  const json = JSON.parse(Buffer.from(b64, "base64").toString("utf8")) as {
    project_id: string;
    client_email: string;
    private_key: string;
  };
  app =
    getApps()[0] ??
    initializeApp({
      credential: cert({ projectId: json.project_id, clientEmail: json.client_email, privateKey: json.private_key }),
    });
  return app;
}

export type VerifiedIdentity = { uid: string; email: string; name: string; picture: string | null };

export async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedIdentity> {
  // checkRevoked=true costs one extra round trip; a stolen ID token is short-lived
  // anyway, and the app's own session is what we revoke, so keep it false.
  const decoded = await getAuth(adminApp()).verifyIdToken(idToken);
  if (!decoded.email) throw new Error("Firebase identity has no email.");
  // An unverified email is an unowned email. Firebase will happily mint a token
  // for one, and plan 2 shares projects BY email — accepting `false` here would
  // let anyone claim someone else's address and receive their shares. `undefined`
  // is allowed through: Google and Apple both set the claim, and a provider that
  // omits it entirely is not asserting the address is unverified.
  if (decoded.email_verified === false) throw new Error("Firebase email is not verified.");
  return {
    uid: decoded.uid,
    email: decoded.email,
    name: decoded.name ?? decoded.email.split("@")[0],
    picture: decoded.picture ?? null,
  };
}
