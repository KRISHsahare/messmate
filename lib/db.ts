import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { demoDataEnabled, demoPassword } from "./demo";
import { seedDatabase } from "./seed";

/**
 * SQLite data layer
 * ------------------------------------------------------------------
 * One file on disk, opened once per process, with WAL journaling so reads and
 * writes don't block each other and `BEGIN IMMEDIATE` transactions keep
 * concurrent writers from losing each other's updates.
 *
 * This is the single place that knows where data lives. `DATABASE_FILE` points
 * it at a mounted volume in production; `MESSMATE_TEST_DATA=1` gives the e2e
 * suite its own file. The schema lives in `lib/schema.sql` so the bootstrap and
 * backup scripts can use exactly the same statements.
 */

const DEFAULT_FILE =
  process.env.MESSMATE_TEST_DATA === "1"
    ? path.join(process.cwd(), "data", "test-messmate.db")
    : path.join(process.cwd(), "data", "messmate.db");

export const DATABASE_FILE = process.env.DATABASE_FILE ?? DEFAULT_FILE;

const SCHEMA_FILE = path.join(process.cwd(), "lib", "schema.sql");

type Holder = { db: DatabaseSync | null };

const holder: Holder = ((
  globalThis as unknown as { __messmateDb?: Holder }
).__messmateDb ??= { db: null });

function readSchema(): string {
  try {
    return fs.readFileSync(SCHEMA_FILE, "utf8");
  } catch {
    throw new Error(
      `Could not read ${SCHEMA_FILE}. The schema file must ship with the app.`,
    );
  }
}

export function database(): DatabaseSync {
  if (holder.db) return holder.db;

  fs.mkdirSync(path.dirname(DATABASE_FILE), { recursive: true });

  const db = new DatabaseSync(DATABASE_FILE);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    PRAGMA synchronous = NORMAL;
  `);
  db.exec(readSchema());

  const row = db.prepare("SELECT COUNT(*) AS total FROM messes").get() as {
    total: number;
  };

  if (Number(row.total) === 0) {
    if (demoDataEnabled()) {
      const { password, generated } = demoPassword();
      seedDatabase(db, password);

      if (generated) {
        // Shown once, on purpose: a production demo must not have a password
        // that is written down anywhere else.
        console.warn(
          `[messmate] Seeded demo data with a generated password (copy it now): ${password}`,
        );
      }
    } else {
      console.info(
        "[messmate] Empty database and demo data is off (production). " +
          "Create the first mess and admin with `npm run bootstrap -- --email you@example.com`.",
      );
    }
  }

  holder.db = db;
  return db;
}

/** Everything inside `change` commits together or not at all. */
export function transaction<T>(change: (db: DatabaseSync) => T): T {
  const db = database();
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = change(db);
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

/** Appends to the audit trail read by the admin activity card. */
export function recordAudit(
  db: DatabaseSync,
  entry: {
    actorId: string | null;
    actorName: string;
    action: string;
    summary: string;
  },
): void {
  db.prepare(
    `INSERT INTO audit_log (id, actor_id, actor_name, action, summary, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(
    newId("audit"),
    entry.actorId,
    entry.actorName,
    entry.action,
    entry.summary,
    new Date().toISOString(),
  );
}
