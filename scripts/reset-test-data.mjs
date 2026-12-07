/**
 * The e2e suite starts from a freshly seeded dataset. Removing the database
 * before the server boots means the next request regenerates the deterministic
 * demo data (see lib/seed.ts) instead of inheriting state from an earlier run.
 *
 * SQLite keeps its write-ahead log and shared-memory files next to the database,
 * so all three go together — leaving a stale `-wal` behind would replay old
 * writes into the "fresh" database.
 */
import { rm } from "node:fs/promises";

const files = [
  "data/test-messmate.db",
  "data/test-messmate.db-wal",
  "data/test-messmate.db-shm",
];

await Promise.all(files.map((file) => rm(file, { force: true })));
console.log("[e2e] cleared the test database");
