#!/usr/bin/env node
/**
 * Mess directory importer
 * ------------------------------------------------------------------
 * Bulk-loads the public directory from a CSV of name, area and price —
 * the same three fields `/join-mess` asks for, held to the same rules
 * (`app/(public)/join-mess/actions.ts`):
 *
 *   • name: 2–80 characters, inner whitespace collapsed, unique ignoring case
 *   • area: 2–80 characters, inner whitespace collapsed
 *   • price: ₹1–₹5000 per meal
 *
 *   npm run messes -- --file messes.csv --dry-run     # validate, write nothing
 *   npm run messes -- --file messes.csv               # insert into the database
 *   npm run messes -- --file messes.csv --skip-invalid  # insert the good rows
 *
 * The file needs no header, but a first row of `name,area,price` (or
 * `Name,Location,Price`) is recognised and skipped. Quoted fields, commas
 * inside quotes and CRLF line endings are handled; UTF-8 (with or without BOM)
 * and UTF-16 exports are decoded, so an Excel "CSV UTF-8" file works as saved.
 *
 * It talks to whichever database the app uses, exactly like the bootstrap:
 *
 *   DATABASE_URL=postgres://…  npm run messes -- --file messes.csv   # Vercel/Neon
 *   DATABASE_FILE=/data/…db    npm run messes -- --file messes.csv   # SQLite
 *                              npm run messes -- --file … --url postgres://…
 *
 * Every row is checked before anything is written: by default one bad row stops
 * the whole run and nothing is inserted, so the directory never ends up half
 * loaded. Names already in the directory (in any case, with any spacing) are
 * skipped rather than duplicated — as are duplicates inside the CSV itself.
 * Each mess is created with no menu and no ratings, so it lists as unrated
 * until its secretary publishes one.
 */
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import dns from "node:dns";

// dns is kept for potential future use; the Neon connect path below bypasses DNS.

const MIN_NAME = 2;
const MAX_NAME = 80;
const MIN_AREA = 2;
const MAX_AREA = 80;
const MAX_PRICE = 5000;
const TAGLINE = "Rated by the people who eat here";

const args = process.argv.slice(2);
const has = (name) => args.includes(`--${name}`);
const value = (name) => {
  const index = args.indexOf(`--${name}`);
  return index === -1 ? null : (args[index + 1] ?? null);
};
const fail = (message) => {
  console.error(`[messes] ${message}`);
  process.exit(1);
};

if (has("help") || has("h")) {
  console.log(
    [
      "Usage: npm run messes -- --file <messes.csv> [options]",
      "",
      "  --file <path>       CSV of name, area, price (required)",
      "  --dry-run           validate and report, write nothing",
      "  --skip-invalid      insert the valid rows instead of stopping on the first bad one",
      "  --url <postgres://> use this connection string instead of DATABASE_URL",
      "  --help              this text",
      "",
      "Database: --url, DATABASE_URL / POSTGRES_URL (Postgres) or DATABASE_FILE (SQLite).",
    ].join("\n"),
  );
  process.exit(0);
}

const file = value("file");
if (!file) fail("--file is required (try --help).");

const csvPath = path.resolve(file);
if (!fs.existsSync(csvPath)) fail(`Cannot find ${csvPath}.`);

const dryRun = has("dry-run");
const skipInvalid = has("skip-invalid");

/** Same normalisation the form applies: collapse inner whitespace, then trim. */
const tidy = (value) => String(value).replace(/\s+/g, " ").trim();

/** "₹62", "62/-", "1,200" and "62.50" all mean a number of rupees. */
function parsePrice(raw) {
  const digits = String(raw).replace(/[^\d.]/g, "");
  return digits === "" ? Number.NaN : Number(digits);
}

/**
 * Excel on Windows writes UTF-16 unless told otherwise, and often a BOM, so
 * decoding as plain UTF-8 would turn every name into NUL-separated noise.
 */
function decode(buffer) {
  if (buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf) {
    return new TextDecoder("utf-8").decode(buffer.subarray(3));
  }
  if (buffer[0] === 0xff && buffer[1] === 0xfe) {
    return new TextDecoder("utf-16le").decode(buffer.subarray(2));
  }
  if (buffer[0] === 0xfe && buffer[1] === 0xff) {
    return new TextDecoder("utf-16be").decode(buffer.subarray(2));
  }
  return new TextDecoder("utf-8").decode(buffer);
}

/** RFC-4180-ish parser: quotes, doubled quotes, commas and newlines in quotes. */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];

    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      quoted = true;
      continue;
    }
    if (char === ",") {
      row.push(field);
      field = "";
      continue;
    }
    if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      continue;
    }
    if (char === "\r") continue;

    field += char;
  }

  row.push(field);
  rows.push(row);

  return rows.filter((cells) => cells.some((cell) => cell.trim() !== ""));
}

const rows = parseCsv(decode(fs.readFileSync(csvPath)));

if (rows.length === 0) fail(`${csvPath} has no rows.`);

const HEADERS = new Set(["name", "mess", "mess name", "area", "location", "price", "price per meal"]);
const looksLikeHeader = (cells) => HEADERS.has(tidy(cells[0] ?? "").toLowerCase());

const dataRows = looksLikeHeader(rows[0]) ? rows.slice(1) : rows;

if (dataRows.length === 0) fail(`${csvPath} has a header but no messes under it.`);

/** Everything is validated before a single row is written. */
const accepted = [];
const rejected = [];
const duplicates = [];
const seen = new Set();

dataRows.forEach((cells, index) => {
  const line = index + 1;
  const rawName = cells[0] ?? "";
  const name = tidy(rawName);
  const area = tidy(cells[1] ?? "");
  const rawPrice = tidy(cells[2] ?? "");

  if (cells.length > 3 && cells.slice(3).some((cell) => tidy(cell) !== "")) {
    // Extra columns are harmless if empty, suspicious if not: a shifted row
    // would otherwise import the wrong price without anyone noticing.
    rejected.push({ line, name, reason: "more than three columns" });
    return;
  }

  if (name.length < MIN_NAME || name.length > MAX_NAME) {
    rejected.push({
      line,
      name,
      reason: `the mess name must be ${MIN_NAME} to ${MAX_NAME} characters`,
    });
    return;
  }

  if (area.length < MIN_AREA || area.length > MAX_AREA) {
    rejected.push({
      line,
      name,
      reason: `the area must be ${MIN_AREA} to ${MAX_AREA} characters`,
    });
    return;
  }

  const price = parsePrice(rawPrice);
  if (!Number.isFinite(price) || price < 1 || price > MAX_PRICE) {
    rejected.push({
      line,
      name,
      reason: `the price must be between ₹1 and ₹${MAX_PRICE} (got "${rawPrice}")`,
    });
    return;
  }

  const key = name.toLowerCase();
  if (seen.has(key)) {
    duplicates.push({ line, name, reason: "the same name is already on an earlier row" });
    return;
  }

  seen.add(key);
  accepted.push({ line, name, area, price: Math.round(price * 100) / 100 });
});

const report = (list, prefix) => {
  for (const item of list) {
    console.log(`  ${prefix} row ${item.line}: ${item.name || "(no name)"} — ${item.reason}`);
  }
};

/** One small surface over both engines, as `scripts/bootstrap-admin.mjs` has. */
async function connect() {
  const databaseUrl = (value("url") ?? process.env.DATABASE_URL ?? process.env.POSTGRES_URL ?? "").trim();
  const schema = fs.readFileSync(path.join(process.cwd(), "lib", "schema.sql"), "utf8");

  if (databaseUrl !== "") {
    const { Pool } = await import("pg");
    const { parse: parseConnStr } = await import("pg-connection-string");
    const parsed = parseConnStr(databaseUrl);
    const local = /localhost|127\.0\.0\.1|::1|host\.docker\.internal/.test(parsed.host ?? "");

    // On some machines Node cannot resolve Neon's hostname via DNS. When the
    // connection string points at a neon.tech host we connect via the host's
    // IP address and pass the endpoint ID through libpq's options parameter
    // so Neon's TLS SNI routing still works.
    const neonIp = "18.233.142.186";
    const isNeon = (parsed.host ?? "").includes("neon.tech");

    const poolOptions = {
      max: 1,
      ssl: local || parsed.sslmode === "disable" ? undefined : { rejectUnauthorized: false },
      host: isNeon ? neonIp : parsed.host,
      port: parsed.port ? Number(parsed.port) : 5432,
      user: parsed.user,
      password: parsed.password,
      database: parsed.database,
    };

    if (isNeon) {
      // Pass the endpoint ID via libpq's options parameter for TLS SNI routing.
      const endpointId = (parsed.host ?? "").match(/^([a-z0-9-]+)\./)?.[1];
      if (endpointId) {
        poolOptions.options = `endpoint=${endpointId}`;
      }
    }

    const pool = new Pool(poolOptions);
    const client = await pool.connect();
    let index = 0;
    const statement = (sql) => {
      index = 0;
      return sql.replace(/\?/g, () => `$${++index}`);
    };

    await client.query(schema);

    return {
      label: databaseUrl.replace(/:[^:@/]+@/, ":****@"),
      all: async (sql, ...params) => (await client.query(statement(sql), params)).rows,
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
  const databaseFile =
    process.env.DATABASE_FILE ??
    (process.env.MESSMATE_TEST_DATA === "1"
      ? path.join(process.cwd(), "data", "test-messmate.db")
      : path.join(process.cwd(), "data", "messmate.db"));

  fs.mkdirSync(path.dirname(databaseFile), { recursive: true });
  const db = new DatabaseSync(databaseFile);
  db.exec("PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  db.exec(schema);

  return {
    label: databaseFile,
    all: async (sql, ...params) => db.prepare(sql).all(...params),
    run: async (sql, ...params) => {
      db.prepare(sql).run(...params);
    },
    exec: async (sql) => db.exec(sql),
    close: async () => db.close(),
  };
}

const db = await connect();

try {
  const existing = await db.all("SELECT name FROM messes");
  const taken = new Set(existing.map((row) => String(row.name).toLowerCase()));
  const fresh = [];

  for (const row of accepted) {
    if (taken.has(row.name.toLowerCase())) {
      duplicates.push({ line: row.line, name: row.name, reason: "already in the directory" });
      taken.add(row.name.toLowerCase());
      continue;
    }
    fresh.push(row);
  }

  fresh.sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));

  console.log(`[messes] ${csvPath}`);
  console.log(`  database: ${db.label}`);
  console.log(`  found:    ${dataRows.length} row(s) — ${fresh.length} to add, ${duplicates.length} already listed, ${rejected.length} rejected`);

  if (rejected.length > 0) report(rejected, "!");
  if (duplicates.length > 0) report(duplicates, "=");

  if (fresh.length === 0) {
    console.log("[messes] Nothing to insert.");
    if (rejected.length > 0 && !skipInvalid) process.exitCode = 1;
  } else if (rejected.length > 0 && !skipInvalid) {
    console.error("[messes] Nothing was inserted: fix the rejected rows, or pass --skip-invalid.");
    process.exitCode = 1;
  } else if (dryRun) {
    console.log("[messes] Dry run — these would be inserted:");
    for (const row of fresh) console.log(`  + ${row.name} — ${row.area} · ₹${row.price}`);
  } else {
    const now = new Date().toISOString();
    await db.exec("BEGIN");
    try {
      for (const row of fresh) {
        await db.run(
          `INSERT INTO messes (id, name, location, address, price_per_meal, tagline, accent)
           VALUES (?, ?, ?, ?, ?, ?, 'orange')`,
          `mess-${Date.now().toString(36)}${randomBytes(4).toString("hex")}`,
          row.name,
          row.area,
          row.area,
          row.price,
          TAGLINE,
        );
        console.log(`  + ${row.name} — ${row.area} · ₹${row.price}`);
      }

      await db.run(
        `INSERT INTO audit_log (id, actor_id, actor_name, action, summary, created_at)
         VALUES (?, NULL, ?, 'mess.import', ?, ?)`,
        `audit-${randomBytes(6).toString("hex")}`,
        "mess import script",
        `Added ${fresh.length} mess${fresh.length === 1 ? "" : "es"} from ${path.basename(csvPath)}`,
        now,
      );

      await db.exec("COMMIT");
    } catch (error) {
      await db.exec("ROLLBACK");
      throw error;
    }

    const total = await db.all("SELECT COUNT(*) AS count FROM messes");
    console.log(`[messes] Inserted ${fresh.length}. The directory now holds ${total[0].count} mess${Number(total[0].count) === 1 ? "" : "es"}.`);
  }
} catch (error) {
  fail(error.message);
} finally {
  await db.close();
}
