import "dotenv/config";
import { beforeAll, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { assertLocalTestDb } from "./guard";

beforeAll(() => {
  assertLocalTestDb();
});

it("migrations applied: users and sessions exist and cascade", async () => {
  await db.execute(sql`select 1`);
  const [u] = await db
    .insert(schema.users)
    .values({ firebaseUid: `t-${Date.now()}`, email: "t@example.com", displayName: "T" })
    .returning();
  // finally, so a failed assertion still leaves the dev database clean.
  try {
    await db.insert(schema.sessions).values({
      userId: u.id,
      tokenHash: `h-${Date.now()}`,
      expiresAt: new Date(Date.now() + 1000),
    });
    await db.delete(schema.users).where(sql`${schema.users.id} = ${u.id}`);
    const rows = await db.select().from(schema.sessions).where(sql`${schema.sessions.userId} = ${u.id}`);
    expect(rows).toHaveLength(0);
  } finally {
    await db.delete(schema.users).where(sql`${schema.users.id} = ${u.id}`);
  }
});
