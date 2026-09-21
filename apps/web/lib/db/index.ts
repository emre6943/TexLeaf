import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

type Db = NodePgDatabase<typeof schema>;

const globalForDb = globalThis as unknown as {
  __texleafPool?: Pool;
  __texleafDb?: Db;
};

function createPool(): Pool {
  const connectionString = process.env.DATABASE_URL;
  // Checked here (on first real DB use) rather than at import time, so `pnpm build`
  // — which loads route modules for page-data collection without a DB — doesn't trip
  // on a missing var. The first query gets a clear message instead of a confusing
  // "connect ECONNREFUSED undefined".
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. Copy .env.example and run `./restart.sh` (or `pnpm db:migrate`).",
    );
  }

  const pool = new Pool({
    connectionString,
    // Internal single-tenant tool — a small pool is plenty and keeps us well under
    // Postgres' connection cap even with hot-reload in dev.
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });
  // An idle client erroring (e.g. the DB restarts) emits 'error' on the pool; with
  // no handler that becomes an uncaught exception and crashes the process. Log and
  // let pg evict the bad client instead.
  pool.on("error", (err) => {
    console.error("Unexpected Postgres pool error (idle client)", err);
  });
  return pool;
}

function getDb(): Db {
  if (globalForDb.__texleafDb) return globalForDb.__texleafDb;
  const pool = globalForDb.__texleafPool ?? createPool();
  const instance = drizzle(pool, { schema, casing: "snake_case" });
  // Cache unconditionally. The Proxy below calls getDb() on EVERY property access,
  // so without caching in production (where the module loads once and the old
  // NODE_ENV guard skipped caching) every query would open a brand-new Pool and
  // leak connections. Caching on globalThis is a process-lifetime singleton and is
  // also what keeps dev HMR from spawning duplicate pools.
  globalForDb.__texleafPool = pool;
  globalForDb.__texleafDb = instance;
  return instance;
}

// Lazy `db`: the pool + connection check are deferred to the first property access
// (i.e. the first query), so importing this module never opens a connection. This
// keeps `pnpm build`/typecheck DB-free while still failing loudly on real use.
export const db = new Proxy({} as Db, {
  get(_target, prop, receiver) {
    return Reflect.get(getDb() as object, prop, receiver);
  },
}) as Db;

export { schema };
