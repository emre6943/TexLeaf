import { NextResponse } from "next/server";

// Liveness probe for the Docker/Coolify healthcheck. Deliberately dependency-free
// (no DB query): it answers "is the Next server up and serving?", nothing more, so a
// transient DB blip can't mark the container unhealthy and trigger a restart loop.
// Allowlisted past the auth gate in proxy.ts — the probe runs unauthenticated.
export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({ status: "ok" });
}
