#!/usr/bin/env node
/**
 * First-admin bootstrap
 * ------------------------------------------------------------------
 * A production database starts empty on purpose: no demo accounts, and
 * therefore no known password. This script creates the first mess and its
 * administrator, which is the only way into a fresh deployment.
 *
 *   npm run bootstrap -- --email you@hostel.edu
 *   npm run bootstrap -- --email you@hostel.edu --password 'long-enough-password'
 *   npm run bootstrap -- --email you@hostel.edu --mess "Sunrise Hostel Mess" \
 *       --location "Warje, Pune" --price 62
 *
 * Without --password one is generated and printed once. Pass --force to reset
 * the password of an existing admin (or promote an existing account).
 *
 * Honors DATABASE_FILE, so it works against a mounted volume:
 *   DATABASE_FILE=/data/messmate.db npm run bootstrap -- --email you@hostel.edu
 */
import { randomBytes, scryptSync } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const KEY_LENGTH = 64;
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
const fail = (message) => {
  console.error(`[bootstrap] ${message}`);
  process.exit(1);
};

if (has("help") || has("h")) {
  console.log(
    [
      "Usage: npm run bootstrap -- --email you@hostel.edu [options]",
      "",
      "  --email <address>     administrator email (required)",
      "  --password <value>    password; generated and printed when omitted",
      "  --name <name>         display name (defaults to the email's local part)",
      '  --mess <name>         mess name (default "My Hostel Mess")',
      "  --mess-id <id>        mess id (defaults to a slug of the mess name)",
      "  --location <text>     shown in the directory",
      "  --address <text>      full address",
      "  --price <number>      price per meal, in rupees",
      "  --force               reset the existing admin's password instead of refusing",
    ].join("\n"),
  );
  process.exit(0);
}

const file =
  process.env.DATABASE_FILE ??
  (process.env.MESSMATE_TEST_DATA === "1"
    ? path.join(process.cwd(), "data", "test-messmate.db")
    : path.join(process.cwd(), "data", "messmate.db"));

const email = (value("email") ?? "").trim().toLowerCase();
if (!email) fail("--email is required (try --help).");
if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) fail(`${email} is not an email address.`);

const suppliedPassword = value("password");
if (suppliedPassword !== null && suppliedPassword.length < MIN_PASSWORD) {
  fail(`Use at least ${MIN_PASSWORD} characters.`);
}
const password = suppliedPassword ?? randomBytes(12).toString("base64url");

const messName = (value("mess") ?? "My Hostel Mess").trim();
const messId = (
  value("mess-id") ??
  messName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
).slice(0, 60) || "mess";

const name =
  (value("name") ?? email.split("@")[0].replace(/[._-]+/g, " ")).trim() ||
  "Mess Secretary";
const location = (value("location") ?? "On campus").trim();
const address = (value("address") ?? "").trim();
const tagline = (value("tagline") ?? "Menus, ratings and reports in one place.").trim();
const price = Number(value("price") ?? 60);

if (!Number.isFinite(price) || price <= 0) fail("--price must be a positive number.");

const schemaFile = path.join(process.cwd(), "lib", "schema.sql");
if (!fs.existsSync(schemaFile)) fail(`Cannot find ${schemaFile}. Run from the project root.`);

fs.mkdirSync(path.dirname(file), { recursive: true });

const db = new DatabaseSync(file);
db.exec("PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
db.exec(fs.readFileSync(schemaFile, "utf8"));

const force = has("force");
const existingAdmin = db
  .prepare("SELECT id, email, mess_id FROM users WHERE role = 'admin' LIMIT 1")
  .get();

if (existingAdmin && !force) {
  console.error(
    `[bootstrap] An admin already exists: ${existingAdmin.email} (mess ${existingAdmin.mess_id}).`,
  );
  console.error(
    "[bootstrap] Use `npm run access -- --email <that address> --password '<new>'` to reset it,",
  );
  console.error("[bootstrap] or add --force here to reset it with this run's password.");
  process.exit(1);
}

const now = new Date().toISOString();
const passwordHash = hashPassword(password);
const existingUser = db
  .prepare("SELECT id, role FROM users WHERE email = ? COLLATE NOCASE")
  .get(email);

db.exec("BEGIN IMMEDIATE");
try {
  db.prepare(
    `INSERT INTO messes (id, name, location, address, price_per_meal, tagline, accent)
     VALUES (?, ?, ?, ?, ?, ?, 'orange')
     ON CONFLICT(id) DO NOTHING`,
  ).run(messId, messName, location, address, Math.round(price * 100) / 100, tagline);

  if (existingUser) {
    db.prepare(
      "UPDATE users SET role = 'admin', mess_id = ?, password_hash = ?, name = ? WHERE id = ?",
    ).run(messId, passwordHash, name, existingUser.id);
  } else {
    db.prepare(
      `INSERT INTO users (id, email, name, role, mess_id, password_hash, created_at)
       VALUES (?, ?, ?, 'admin', ?, ?, ?)`,
    ).run(`user-${randomBytes(6).toString("hex")}`, email, name, messId, passwordHash, now);
  }

  db.prepare(
    `INSERT INTO audit_log (id, actor_id, actor_name, action, summary, created_at)
     VALUES (?, NULL, ?, 'user.bootstrap', ?, ?)`,
  ).run(
    `audit-${randomBytes(6).toString("hex")}`,
    "bootstrap script",
    existingUser ? `Reset admin access for ${email}` : `Created the first admin ${email}`,
    now,
  );

  db.exec("COMMIT");
} catch (error) {
  db.exec("ROLLBACK");
  fail(error.message);
}

const counts = db
  .prepare("SELECT (SELECT COUNT(*) FROM messes) AS messes, (SELECT COUNT(*) FROM users) AS users")
  .get();
db.close();

console.log("[bootstrap] Done.");
console.log(`  database: ${file}`);
console.log(`  mess:     ${messName} (${messId})`);
console.log(`  admin:    ${email}`);
console.log(
  suppliedPassword === null
    ? `  password: ${password}   <-- shown once, store it now`
    : "  password: (as supplied)",
);
console.log(`  totals:   ${counts.messes} mess(es), ${counts.users} account(s)`);
