import { NextResponse } from "next/server";
import { deleteSessionByToken, readSessionCookie } from "@/lib/auth";
import { SESSION_COOKIE, cookieOptions } from "@/lib/session";
import { originAllowed } from "@/lib/origin";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!originAllowed(req, process.env.APP_ORIGIN ?? "")) {
    return NextResponse.json({ error: "Cross-origin request blocked." }, { status: 403 });
  }
  const token = readSessionCookie(req.headers.get("cookie"));
  if (token) await deleteSessionByToken(token);
  const res = new NextResponse(null, { status: 204 });
  res.cookies.set(SESSION_COOKIE, "", { ...cookieOptions(new Date(0)), maxAge: 0 });
  return res;
}
