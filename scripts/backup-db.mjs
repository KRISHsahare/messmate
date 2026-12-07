#!/usr/bin/env node
/**
 * Online SQLite backup
 * ------------------------------------------------------------------
 * `VACUUM INTO` produces a consistent copy of a live database (it is safe while
 * the app is writing), which is exactly what a nightly backup needs. The copy is
 * then reopened and sanity-checked, and old copies are pruned.
 *
 *   npm run backup
 *   DATABASE_FILE=/data/messmate.db BACKUP_DIR=/data/backups npm run backup
 *
 * Env:
 *   DATABASE_FILE  database to copy (default data/messmate.db)
 *   BACKUP_DIR     where copies go (default: a `backups` folder beside the db)
 *   BACKUP_KEEP    how many copies to keep, default 14
 *
 * A backup on the same disk protects against a bad deploy or a corrupt page —
 * not against losing the disk. Copy the folder off the machine too.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { DatabaseSync } from "node:sqlite";

export function resolveDatabaseFile() {
  return (
    process.env.DATABASE_FILE ??
    (process.env.MESSMATE_TEST_DATA === "1"
      ? path.join(process.cwd(), "data", "test-messmate.db")
      : path.join(process.cwd(), "data", "messmate.db"))
  );
}

export async function backupOnce() {
  const source = resolveDatabaseFile();
  if (!fs.existsSync(source)) {
    throw new Error(`No database at ${source} yet — nothing to back up.`);
  }

  const dir = process.env.BACKUP_DIR ?? path.join(path.dirname(source), "backups");
  const keep = Math.max(1, Number(process.env.BACKUP_KEEP ?? 14));
  fs.mkdirSync(dir, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const target = path.join(dir, `messmate-${stamp}.db`);

  // VACUUM INTO refuses an existing target; the timestamp name is unique.
  const db = new DatabaseSync(source);
  try {
    db.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
  } finally {
    db.close();
  }

  const copy = new DatabaseSync(target);
  let integrity = "unknown";
  let counts = { users: 0, messes: 0 };
  try {
    const check = copy.prepare("PRAGMA integrity_check").get();
    integrity = String(Object.values(check ?? {})[0] ?? "unknown");
    counts = copy
      .prepare(
        `SELECT (SELECT COUNT(*) FROM users) AS users,
                (SELECT COUNT(*) FROM messes) AS messes`,
      )
      .get();
  } finally {
    copy.close();
  }

  if (integrity !== "ok") {
    throw new Error(`Backup at ${target} failed integrity_check: ${integrity}`);
  }

  const size = fs.statSync(target).size;
  const backups = fs
    .readdirSync(dir)
    .filter((name) => /^messmate-.*\.db$/.test(name))
    .sort();
  const stale = backups.slice(0, Math.max(0, backups.length - keep));
  for (const name of stale) fs.unlinkSync(path.join(dir, name));

  console.log(
    `[backup] ${target} ${Math.round(size / 1024)} KB · ${counts.users} accounts · ${counts.messes} messes · integrity ok · ${backups.length - stale.length} kept`,
  );

  return target;
}

const invokedDirectly =
  process.argv[1] &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (invokedDirectly) {
  backupOnce().catch((error) => {
    console.error(`[backup] ${error.message}`);
    process.exit(1);
  });
}
