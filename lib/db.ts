import fs from "node:fs";
import path from "node:path";
import type { Pool } from "pg";
import { demoDataEnabled, demoPassword } from "./demo";
import { seedDatabase } from "./seed";

/**
 * Data layer
 * ------------------------------------------------------------------
 * One API, two engines:
 *
 *   • Postgres — used whenever `DATABASE_URL` (or Vercel's `POSTGRES_URL`) is
 *     set. This is the only shape that works on Vercel, where the filesystem is
 *     read-only and `/tmp` is per-instance and ephemeral.
 *   • SQLite — the zero-setup fallback for local development, the e2e suite
 *     (`MESSMATE_TEST_DATA=1`) and the Docker image, so nothing has to run a
 *     database server just to see the app.
 *
 * Everything is async because Postgres is, even though the SQLite branch is
 * synchronous underneath. Statements are written once with `?` placeholders and
 * rewritten to `$1…$n` for Postgres, so `lib/queries.ts` and the actions read the
 * same as they always did.
 *
 * The schema lives in `lib/schema.sql` and is portable between both engines; it
 * is applied on first use (all statements are IF NOT EXISTS) so a fresh Postgres
 * database bootstraps itself. `next.config.ts` traces that file into the
 * deployment bundle.
 */

export type SqlParam = string | number | null;
export type Row = Record<string, unknown>;

/** A query surface: the whole database, or one transaction. */
export type Queryable = {
  all(sql: string, ...params: SqlParam[]): Promise<Row[]>;
  get(sql: string, ...params: SqlParam[]): Promise<Row | undefined>;
  run(sql: string, ...params: SqlParam[]): Promise<void>;
};

const DEFAULT_FILE =
  process.env.MESSMATE_TEST_DATA === "1"
    ? path.join(process.cwd(), "data", "test-messmate.db")
    : path.join(process.cwd(), "data", "messmate.db");

export const DATABASE_FILE = process.env.DATABASE_FILE ?? DEFAULT_FILE;

export const DATABASE_URL = (
  process.env.DATABASE_URL ??
  process.env.POSTGRES_URL ??
  ""
).trim();

export const USING_POSTGRES = DATABASE_URL !== "";

const SCHEMA_FILE = path.join(process.cwd(), "lib", "schema.sql");

/** Arbitrary but stable: makes concurrent cold starts apply the DDL one at a time. */
const SCHEMA_LOCK = 82_001;

type SqliteStatement = {
  all(...params: SqlParam[]): unknown[];
  get(...params: SqlParam[]): unknown;
  run(...params: SqlParam[]): unknown;
};

type SqliteDb = {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
  close(): void;
};

type State = {
  sqlite: SqliteDb | null;
  pool: Pool | null;
  ready: Promise<void> | null;
  queue: Promise<unknown>;
};

const state: State = ((
  globalThis as unknown as { __messmateDataLayer?: State }
).__messmateDataLayer ??= {
  sqlite: null,
  pool: null,
  ready: null,
  queue: Promise.resolve(),
});

function readSchema(): string {
  try {
    return fs.readFileSync(SCHEMA_FILE, "utf8");
  } catch {
    throw new Error(
      `Could not read ${SCHEMA_FILE}. The schema file must ship with the app.`,
    );
  }
}

/** `?` → `$n`, skipping anything inside a string literal. */
function toPostgres(sql: string): string {
  let out = "";
  let placeholders = 0;
  let inString = false;

  for (let index = 0; index < sql.length; index += 1) {
    const char = sql[index];

    if (char === "'") {
      if (inString && sql[index + 1] === "'") {
        out += "''";
        index += 1;
        continue;
      }
      inString = !inString;
      out += char;
      continue;
    }

    if (char === "?" && !inString) {
      placeholders += 1;
      out += `$${placeholders}`;
      continue;
    }

    out += char;
  }

  return out;
}

function sslFor(url: string): { rejectUnauthorized: boolean } | undefined {
  if (/sslmode=disable/i.test(url)) return undefined;

  try {
    const { hostname } = new URL(url);
    if (["localhost", "127.0.0.1", "::1", "host.docker.internal"].includes(hostname)) {
      return undefined;
    }
  } catch {
    // Not a URL we can parse: let the driver complain where it matters.
  }

  // Hosted providers (Neon, Supabase, Vercel Postgres) terminate TLS with
  // certificates node does not ship a root for; the connection is still TLS.
  return { rejectUnauthorized: false };
}

async function pool(): Promise<Pool> {
  if (state.pool) return state.pool;

  const { Pool: PostgresPool } = await import("pg");
  const created = new PostgresPool({
    connectionString: DATABASE_URL,
    max: Number(process.env.PG_POOL_MAX ?? 3),
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
    ssl: sslFor(DATABASE_URL),
  });

  // An idle client dropped by the provider must not crash the function.
  created.on("error", (error: Error) => {
    console.error(`[messmate] postgres pool error: ${error.message}`);
  });

  state.pool = created;
  return created;
}

async function sqlite(): Promise<SqliteDb> {
  if (state.sqlite) return state.sqlite;

  fs.mkdirSync(path.dirname(DATABASE_FILE), { recursive: true });

  // process.getBuiltinModule keeps the bundler out of it: `node:sqlite` is only
  // present on the SQLite deployments, and Postgres builds never resolve it.
  const builtin = (
    process as unknown as {
      getBuiltinModule?: (id: string) => unknown;
    }
  ).getBuiltinModule;

  if (!builtin) {
    throw new Error(
      "This Node runtime has no process.getBuiltinModule. Set DATABASE_URL to use Postgres instead.",
    );
  }

  const { DatabaseSync } = builtin("node:sqlite") as {
    DatabaseSync: new (file: string) => unknown;
  };

  const db = new DatabaseSync(DATABASE_FILE) as unknown as SqliteDb;
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    PRAGMA synchronous = NORMAL;
  `);

  state.sqlite = db;
  return db;
}

async function rawAll(sql: string, params: SqlParam[]): Promise<Row[]> {
  if (USING_POSTGRES) {
    const client = await pool();
    const result = await client.query(toPostgres(sql), params);
    return result.rows as Row[];
  }

  const db = await sqlite();
  return db.prepare(sql).all(...params) as Row[];
}

async function rawGet(
  sql: string,
  params: SqlParam[],
): Promise<Row | undefined> {
  if (USING_POSTGRES) {
    const client = await pool();
    const result = await client.query(toPostgres(sql), params);
    return result.rows[0] as Row | undefined;
  }

  const db = await sqlite();
  return db.prepare(sql).get(...params) as Row | undefined;
}

async function rawRun(sql: string, params: SqlParam[]): Promise<void> {
  if (USING_POSTGRES) {
    const client = await pool();
    await client.query(toPostgres(sql), params);
    return;
  }

  const db = await sqlite();
  db.prepare(sql).run(...params);
}

const rawQueryable: Queryable = {
  all: (sql, ...params) => rawAll(sql, params),
  get: (sql, ...params) => rawGet(sql, params),
  run: (sql, ...params) => rawRun(sql, params),
};

/**
 * `users.mess_id` became optional when signup stopped asking for a mess. The DDL
 * above only creates tables, so a database made before that change keeps its
 * NOT NULL constraint and has to be relaxed once: an ALTER on Postgres, a table
 * rebuild on SQLite (which cannot drop a constraint in place).
 */
async function relaxMessId(): Promise<void> {
  const db = await sqlite();
  const columns = db.prepare("PRAGMA table_info(users)").all() as {
    name: string;
    notnull: number;
  }[];

  const column = columns.find((entry) => entry.name === "mess_id");
  if (!column || column.notnull === 0) return;

  // Foreign keys stay off for the rebuild: other tables reference users(id),
  // and dropping it with enforcement on would fail.
  db.exec("PRAGMA foreign_keys = OFF");
  try {
    db.exec("BEGIN IMMEDIATE");
    db.exec(`
      CREATE TABLE users_relaxed (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL,
        name TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('student', 'admin')),
        mess_id TEXT REFERENCES messes(id),
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      INSERT INTO users_relaxed (id, email, name, role, mess_id, password_hash, created_at)
        SELECT id, email, name, role, mess_id, password_hash, created_at FROM users;
      DROP TABLE users;
      ALTER TABLE users_relaxed RENAME TO users;
      CREATE UNIQUE INDEX IF NOT EXISTS users_email ON users(lower(email));
      CREATE INDEX IF NOT EXISTS users_mess ON users(mess_id);
      COMMIT;
    `);
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  } finally {
    db.exec("PRAGMA foreign_keys = ON");
  }
}

/**
 * A mess name is how a mess is recognised in the public directory, so two messes
 * cannot share one (ignoring case and spacing). This index is created here, not
 * in `lib/schema.sql`, because the schema is applied unattended: a database that
 * predates the rule can already hold duplicates, and a statement that fails
 * there would take every request down. The index is attempted on each start and
 * skipped, with a warning naming the duplicates, until they are renamed.
 */
const UNIQUE_MESS_NAME_INDEX =
  "CREATE UNIQUE INDEX IF NOT EXISTS messes_name_unique ON messes(lower(name))";

async function createUniqueMessNameIndex(
  exec: (sql: string) => Promise<unknown>,
): Promise<void> {
  try {
    await exec(UNIQUE_MESS_NAME_INDEX);
    return;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    const duplicates = await duplicateMessNames();

    console.warn(
      `[messmate] Mess names could not be made unique (${reason}).` +
        (duplicates.length
          ? ` Rename these duplicates and the index is created on the next start: ${duplicates.join(", ")}.`
          : " The index will be retried on the next start."),
    );
  }
}

/** The names the unique index above would reject, for the warning it logs. */
async function duplicateMessNames(): Promise<string[]> {
  const rows = await rawAll(
    `SELECT lower(name) AS name, COUNT(*) AS total
       FROM messes
      GROUP BY lower(name)
     HAVING COUNT(*) > 1
      ORDER BY name`,
    [],
  ).catch(() => [] as Row[]);

  return rows
    .slice(0, 5)
    .map((row) => `"${String(row.name)}" ×${Number(row.total)}`);
}

async function applySchema(): Promise<void> {
  if (!USING_POSTGRES) {
    const db = await sqlite();
    db.exec(readSchema());
    await relaxMessId();
    await createUniqueMessNameIndex(async (sql) => db.exec(sql));
    return;
  }

  const client = await (await pool()).connect();
  try {
    await client.query("SELECT pg_advisory_lock($1)", [SCHEMA_LOCK]);
    await client.query(readSchema());
    await client.query("ALTER TABLE users ALTER COLUMN mess_id DROP NOT NULL");
    // Inside the lock, so two cold starts cannot race the index into existence.
    await createUniqueMessNameIndex((sql) => client.query(sql));
  } finally {
    await client
      .query("SELECT pg_advisory_unlock($1)", [SCHEMA_LOCK])
      .catch(() => undefined);
    client.release();
  }
}

async function initialise(): Promise<void> {
  await applySchema();

  const row = await rawGet("SELECT COUNT(*) AS total FROM messes", []);

  if (Number(row?.total ?? 0) > 0) return;

  if (!demoDataEnabled()) {
    console.info(
      "[messmate] Empty database and demo data is off (production). " +
        "Sign up at /signup to create the first account and its mess, or run " +
        "`npm run bootstrap -- --email you@example.com` for a scripted admin.",
    );
    return;
  }

  const { password, generated } = demoPassword();
  await runTransaction((tx) => seedDatabase(tx, password));

  if (generated) {
    // Shown once, on purpose: a production demo must not have a password that is
    // written down anywhere else.
    console.warn(
      `[messmate] Seeded demo data with a generated password (copy it now): ${password}`,
    );
  }
}

export async function ensureReady(): Promise<void> {
  if (!state.ready) {
    state.ready = initialise().catch((error: unknown) => {
      state.ready = null;
      throw error;
    });
  }

  await state.ready;
}

async function runTransaction<T>(
  change: (tx: Queryable) => Promise<T>,
): Promise<T> {
  if (USING_POSTGRES) {
    const client = await (await pool()).connect();
    try {
      await client.query("BEGIN");
      const result = await change({
        all: async (sql, ...params) =>
          (await client.query(toPostgres(sql), params)).rows as Row[],
        get: async (sql, ...params) =>
          (await client.query(toPostgres(sql), params)).rows[0] as
            | Row
            | undefined,
        run: async (sql, ...params) => {
          await client.query(toPostgres(sql), params);
        },
      });
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  // One SQLite connection and one event loop: transactions have to queue, or two
  // requests would interleave their statements inside the same BEGIN.
  const previous = state.queue;
  let release: () => void = () => undefined;
  state.queue = new Promise<void>((resolve) => {
    release = resolve;
  });

  await previous.catch(() => undefined);

  const db = await sqlite();
  try {
    db.exec("BEGIN IMMEDIATE");
    const result = await change(rawQueryable);
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  } finally {
    release();
  }
}

/** Everything inside `change` commits together or not at all. */
export async function transaction<T>(
  change: (tx: Queryable) => Promise<T>,
): Promise<T> {
  await ensureReady();
  return runTransaction(change);
}

export const all = async (
  sql: string,
  ...params: SqlParam[]
): Promise<Row[]> => {
  await ensureReady();
  return rawAll(sql, params);
};

export const get = async (
  sql: string,
  ...params: SqlParam[]
): Promise<Row | undefined> => {
  await ensureReady();
  return rawGet(sql, params);
};

export const run = async (
  sql: string,
  ...params: SqlParam[]
): Promise<void> => {
  await ensureReady();
  await rawRun(sql, params);
};

export function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

/** Appends to the audit trail read by the admin activity card. */
export async function recordAudit(
  tx: Queryable,
  entry: {
    actorId: string | null;
    actorName: string;
    action: string;
    summary: string;
  },
): Promise<void> {
  await tx.run(
    `INSERT INTO audit_log (id, actor_id, actor_name, action, summary, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    newId("audit"),
    entry.actorId,
    entry.actorName,
    entry.action,
    entry.summary,
    new Date().toISOString(),
  );
}
