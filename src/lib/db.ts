import "server-only";
import { SCHEMA_SQL } from "./schema";
import { randomBytes } from "node:crypto";
import { SANDBOX_TEMPLATES, seed, type SandboxTemplate } from "./seed";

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
      else {
        // A demo business added after the first boot gets its shared ledger now.
        const have = new Set(((await run("SELECT id FROM businesses WHERE id = ANY($1::text[])", [[...SANDBOX_TEMPLATES]])) as { id: string }[]).map((r) => r.id));
        for (const template of SANDBOX_TEMPLATES) if (!have.has(template)) await seed(run, { only: template, boot: true });
      }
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

// Deleting a demo owner cascades through its cluster, synthetic businesses,
// memberships and ledgers. Event tables lack FKs, so collect all affected ids
// from the same statement snapshot, including members who left the cluster.
async function wipeBusiness(businessId: string, sandboxOnly: boolean) {
  await q(
    `WITH removed AS (
       DELETE FROM businesses WHERE id = $1 AND (NOT $2 OR sandbox_of IS NOT NULL)
         AND synthetic_cluster_id IS NULL RETURNING id
     ), affected AS (
       SELECT id FROM removed UNION ALL
       SELECT b.id FROM businesses b JOIN clusters c ON c.id = b.synthetic_cluster_id
       JOIN removed r ON r.id = c.demo_owner_id
     ), events AS (
       DELETE FROM ai_events WHERE business_id IN (SELECT id FROM affected)
     )
     DELETE FROM audit_log WHERE business_id IN (SELECT id FROM affected)`,
    [businessId, sandboxOnly],
  );
}

/**
 * Restores one business to its seeded state. A sandbox is reseeded under the
 * same id, so the visitor's session keeps working; other businesses and other
 * visitors' sandboxes are untouched.
 */
export async function resetDemo(businessId: string): Promise<void> {
  const s = state();
  await s.ready;
  const row = (await s.run(`SELECT id, sandbox_of FROM businesses WHERE id = $1`, [businessId]))[0] as { id: string; sandbox_of: string | null } | undefined;
  const template = (row?.sandbox_of ?? businessId) as SandboxTemplate;
  if (!SANDBOX_TEMPLATES.includes(template)) return;
  const suffix = row?.sandbox_of ? businessId.slice(template.length + 1) : undefined;
  await wipeBusiness(businessId, false);
  await seed(s.run, { only: template, suffix });
}

/** A private copy of a demo business for one visitor. Returns its id. */
export async function createSandbox(template: SandboxTemplate): Promise<string> {
  const s = state();
  await s.ready;
  const suffix = randomBytes(6).toString("base64url").replace(/[^A-Za-z0-9]/g, "x");
  const businessId = `${template}_${suffix}`;
  // Seed inserts the business first. Clean up partial seeds, but never drop
  // an existing sandbox if the initial insert itself failed (e.g. duplicate id).
  let inserted = false;
  try {
    await seed(async (sql, params) => {
      const rows = await s.run(sql, params);
      if (sql.startsWith("INSERT INTO businesses ")) inserted = true;
      return rows;
    }, { only: template, suffix });
    return businessId;
  } catch (error) {
    if (inserted) await dropSandbox(businessId);
    throw error;
  }
}

/** Removes one sandbox (used by the guard lab's throwaway copies). */
export async function dropSandbox(businessId: string): Promise<void> {
  await wipeBusiness(businessId, true);
}

/** Drops sandboxes older than `hours` (called by the daily tick). */
export async function pruneSandboxes(hours = 48): Promise<number> {
  const s = state();
  await s.ready;
  const old = (await s.run(`SELECT id FROM businesses WHERE synthetic_cluster_id IS NULL AND sandbox_of IS NOT NULL AND created_at < now() - ($1::int * interval '1 hour')`, [hours])) as { id: string }[];
  for (const b of old) await dropSandbox(b.id);
  return old.length;
}

export async function sandboxCount(): Promise<number> {
  const s = state();
  await s.ready;
  const r = (await s.run(`SELECT count(*)::int AS n FROM businesses WHERE synthetic_cluster_id IS NULL AND sandbox_of IS NOT NULL`)) as { n: number }[];
  return Number(r[0]?.n ?? 0);
}
