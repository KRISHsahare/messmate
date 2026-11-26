import { readFile } from "node:fs/promises";

import { createClient } from "@supabase/supabase-js";

const WEEKDAYS = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];
const MEAL_TYPES = ["breakfast", "lunch", "dinner"];
const MENU_DAYS = 28;
const BATCH_SIZE = 300;
const FOOD_TYPES = new Set(["veg", "non_veg", "both"]);

function fail(message) {
  throw new Error(message);
}

function validateMess(mess, index) {
  const label = `Pune mess ${index + 1}`;

  if (!mess || typeof mess !== "object") fail(`${label} must be an object`);
  if (typeof mess.name !== "string" || !mess.name.trim()) {
    fail(`${label} needs a non-empty name`);
  }
  if (typeof mess.area !== "string" || !mess.area.trim()) {
    fail(`${label} needs a non-empty area`);
  }
  if (mess.address !== null && typeof mess.address !== "string") {
    fail(`${label} address must be a string or null`);
  }
  if (mess.food_type !== null && !FOOD_TYPES.has(mess.food_type)) {
    fail(`${label} food_type must be veg, non_veg, both, or null`);
  }
  if (
    mess.price_per_meal !== null &&
    (typeof mess.price_per_meal !== "number" ||
      !Number.isFinite(mess.price_per_meal) ||
      mess.price_per_meal < 0)
  ) {
    fail(`${label} price_per_meal must be a non-negative number or null`);
  }
  if (!mess.weekly_menu || typeof mess.weekly_menu !== "object") {
    fail(`${label} needs a weekly_menu object`);
  }

  for (const weekday of WEEKDAYS) {
    const day = mess.weekly_menu[weekday];
    if (!day || typeof day !== "object") {
      fail(`${label} is missing weekly_menu.${weekday}`);
    }
    for (const mealType of MEAL_TYPES) {
      const items = day[mealType];
      if (items === null) continue;
      if (!Array.isArray(items)) {
        fail(`${label} ${weekday}.${mealType} must be an array or null`);
      }
      if (items.some((item) => typeof item !== "string" || !item.trim())) {
        fail(`${label} ${weekday}.${mealType} contains an invalid dish`);
      }
      if (new Set(items).size !== items.length) {
        fail(`${label} ${weekday}.${mealType} contains duplicate dishes`);
      }
    }
  }
}

function messKey(mess) {
  return `${mess.name}\u0000${mess.area}`;
}

function menuKey(row) {
  return `${row.mess_id}\u0000${row.date}\u0000${row.meal_type}`;
}

function sameItems(left, right) {
  return left.length === right.length && left.every((item, index) => item === right[index]);
}

function todayInIndia() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function addDays(isoDate, days) {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function weekdayFor(isoDate) {
  const [year, month, day] = isoDate.split("-").map(Number);
  return WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
}

async function writeBatches(supabase, rows, onConflict) {
  for (let index = 0; index < rows.length; index += BATCH_SIZE) {
    const chunk = rows.slice(index, index + BATCH_SIZE);
    const { error } = await supabase.from("menus").upsert(chunk, { onConflict });
    if (error) throw new Error(`menus: ${error.message}`);
  }
}

async function main() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    fail("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY before seeding");
  }

  const source = new URL("../seed/pune_messes.json", import.meta.url);
  const messes = JSON.parse(await readFile(source, "utf8"));
  if (!Array.isArray(messes) || messes.length === 0) {
    fail("seed/pune_messes.json must contain at least one mess");
  }

  const seen = new Set();
  messes.forEach((mess, index) => {
    validateMess(mess, index);
    const key = messKey(mess);
    if (seen.has(key)) fail(`Duplicate mess name + area in JSON: ${mess.name}`);
    seen.add(key);
  });

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const target = new URL(supabaseUrl);
  console.log(`→ Seeding Pune messes into ${target.hostname}:${target.port || "443"}`);

  const { data: existingMesses, error: messLookupError } = await supabase
    .from("messes")
    .select("id, name, area, location, address, food_type, price_per_meal")
    .in("name", messes.map((mess) => mess.name));
  if (messLookupError) throw new Error(`messes: ${messLookupError.message}`);

  const existingByKey = new Map(
    (existingMesses ?? []).map((mess) => [messKey(mess), mess]),
  );
  const messPayloads = messes.map((mess) => ({
    name: mess.name,
    area: mess.area,
    location: mess.area,
    address: mess.address,
    food_type: mess.food_type,
    price_per_meal: mess.price_per_meal,
  }));

  const { data: savedMesses, error: messWriteError } = await supabase
    .from("messes")
    .upsert(messPayloads, { onConflict: "name,area" })
    .select("id, name, area");
  if (messWriteError) throw new Error(`messes: ${messWriteError.message}`);
  if ((savedMesses?.length ?? 0) !== messes.length) {
    fail("Not every Pune mess was saved");
  }

  let insertedMesses = 0;
  let updatedMesses = 0;
  let unchangedMesses = 0;
  for (const mess of messes) {
    const existing = existingByKey.get(messKey(mess));
    if (!existing) {
      insertedMesses += 1;
      continue;
    }
    const changed =
      existing.location !== mess.area ||
      existing.address !== mess.address ||
      existing.food_type !== mess.food_type ||
      (existing.price_per_meal === null
        ? null
        : Number(existing.price_per_meal)) !== mess.price_per_meal;
    if (changed) updatedMesses += 1;
    else unchangedMesses += 1;
  }

  const idByKey = new Map((savedMesses ?? []).map((mess) => [messKey(mess), mess.id]));
  const startDate = todayInIndia();
  const endDate = addDays(startDate, MENU_DAYS - 1);
  const menuRows = [];

  for (const mess of messes) {
    const messId = idByKey.get(messKey(mess));
    if (!messId) fail(`Missing saved id for ${mess.name}`);

    for (let offset = 0; offset < MENU_DAYS; offset += 1) {
      const date = addDays(startDate, offset);
      const weekday = weekdayFor(date);
      for (const mealType of MEAL_TYPES) {
        const items = mess.weekly_menu[weekday][mealType];
        if (!items || items.length === 0) continue;
        menuRows.push({ mess_id: messId, date, meal_type: items });
      }
    }
  }

  let insertedMenus = 0;
  let updatedMenus = 0;
  let unchangedMenus = 0;
  let skippedMenuSlots = messes.length * MENU_DAYS * MEAL_TYPES.length - menuRows.length;

  if (menuRows.length > 0) {
    const messIds = [...idByKey.values()];
    const { data: existingMenus, error: menuLookupError } = await supabase
      .from("menus")
      .select("mess_id, date, meal_type, items")
      .in("mess_id", messIds)
      .gte("date", startDate)
      .lte("date", endDate);
    if (menuLookupError) throw new Error(`menus: ${menuLookupError.message}`);

    const existingMenuByKey = new Map(
      (existingMenus ?? []).map((menu) => [menuKey(menu), menu]),
    );
    const rowsToWrite = [];
    for (const row of menuRows) {
      const existing = existingMenuByKey.get(menuKey(row));
      if (!existing) {
        insertedMenus += 1;
        rowsToWrite.push(row);
      } else if (!sameItems(existing.items, row.items)) {
        updatedMenus += 1;
        rowsToWrite.push(row);
      } else {
        unchangedMenus += 1;
      }
    }

    await writeBatches(supabase, rowsToWrite, "mess_id,date,meal_type");
  }

  console.log(
    `  ✓ messes: ${insertedMesses} inserted, ${updatedMesses} updated, ${unchangedMesses} unchanged`,
  );
  console.log(
    `  ✓ menus (${startDate} → ${endDate}): ${insertedMenus} inserted, ${updatedMenus} updated, ${unchangedMenus} unchanged`,
  );
  console.log(`  - ${skippedMenuSlots} menu slots skipped because no dishes were supplied`);
}

main().catch((error) => {
  console.error(`Seed failed: ${error.message}`);
  process.exitCode = 1;
});
