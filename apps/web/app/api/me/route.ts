import { NextResponse } from "next/server";
import { publicUser, withUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const GET = withUser(async (_req, user) => NextResponse.json({ user: publicUser(user) }));
