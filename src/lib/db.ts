import "server-only";
import { SCHEMA_SQL } from "./schema";
import { seed } from "./seed";

/**
 * Tiny database adapter.
 * - Production (Render): Postgres through `pg`, using DATABASE_URL.
 * - Local dev: embedded Postgres (PGlite) stored in ./.data/pglite.
 * Both speak the same SQL, so the rest of the code never branches.
 */
export type Row = Record<string, unknown>;
type Runner = (sql: string, params?: unknown[]) => Promise<Row[]>;

type DbState = { run: Runner; ready: Promise<void> };
const g = globalThis as unknown as { __bakayaDb?: DbState };

async function makeRunner(): Promise<Runner> {
  // Cross-region Render setup: build the external TLS endpoint from parts the
  // Blueprint injects, so no connection string is ever copied by hand.
  if (process.env.PGHOST && process.env.PGHOST_SUFFIX) {
    const { Pool } = await import("pg");
    const pool = new Pool({
      host: `${process.env.PGHOST}${process.env.PGHOST_SUFFIX}`,
      port: Number(process.env.PGPORT || 5432),
      user: process.env.PGUSER,
      password: process.env.PGPASSWORD,
      database: process.env.PGDATABASE,
      ssl: true, // verifies the server certificate
      max: 5,
    });
    return async (sql, params = []) => (await pool.query(sql, params as unknown[])).rows as Row[];
  }
  const url = process.env.DATABASE_URL;
  if (url) {
    const { Pool } = await import("pg");
    // Render's internal connection string runs on the private network. When an
    // external URL is used, add ?sslmode=require to it and pg verifies the cert.
    const pool = new Pool({ connectionString: url, max: 5 });
    return async (sql, params = []) => (await pool.query(sql, params as unknown[])).rows as Row[];
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = process.env.PGLITE_DIR || "./.data/pglite";
  const { mkdirSync } = await import("node:fs");
  mkdirSync(dir, { recursive: true });
  const db = new PGlite(dir);
  await db.waitReady;
  return async (sql, params = []) => (await db.query(sql, params as unknown[])).rows as Row[];
}

function state(): DbState {
  if (!g.__bakayaDb) {
    let run: Runner | null = null;
    const ready = (async () => {
      run = await makeRunner();
      for (const stmt of SCHEMA_SQL.split(";\n").map((s) => s.trim()).filter(Boolean)) {
        await run(stmt);
      }
      const existing = await run("SELECT count(*)::int AS n FROM businesses");
      if (Number(existing[0]?.n ?? 0) === 0) await seed(run);
    })();
    // If boot fails (database not reachable yet), forget the attempt so the next request retries.
    ready.catch(() => {
      if (g.__bakayaDb?.ready === ready) g.__bakayaDb = undefined;
    });
    g.__bakayaDb = {
      ready,
      run: async (sql, params) => {
        await ready;
        return run!(sql, params);
      },
    };
  }
  return g.__bakayaDb;
}

export async function q<T = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
  return (await state().run(sql, params)) as T[];
}

export async function one<T = Row>(sql: string, params: unknown[] = []): Promise<T | null> {
  const rows = await q<T>(sql, params);
  return rows[0] ?? null;
}

/** Drop all data and reseed. Used by the demo reset endpoint. */
export async function resetDemo(): Promise<void> {
  const s = state();
  await s.ready;
  const tables = ["webhook_events", "statements", "audit_log", "ai_events", "letters", "calls", "messages", "ladder_steps", "invoices", "buyers", "businesses"];
  for (const t of tables) await s.run(`DELETE FROM ${t}`);
  await seed(s.run);
}
