import { createClient } from "@supabase/supabase-js";

const DEMO_EMAIL = /^demo\.student(?:[1-9]|1\d|20)@messmate\.test$/i;
const SAMPLE_TABLES = ["messes", "menus", "ratings", "feedback", "reports"];

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error(
    "Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local before clearing demo data.",
  );
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function chunks(items, size = 200) {
  const groups = [];
  for (let index = 0; index < items.length; index += size) {
    groups.push(items.slice(index, index + size));
  }
  return groups;
}

async function fetchAll(table, select, applyFilter = (query) => query) {
  const rows = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await applyFilter(supabase.from(table).select(select)).range(
      offset,
      offset + 999,
    );
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < 1000) return rows;
  }
}

async function listDemoUsers() {
  const users = [];
  for (let page = 1; page <= 50; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`auth.users: ${error.message}`);
    users.push(...data.users.filter((user) => DEMO_EMAIL.test(user.email ?? "")));
    if (data.users.length < 200) return users;
  }
  throw new Error("auth.users: more than 10,000 users found");
}

async function ensureDemoSchema() {
  for (const table of SAMPLE_TABLES) {
    const { error } = await supabase.from(table).select("id, is_sample").limit(1);
    if (error) {
      throw new Error(
        `Demo columns are missing on ${table}. Apply supabase/migrations/0005_demo_sample_flags.sql first.`,
      );
    }
  }
}

async function countSamples(table) {
  const { count, error } = await supabase
    .from(table)
    .select("id", { count: "exact", head: true })
    .eq("is_sample", true);
  if (error) throw new Error(`${table}: ${error.message}`);
  return count ?? 0;
}

async function deleteSamples(table) {
  const { error } = await supabase.from(table).delete().eq("is_sample", true);
  if (error) throw new Error(`${table}: ${error.message}`);
}

async function findRealDependents(sampleMenuIds, sampleMessIds, demoUserIds) {
  const demoUsers = new Set(demoUserIds);
  const conflicts = [];

  for (const group of chunks(sampleMenuIds)) {
    for (const table of ["ratings", "feedback"]) {
      const rows = await fetchAll(
        table,
        "id, user_id",
        (query) => query.in("menu_id", group).eq("is_sample", false),
      );
      const realRows = rows.filter((row) => !demoUsers.has(row.user_id));
      if (realRows.length > 0) {
        conflicts.push(`${realRows.length} non-demo ${table} row(s) on sample menus`);
      }
    }
  }

  for (const group of chunks(sampleMessIds)) {
    const menus = await fetchAll(
      "menus",
      "id",
      (query) => query.in("mess_id", group).eq("is_sample", false),
    );
    if (menus.length > 0) {
      conflicts.push(`${menus.length} non-demo menu row(s) in sample messes`);
    }

    const reports = await fetchAll(
      "reports",
      "id, user_id",
      (query) => query.in("mess_id", group).eq("is_sample", false),
    );
    const realReports = reports.filter((row) => !demoUsers.has(row.user_id));
    if (realReports.length > 0) {
      conflicts.push(`${realReports.length} non-demo report(s) in sample messes`);
    }

    const profiles = await fetchAll(
      "profiles",
      "id",
      (query) => query.in("mess_id", group),
    );
    const realProfiles = profiles.filter((profile) => !demoUsers.has(profile.id));
    if (realProfiles.length > 0) {
      conflicts.push(`${realProfiles.length} non-demo profile(s) assigned to sample messes`);
    }
  }

  return conflicts;
}

async function main() {
  console.log("→ Clearing MESSMATE demo data");
  await ensureDemoSchema();

  const demoUsers = await listDemoUsers();
  const demoUserIds = demoUsers.map((user) => user.id);
  const sampleMenus = await fetchAll("menus", "id", (query) => query.eq("is_sample", true));
  const sampleMesses = await fetchAll("messes", "id", (query) => query.eq("is_sample", true));
  const conflicts = await findRealDependents(
    sampleMenus.map((menu) => menu.id),
    sampleMesses.map((mess) => mess.id),
    demoUserIds,
  );

  if (conflicts.length > 0) {
    throw new Error(
      "Cleanup stopped before deleting anything because real data now depends on demo rows:\n" +
        conflicts.map((conflict) => `  - ${conflict}`).join("\n") +
        "\nRemove or reassign that real activity first, then run npm run seed:demo:clear again.",
    );
  }

  const counts = {};
  for (const table of SAMPLE_TABLES) counts[table] = await countSamples(table);

  for (const table of ["ratings", "feedback", "reports", "menus"]) {
    await deleteSamples(table);
  }

  for (const user of demoUsers) {
    const { error } = await supabase.auth.admin.deleteUser(user.id);
    if (error) throw new Error(`auth.users ${user.email}: ${error.message}`);
  }

  await deleteSamples("messes");

  for (const table of SAMPLE_TABLES) {
    const remaining = await countSamples(table);
    if (remaining !== 0) throw new Error(`${table}: ${remaining} sample rows remain`);
  }

  console.log(
    `  ✓ removed ${counts.messes} demo messes, ${counts.menus} demo menus, ${counts.ratings} demo ratings`,
  );
  console.log(
    `  ✓ removed ${counts.feedback} demo feedback rows, ${counts.reports} demo reports, ${demoUsers.length} demo users`,
  );
  console.log("  ✓ non-demo rows were left untouched");
}

main().catch((error) => {
  console.error(`\nDemo cleanup failed: ${error.message}`);
  process.exitCode = 1;
});
