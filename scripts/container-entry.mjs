#!/usr/bin/env node
/**
 * Container entrypoint for MESSMATE
 * ------------------------------------------------------------------
 * Order matters: restore first, then backups, then the server.
 *
 *   DATABASE_FILE     database path (default /data/messmate.db via the image)
 *   RESTORE_ON_BOOT   optional backup file to restore before the server opens
 *                     the database. This is the only safe way to restore on a
 *                     host whose shell only runs inside a live container
 *                     (Render): the swap happens while nothing has the file
 *                     open. It runs once per source path — the marker file next
 *                     to the database records what was restored.
 *   BACKUP_SCHEDULE   "off" disables the in-container backup loop.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const databaseFile = process.env.DATABASE_FILE ?? path.join(process.cwd(), "data", "messmate.db");
const restoreFrom = process.env.RESTORE_ON_BOOT?.trim() || null;
const markerFile = `${databaseFile}.last-restore`;

function applyRestore() {
  if (!restoreFrom) return;

  if (fs.existsSync(markerFile) && fs.readFileSync(markerFile, "utf8").trim() === restoreFrom) {
    console.warn(`[restore] already restored from ${restoreFrom} — unset RESTORE_ON_BOOT to silence this`);
    return;
  }
  if (!fs.existsSync(restoreFrom)) {
    throw new Error(`RESTORE_ON_BOOT is set but ${restoreFrom} does not exist`);
  }

  // A backup that fails integrity_check is not a backup; refuse to install it
  // over whatever is on the volume now.
  const probe = new DatabaseSync(restoreFrom, { readOnly: true });
  const verdict = Object.values(probe.prepare("PRAGMA integrity_check").get())[0];
  probe.close();
  if (verdict !== "ok") {
    throw new Error(`RESTORE_ON_BOOT: ${restoreFrom} failed integrity_check (${verdict})`);
  }

  if (fs.existsSync(databaseFile)) {
    const kept = `${databaseFile}.before-restore-${new Date().toISOString().replace(/[:.]/g, "-")}`;
    fs.copyFileSync(databaseFile, kept);
    console.log(`[restore] kept the previous database at ${kept}`);
  }
  // The stale write-ahead log belongs to the old database. Leaving it beside a
  // restored file is how a restore turns into "database disk image is malformed".
  for (const suffix of ["-wal", "-shm"]) fs.rmSync(`${databaseFile}${suffix}`, { force: true });
  fs.copyFileSync(restoreFrom, databaseFile);
  fs.writeFileSync(markerFile, `${restoreFrom}\n`);

  const check = new DatabaseSync(databaseFile);
  const messes = check.prepare("SELECT COUNT(*) AS total FROM messes").get().total;
  check.close();
  console.log(`[restore] restored ${databaseFile} from ${restoreFrom} (${messes} messes)`);
}

try {
  applyRestore();
} catch (error) {
  console.error(`[restore] refused: ${error.message}`);
  process.exit(1);
}

const loop =
  process.env.BACKUP_SCHEDULE === "off"
    ? null
    : spawn(process.execPath, ["scripts/backup-loop.mjs"], { stdio: "inherit" });

const nextBin = path.join(process.cwd(), "node_modules", "next", "dist", "bin", "next");
const server = spawn(process.execPath, [nextBin, "start"], { stdio: "inherit" });

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => server.kill(signal));
}

server.on("exit", (code, signal) => {
  loop?.kill();
  process.exit(code ?? (signal ? 1 : 0));
});
