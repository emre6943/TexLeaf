import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

// Readiness probe: liveness (/api/health) PLUS a real DB round trip. NOT used by
// the Docker HEALTHCHECK on purpose — a DB blip must never restart-loop the app
// container (see /api/health). Point EXTERNAL monitoring (Uptime Kuma) here so a
// dead DATABASE_URL is visible as an alert instead of a "healthy" container that
// 500s every real request. Allowlisted past the auth gate in proxy.ts.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await db.execute(sql`select 1`);
    return NextResponse.json({ status: "ok", db: "ok" });
  } catch {
    // No error detail: unauthenticated endpoint, keep internals private.
    return NextResponse.json({ status: "degraded", db: "unreachable" }, { status: 503 });
  }
}
