#!/usr/bin/env node
/**
 * Owner access console
 * ------------------------------------------------------------------
 * `/admin/access` can unlock and reset student accounts — but if the only admin
 * is the one locked out (or has forgotten the password), nobody can reach that
 * page. This script runs on the machine that holds the database and does the
 * same job directly, which is the escape hatch that has to exist before you can
 * trust a password lockout.
 *
 *   npm run access -- --list
 *   npm run access -- --email aarav@messmate.test --unlock
 *   npm run access -- --email admin@messmate.test --password 'NewPass123'
 *
 * `--password` also clears the lockout and deletes every session for the user.
 * The failure rule lives in `lib/throttle.ts`; this script repeats the numbers
 * (8 failures / 15 minutes) because it has to run without the TypeScript build.
 */
import { randomBytes, scryptSync } from "node:crypto";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const KEY_LENGTH = 64;
const MAX_FAILURES = 8;
const WINDOW_MS = 15 * 60 * 1000;
const MIN_PASSWORD = 8;

function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, KEY_LENGTH).toString("hex")}`;
}

const args = process.argv.slice(2);
const has = (name) => args.includes(`--${name}`);
const value = (name) => {
  const index = args.indexOf(`--${name}`);
  return index === -1 ? null : (args[index + 1] ?? null);
};

const file =
  process.env.MESSMATE_TEST_DATA === "1"
    ? path.join(process.cwd(), "data", "test-messmate.db")
    : path.join(process.cwd(), "data", "messmate.db");

const db = new DatabaseSync(file);
db.exec("PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");

const users = db
  .prepare(
    `SELECT u.id, u.name, u.email, u.role, u.mess_id,
            COALESCE(lf.count, 0) AS failures, lf.last_at
     FROM users u
     LEFT JOIN login_failures lf ON lf.email = lower(u.email)
     ORDER BY u.role, u.email`,
  )
  .all();

function lockState(user) {
  const failures = Number(user.failures);
  if (failures < MAX_FAILURES || !user.last_at) {
    return failures > 0 ? `${failures} failed attempt${failures === 1 ? "" : "s"}` : "ok";
  }

  const elapsed = Date.now() - new Date(user.last_at).getTime();
  if (elapsed >= WINDOW_MS) return `${failures} failed, window expired`;

  return `LOCKED (${Math.ceil((WINDOW_MS - elapsed) / 60000)} min left)`;
}

if (has("list") || args.length === 0) {
  console.log(`${users.length} accounts in ${file}\n`);
  for (const user of users) {
    console.log(
      `${user.email.padEnd(36)} ${String(user.role).padEnd(8)} ${String(user.mess_id).padEnd(14)} ${lockState(user)}`,
    );
  }
  process.exit(0);
}

const email = (value("email") ?? "").trim().toLowerCase();
if (!email) {
  console.error("Pass --email, or --list to see every account.");
  process.exit(1);
}

const user = users.find((row) => String(row.email).toLowerCase() === email);
if (!user) {
  console.error(`No account for ${email} in ${file}.`);
  process.exit(1);
}

const password = value("password");
if (password !== null && password.length < MIN_PASSWORD) {
  console.error(`Use at least ${MIN_PASSWORD} characters.`);
  process.exit(1);
}

if (password !== null) {
  db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(
    hashPassword(password),
    user.id,
  );
}

const cleared = db
  .prepare("DELETE FROM login_failures WHERE email = ?")
  .run(email).changes;
const sessions = db
  .prepare("DELETE FROM sessions WHERE user_id = ?")
  .run(user.id).changes;

console.log(`${user.name} <${user.email}>`);
if (password !== null) console.log("  password: updated");
console.log(`  lockout:  ${cleared > 0 ? "cleared" : "nothing to clear"}`);
console.log(`  sessions: ${sessions} signed out`);
