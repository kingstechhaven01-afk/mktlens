import "server-only";
import path from "node:path";
import * as schema from "./schema";

// DATABASE_URL set (e.g. Supabase)  -> real Postgres.
// Not set (local, personal use)      -> embedded Postgres (PGlite) stored in ./.data
type DB = Awaited<ReturnType<typeof init>>;
let dbPromise: Promise<DB> | null = null;

async function init() {
  const migrationsFolder = path.join(process.cwd(), "drizzle");
  if (process.env.DATABASE_URL) {
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    const postgres = (await import("postgres")).default;
    const client = postgres(process.env.DATABASE_URL, { prepare: false, max: 5 });
    const db = drizzle(client, { schema });
    await migrate(db, { migrationsFolder });
    return db as unknown as ReturnType<typeof import("drizzle-orm/pglite").drizzle<typeof schema>>;
  }
  if (process.env.VERCEL) throw new Error("DATABASE_URL is not set in the Vercel project settings.");
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const dir = path.join(process.cwd(), ".data", "pg");
  (await import("node:fs")).mkdirSync(path.dirname(dir), { recursive: true });
  const client = new PGlite(dir);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder });
  return db;
}

export function getDb() {
  if (!dbPromise) dbPromise = init().catch((e) => { dbPromise = null; throw e; }); // retry on next request
  return dbPromise;
}

export { schema };
