#!/usr/bin/env node
/**
 * Daily backup loop for the container
 * ------------------------------------------------------------------
 * Started by the Docker image next to `next start`. A single process with a
 * single SQLite file has no other scheduler, and this keeps backups inside the
 * machine that owns the volume. Set BACKUP_SCHEDULE=off to disable it.
 *
 *   BACKUP_INTERVAL_HOURS   hours between runs (default 24)
 *   BACKUP_FIRST_DELAY_MS   wait before the first run (default 60s, so the
 *                           app has created the database)
 */
import { backupOnce } from "./backup-db.mjs";

if (process.env.BACKUP_SCHEDULE === "off") {
  console.log("[backup] loop disabled (BACKUP_SCHEDULE=off)");
} else {
  const intervalHours = Math.max(1, Number(process.env.BACKUP_INTERVAL_HOURS ?? 24));
  const firstDelay = Math.max(0, Number(process.env.BACKUP_FIRST_DELAY_MS ?? 60_000));
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  console.log(`[backup] loop started: every ${intervalHours}h, first run in ${Math.round(firstDelay / 1000)}s`);
  await sleep(firstDelay);

  // Never let a failed backup kill the loop — the app must stay up.
  for (;;) {
    try {
      await backupOnce();
    } catch (error) {
      console.error(`[backup] failed: ${error.message}`);
    }
    await sleep(intervalHours * 60 * 60 * 1000);
  }
}
