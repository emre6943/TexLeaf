import "dotenv/config";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

// Session-level advisory lock key for "the migrator is running". Drizzle's
// node-postgres migrator takes NO lock of its own, so during a Coolify rolling
// deploy the new container's migrate can race the old one's (or a second
// replica's) — both see a migration as unapplied and one crashes on duplicate
// DDL, crash-looping the deploy. Serializing on this lock makes the loser wait
// and then no-op. Arbitrary constant; must simply be unique within this DB.
const MIGRATE_LOCK_KEY = 7264_2026;

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  // The advisory lock is session-scoped, so both the lock and the migration must
  // run on the SAME connection — a pool query could hop connections.
  const client = await pool.connect();
  try {
    await client.query("select pg_advisory_lock($1)", [MIGRATE_LOCK_KEY]);
    const db = drizzle(client);
    await migrate(db, { migrationsFolder: "./drizzle" });
    await client.query("select pg_advisory_unlock($1)", [MIGRATE_LOCK_KEY]);
  } finally {
    client.release();
  }
  await pool.end();
  console.log("✓ migrations applied");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
