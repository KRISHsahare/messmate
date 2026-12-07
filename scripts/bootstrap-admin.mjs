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
 * It talks to whichever database the app uses:
 *
 *   DATABASE_URL=postgres://…  npm run bootstrap -- --email you@hostel.edu
 *   DATABASE_FILE=/data/messmate.db npm run bootstrap -- --email you@hostel.edu
 *
 * On Vercel, copy the connection string from the project's environment
 * variables, run this once from your machine, then redeploy — nothing else is
 * needed to sign in.
 */
import { randomBytes, scryptSync } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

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
      "  --no-mess             create only the admin; they pick or set up a mess after signing in",
      "  --mess-id <id>        mess id (defaults to a slug of the mess name)",
      "  --location <text>     shown in the directory",
      "  --address <text>      full address",
      "  --price <number>      price per meal, in rupees",
      "  --force               reset the existing admin's password instead of refusing",
      "",
      "Database: DATABASE_URL (Postgres) or DATABASE_FILE (SQLite).",
    ].join("\n"),
  );
  process.exit(0);
}

const databaseUrl = (
  process.env.DATABASE_URL ??
  process.env.POSTGRES_URL ??
  ""
).trim();
const usePostgres = databaseUrl !== "";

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

const noMess = has("no-mess");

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
const schema = fs.readFileSync(schemaFile, "utf8");

/**
 * One small surface over both engines: `?` placeholders everywhere, rewritten to
 * `$n` for Postgres, exactly like `lib/db.ts` does for the app.
 */
async function connect() {
  if (usePostgres) {
    const { Pool } = await import("pg");
    const local = /localhost|127\.0\.0\.1|::1|host\.docker\.internal/.test(databaseUrl);
    const pool = new Pool({
      connectionString: databaseUrl,
      max: 1,
      ssl: local || /sslmode=disable/i.test(databaseUrl)
        ? undefined
        : { rejectUnauthorized: false },
    });
    const client = await pool.connect();
    let index = 0;

    const statement = (sql) => {
      index = 0;
      return sql.replace(/\?/g, () => `$${++index}`);
    };

    await client.query(schema);
    // Older databases had users.mess_id NOT NULL; --no-mess needs it nullable.
    await client.query("ALTER TABLE users ALTER COLUMN mess_id DROP NOT NULL");

    return {
      label: databaseUrl.replace(/:[^:@/]+@/, ":****@"),
      all: async (sql, ...params) => (await client.query(statement(sql), params)).rows,
      get: async (sql, ...params) => (await client.query(statement(sql), params)).rows[0],
      run: async (sql, ...params) => {
        await client.query(statement(sql), params);
      },
      exec: async (sql) => {
        await client.query(sql);
      },
      close: async () => {
        client.release();
        await pool.end();
      },
    };
  }

  const builtin = process.getBuiltinModule;
  if (!builtin) fail("This Node runtime cannot open SQLite. Set DATABASE_URL instead.");
  const { DatabaseSync } = builtin("node:sqlite");

  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  db.exec(schema);

  return {
    label: file,
    all: async (sql, ...params) => db.prepare(sql).all(...params),
    get: async (sql, ...params) => db.prepare(sql).get(...params),
    run: async (sql, ...params) => {
      db.prepare(sql).run(...params);
    },
    exec: async (sql) => db.exec(sql),
    close: async () => db.close(),
  };
}

const db = await connect();
const force = has("force");

try {
  const existingAdmin = await db.get(
    "SELECT id, email, mess_id FROM users WHERE role = 'admin' LIMIT 1",
  );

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
  const existingUser = await db.get(
    "SELECT id, role FROM users WHERE lower(email) = lower(?)",
    email,
  );

  await db.exec("BEGIN");
  try {
    if (!noMess) {
      await db.run(
        `INSERT INTO messes (id, name, location, address, price_per_meal, tagline, accent)
         VALUES (?, ?, ?, ?, ?, ?, 'orange')
         ON CONFLICT(id) DO NOTHING`,
        messId,
        messName,
        location,
        address,
        Math.round(price * 100) / 100,
        tagline,
      );
    }

    if (existingUser) {
      await db.run(
        "UPDATE users SET role = 'admin', mess_id = ?, password_hash = ?, name = ? WHERE id = ?",
        noMess ? null : messId,
        passwordHash,
        name,
        existingUser.id,
      );
    } else {
      await db.run(
        `INSERT INTO users (id, email, name, role, mess_id, password_hash, created_at)
         VALUES (?, ?, ?, 'admin', ?, ?, ?)`,
        `user-${randomBytes(6).toString("hex")}`,
        email,
        name,
        noMess ? null : messId,
        passwordHash,
        now,
      );
    }

    await db.run(
      `INSERT INTO audit_log (id, actor_id, actor_name, action, summary, created_at)
       VALUES (?, NULL, ?, 'user.bootstrap', ?, ?)`,
      `audit-${randomBytes(6).toString("hex")}`,
      "bootstrap script",
      existingUser ? `Reset admin access for ${email}` : `Created the first admin ${email}`,
      now,
    );

    await db.exec("COMMIT");
  } catch (error) {
    await db.exec("ROLLBACK");
    throw error;
  }

  const counts = await db.get(
    "SELECT (SELECT COUNT(*) FROM messes) AS messes, (SELECT COUNT(*) FROM users) AS users",
  );

  console.log("[bootstrap] Done.");
  console.log(`  database: ${db.label}`);
  console.log(
    noMess
      ? "  mess:     (none yet — pick or set one up after signing in)"
      : `  mess:     ${messName} (${messId})`,
  );
  console.log(`  admin:    ${email}`);
  console.log(
    suppliedPassword === null
      ? `  password: ${password}   <-- shown once, store it now`
      : "  password: (as supplied)",
  );
  console.log(`  totals:   ${counts.messes} mess(es), ${counts.users} account(s)`);
} catch (error) {
  fail(error.message);
} finally {
  await db.close();
}
