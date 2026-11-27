import { createHash } from "node:crypto";

import { createClient } from "@supabase/supabase-js";

const RANDOM_SEED = 20261127;
const PASSWORD = "Messmate@123";
const PAST_DAYS = 14;
const FUTURE_DAYS = 7;
const DEMO_USER_COUNT = 20;
const FEEDBACK_COUNT = 150;
const REPORT_COUNT = 15;
const BATCH_SIZE = 300;
const MEAL_TYPES = ["breakfast", "lunch", "dinner"];
const MEAL_HOURS = { breakfast: 8, lunch: 13, dinner: 20 };
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

const DEMO_MESSES = [
  {
    name: "Annapurna Demo Mess",
    area: "Kothrud",
    food_type: "veg",
    price_per_meal: 85,
    weights: [0, 1, 6, 45, 48],
  },
  {
    name: "Sai Tiffin Demo",
    area: "Hadapsar",
    food_type: "both",
    price_per_meal: 70,
    weights: [2, 6, 18, 46, 28],
  },
  {
    name: "Green Plate Demo",
    area: "Baner",
    food_type: "veg",
    price_per_meal: 110,
    weights: [2, 5, 15, 43, 35],
  },
  {
    name: "Pune Campus Demo Mess",
    area: "Viman Nagar",
    food_type: "both",
    price_per_meal: 95,
    weights: [4, 10, 24, 40, 22],
  },
  {
    name: "Konkan Demo Kitchen",
    area: "Kharadi",
    food_type: "non_veg",
    price_per_meal: 130,
    weights: [5, 13, 32, 35, 15],
  },
  {
    name: "Student Thali Demo",
    area: "Katraj",
    food_type: "veg",
    price_per_meal: 60,
    weights: [8, 22, 42, 23, 5],
  },
  {
    name: "Sahyadri Demo Mess",
    area: "Aundh",
    food_type: "both",
    price_per_meal: 120,
    weights: [25, 35, 25, 12, 3],
  },
  {
    name: "Kothrud Demo Dining",
    area: "Shivajinagar",
    food_type: "non_veg",
    price_per_meal: 150,
    weights: [2, 4, 12, 42, 40],
  },
];

const DEMO_STUDENTS = [
  "Aditi Kulkarni",
  "Rohan Deshpande",
  "Sneha Patil",
  "Omkar Joshi",
  "Mihika Shah",
  "Devansh Rao",
  "Prachi More",
  "Atharv Kulkarni",
  "Riya Iyer",
  "Neel Salunkhe",
  "Saanvi Jagtap",
  "Ishaan Gokhale",
  "Tara Bhosale",
  "Vedant Apte",
  "Ananya Chavan",
  "Rehan Shaikh",
  "Mira Nene",
  "Yash Pawar",
  "Sara Kadam",
  "Dhruv Bapat",
];

const MENU_POOLS = {
  breakfast: {
    veg: [
      "Poha",
      "Upma",
      "Idli",
      "Sambar",
      "Paratha",
      "Misal Pav",
      "Sabudana Khichdi",
      "Dhokla",
      "Sheera",
      "Fruit",
      "Tea",
      "Milk",
      "Curd",
    ],
    non_veg: ["Bread Omelette", "Egg Bhurji", "Chicken Sandwich"],
  },
  lunch: {
    veg: [
      "Dal",
      "Rice",
      "Roti",
      "Aloo Gobi",
      "Paneer Masala",
      "Chole",
      "Rajma",
      "Bhindi Fry",
      "Kadhi",
      "Salad",
      "Curd",
      "Sweet",
      "Jeera Rice",
      "Mixed Veg",
      "Papad",
    ],
    non_veg: ["Chicken Curry", "Egg Curry", "Fish Fry", "Keema", "Chicken Biryani"],
  },
  dinner: {
    veg: [
      "Khichdi",
      "Pulao",
      "Chapati",
      "Mixed Veg",
      "Dal Tadka",
      "Papad",
      "Kheer",
      "Paneer Butter Masala",
      "Veg Biryani",
      "Raita",
      "Moong Dal",
    ],
    non_veg: ["Egg Curry", "Chicken Masala", "Mutton Curry", "Chicken Pulao"],
  },
};

const LOW_COMMENTS = [
  "{item} was not fresh today.",
  "{item} had no seasoning today.",
  "The {meal} portion was too small.",
  "The {meal} was served cold.",
  "Not happy with {item} today.",
  "{item} was too oily and bland.",
  "The queue was long and {item} was still warm.",
];

const MID_COMMENTS = [
  "{item} was okay today.",
  "The {meal} was decent, but the portion was small.",
  "{item} needed a little more seasoning.",
  "Food was warm and service was quick.",
  "The {meal} was average today.",
];

const HIGH_COMMENTS = [
  "Loved the {item}.",
  "{item} was fresh and tasty.",
  "The {meal} was served hot and on time.",
  "Good portion and {item} was well cooked.",
  "One of the best {meal}s this week.",
  "Everything was fresh and well seasoned today.",
];

const REPORT_DESCRIPTIONS = {
  delay: [
    "Dinner was served 40 minutes late.",
    "Breakfast started after the usual time.",
    "Lunch was delayed and the queue kept getting longer.",
    "The evening tea counter opened late.",
  ],
  cleanliness: [
    "Dining tables were not cleaned after lunch.",
    "The water cooler area needs cleaning.",
    "Food trays were left uncleared near the entrance.",
    "The serving counter looked unclean this morning.",
  ],
  quality: [
    "Rice was undercooked today.",
    "The sabzi was too oily and had very little taste.",
    "The dal was watery and needed more seasoning.",
    "The paneer was dry and the portion was small.",
  ],
};

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function randomFor(...parts) {
  const digest = createHash("sha256")
    .update(`${RANDOM_SEED}:${parts.join("\u0000")}`)
    .digest();
  return seededRandom(digest.readUInt32LE(0));
}

function deterministicUuid(...parts) {
  const hex = createHash("sha256")
    .update(`messmate-demo:${parts.join("\u0000")}`)
    .digest("hex")
    .slice(0, 32)
    .split("");
  hex[12] = "5";
  hex[16] = ((Number.parseInt(hex[16], 16) & 3) | 8).toString(16);
  return [
    hex.slice(0, 8).join(""),
    hex.slice(8, 12).join(""),
    hex.slice(12, 16).join(""),
    hex.slice(16, 20).join(""),
    hex.slice(20, 32).join(""),
  ].join("-");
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

function istTimestamp(isoDate, hour, minute = 0) {
  const [year, month, day] = isoDate.split("-").map(Number);
  return Date.UTC(year, month - 1, day, hour, minute) - IST_OFFSET_MS;
}

function mealTimestamp(menuDate, mealType, random) {
  const minute = 5 + Math.floor(random() * 176);
  return istTimestamp(menuDate, MEAL_HOURS[mealType], minute);
}

function randomPastTimestamp(today, random) {
  const date = addDays(today, -Math.floor(random() * PAST_DAYS));
  const hour = 6 + Math.floor(random() * 17);
  const minute = Math.floor(random() * 60);
  return istTimestamp(date, hour, minute);
}

function timestampReserver(gapMinutes, existingRows = []) {
  const timesByUser = new Map();
  for (const row of existingRows) {
    const timestamp = Date.parse(row.created_at);
    if (!Number.isFinite(timestamp)) continue;
    const times = timesByUser.get(row.user_id) ?? [];
    times.push(timestamp);
    timesByUser.set(row.user_id, times);
  }

  return (candidate, userId) => {
    let timestamp = Math.min(candidate, Date.now() - 5 * 60_000);
    const gap = gapMinutes * 60_000;
    const times = timesByUser.get(userId) ?? [];
    while (times.some((existing) => Math.abs(existing - timestamp) < gap)) {
      timestamp -= gap;
    }
    times.push(timestamp);
    timesByUser.set(userId, times);
    return new Date(timestamp).toISOString();
  };
}

function shuffle(items, random) {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const target = Math.floor(random() * (index + 1));
    [copy[index], copy[target]] = [copy[target], copy[index]];
  }
  return copy;
}

function pickStars(weights, random) {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let accumulator = 0;
  for (let index = 0; index < weights.length; index += 1) {
    accumulator += weights[index];
    if (random() * total < accumulator) return index + 1;
  }
  return 5;
}

function menuSignature(items) {
  return [...items].map((item) => item.toLowerCase()).sort().join("\u0000");
}

function sameItems(left, right) {
  return left.length === right.length && left.every((item, index) => item === right[index]);
}

function generateMenu(mess, date, mealType, previousItems) {
  const random = randomFor("menu", mess.id, date, mealType);
  const pool = [
    ...MENU_POOLS[mealType].veg,
    ...(mess.food_type === "veg" ? [] : MENU_POOLS[mealType].non_veg),
  ];
  const previousSignature = previousItems ? menuSignature(previousItems) : null;

  for (let attempt = 0; attempt < 100; attempt += 1) {
    const count = 3 + Math.floor(random() * 4);
    const items = shuffle(pool, random).slice(0, count);
    if (menuSignature(items) !== previousSignature) return items;
  }

  throw new Error(`Could not generate a distinct ${mealType} menu for ${mess.name} on ${date}`);
}

function makeComment(stars, mealType, items, random) {
  const item = items[Math.floor(random() * items.length)] ?? "food";
  const lowerItem = item.toLowerCase();
  const meal = mealType;

  if (stars <= 2) {
    if (lowerItem.includes("dal") && random() < 0.3) return "Dal was too watery today";
    if (meal === "dinner" && random() < 0.15) {
      return "Dinner was served late by 30 minutes";
    }
    return LOW_COMMENTS[Math.floor(random() * LOW_COMMENTS.length)]
      .replaceAll("{item}", item)
      .replaceAll("{meal}", meal);
  }

  if (stars === 3) {
    if (lowerItem.includes("paneer") && random() < 0.3) {
      return "Paneer quantity was less but taste was good";
    }
    return MID_COMMENTS[Math.floor(random() * MID_COMMENTS.length)]
      .replaceAll("{item}", item)
      .replaceAll("{meal}", meal);
  }

  if (lowerItem.includes("chapati") && random() < 0.3) {
    return "Chapati was soft and fresh";
  }
  if (lowerItem.includes("poha") && random() < 0.3) return "Loved the poha";
  return HIGH_COMMENTS[Math.floor(random() * HIGH_COMMENTS.length)]
    .replaceAll("{item}", item)
    .replaceAll("{meal}", meal);
}

function chunks(items, size = BATCH_SIZE) {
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

async function upsertBatches(table, rows, onConflict, returning) {
  const saved = [];
  for (const group of chunks(rows)) {
    let query = supabase.from(table).upsert(group, { onConflict });
    if (returning) query = query.select(returning);
    const { data, error } = await query;
    if (error) throw new Error(`${table}: ${error.message}`);
    saved.push(...(data ?? []));
  }
  return saved;
}

async function listAllUsers() {
  const users = [];
  for (let page = 1; page <= 50; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`auth.users: ${error.message}`);
    users.push(...data.users);
    if (data.users.length < 200) return users;
  }
  throw new Error("auth.users: more than 10,000 users found");
}

async function ensureDemoSchema() {
  for (const table of ["messes", "menus", "ratings", "feedback", "reports"]) {
    const { error } = await supabase.from(table).select("id, is_sample").limit(1);
    if (error) {
      throw new Error(
        `Demo columns are missing on ${table}. Apply supabase/migrations/0005_demo_sample_flags.sql first.`,
      );
    }
  }
}

async function findMyMess(users, messes) {
  const realUsers = users
    .filter((user) => user.email && !user.email.toLowerCase().endsWith("@messmate.test"))
    .sort((left, right) =>
      (left.created_at ?? "").localeCompare(right.created_at ?? ""),
    );

  if (realUsers.length > 0) {
    const profiles = [];
    for (const group of chunks(realUsers.map((user) => user.id), 100)) {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, mess_id")
        .in("id", group);
      if (error) throw new Error(`profiles: ${error.message}`);
      profiles.push(...(data ?? []));
    }
    const profileByUser = new Map(profiles.map((profile) => [profile.id, profile]));
    const messById = new Map(messes.map((mess) => [mess.id, mess]));

    for (const user of realUsers) {
      const mess = messById.get(profileByUser.get(user.id)?.mess_id);
      if (mess && mess.is_sample === false) return mess;
    }
  }

  const nonSampleMesses = messes
    .filter((mess) => mess.is_sample === false)
    .sort((left, right) =>
      `${left.created_at}\u0000${left.name}`.localeCompare(
        `${right.created_at}\u0000${right.name}`,
      ),
    );
  return (
    nonSampleMesses.find((mess) => mess.name === "Sunrise Hostel Mess") ??
    nonSampleMesses[0]
  );
}

async function ensureDemoStudents(users, myMess) {
  const userByEmail = new Map(
    users.map((user) => [user.email?.toLowerCase(), user]).filter(([email]) => email),
  );
  const students = [];

  for (let index = 0; index < DEMO_USER_COUNT; index += 1) {
    const email = `demo.student${index + 1}@messmate.test`;
    const name = DEMO_STUDENTS[index];
    let user = userByEmail.get(email);

    if (user) {
      const { error } = await supabase.auth.admin.updateUserById(user.id, {
        password: PASSWORD,
        email_confirm: true,
        user_metadata: { name, is_demo: true },
      });
      if (error) throw new Error(`${email}: ${error.message}`);
    } else {
      const { data, error } = await supabase.auth.admin.createUser({
        email,
        password: PASSWORD,
        email_confirm: true,
        user_metadata: { name, is_demo: true },
      });
      if (error) throw new Error(`${email}: ${error.message}`);
      user = data.user;
    }

    students.push({ id: user.id, email, name });
  }

  const { error } = await supabase.from("profiles").upsert(
    students.map((student) => ({
      id: student.id,
      name: student.name,
      role: "student",
      mess_id: myMess.id,
    })),
    { onConflict: "id" },
  );
  if (error) throw new Error(`profiles: ${error.message}`);

  return students;
}

async function ensureDemoMesses(messes) {
  const messByKey = new Map(
    messes.map((mess) => [`${mess.name}\u0000${mess.area}`, mess]),
  );
  const messById = new Map(messes.map((mess) => [mess.id, mess]));
  const payloads = [];
  let inserted = 0;
  let updated = 0;
  let unchanged = 0;

  for (const demo of DEMO_MESSES) {
    const key = `${demo.name}\u0000${demo.area}`;
    const existing = messByKey.get(key);
    const preferredId = deterministicUuid("mess", demo.name, demo.area);
    const idConflict = messById.get(preferredId);

    if (existing && existing.is_sample !== true) {
      throw new Error(`Refusing to replace non-demo mess ${existing.name}`);
    }
    if (idConflict && (idConflict.name !== demo.name || idConflict.is_sample !== true)) {
      throw new Error(`Refusing to replace non-demo mess ${idConflict.name}`);
    }

    const id = existing?.id ?? preferredId;
    const payload = {
      id,
      name: demo.name,
      area: demo.area,
      location: `${demo.area}, Pune`,
      address: `Fictional address for demo data, ${demo.area}, Pune`,
      food_type: demo.food_type,
      price_per_meal: demo.price_per_meal,
      is_sample: true,
    };
    payloads.push(payload);

    if (!existing) {
      inserted += 1;
    } else if (
      existing.is_sample !== true ||
      existing.location !== payload.location ||
      existing.address !== payload.address ||
      existing.food_type !== payload.food_type ||
      Number(existing.price_per_meal) !== payload.price_per_meal
    ) {
      updated += 1;
    } else {
      unchanged += 1;
    }
  }

  const saved = await upsertBatches("messes", payloads, "name,area", "id, name, area");
  const savedByKey = new Map(
    saved.map((mess) => [`${mess.name}\u0000${mess.area}`, mess]),
  );
  const result = DEMO_MESSES.map((demo) => {
    const savedMess = savedByKey.get(`${demo.name}\u0000${demo.area}`);
    if (!savedMess) throw new Error(`Mess was not saved: ${demo.name}`);
    return { ...demo, ...savedMess };
  });

  return { messes: result, inserted, updated, unchanged };
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error(
    "Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local before seeding.",
  );
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function main() {
  console.log(`→ Seeding deterministic MESSMATE demo data (seed ${RANDOM_SEED})`);
  await ensureDemoSchema();

  const users = await listAllUsers();
  const { data: messes, error: messesError } = await supabase
    .from("messes")
    .select("id, name, area, location, address, food_type, price_per_meal, is_sample, created_at");
  if (messesError) throw new Error(`messes: ${messesError.message}`);

  const myMess = await findMyMess(users, messes ?? []);
  if (!myMess) throw new Error("No existing non-demo mess was found for MY mess");
  console.log(`  ✓ MY mess: ${myMess.name}`);

  const students = await ensureDemoStudents(users, myMess);
  console.log(`  ✓ ${students.length} demo student users ready and assigned to MY mess`);

  const demoMesses = await ensureDemoMesses(messes ?? []);
  console.log(
    `  ✓ demo messes: ${demoMesses.inserted} inserted, ${demoMesses.updated} updated, ${demoMesses.unchanged} unchanged`,
  );

  const targetMesses = [
    { ...myMess, weights: [2, 6, 18, 46, 28] },
    ...demoMesses.messes,
  ];
  const targetMessIds = targetMesses.map((mess) => mess.id);
  const today = todayInIndia();
  const startDate = addDays(today, -(PAST_DAYS - 1));
  const endDate = addDays(today, FUTURE_DAYS);

  const existingMenus = await fetchAll(
    "menus",
    "id, mess_id, date, meal_type, items, is_sample",
    (query) =>
      query
        .in("mess_id", targetMessIds)
        .gte("date", addDays(startDate, -1))
        .lte("date", endDate),
  );
  const existingMenuByKey = new Map(
    existingMenus.map((menu) => [
      `${menu.mess_id}\u0000${menu.date}\u0000${menu.meal_type}`,
      menu,
    ]),
  );

  const allMenus = [];
  const menuRowsToWrite = [];
  let insertedMenus = 0;
  let updatedMenus = 0;
  let unchangedMenus = 0;
  let preservedMenus = 0;

  for (const mess of targetMesses) {
    const previousByMeal = new Map(
      MEAL_TYPES.map((mealType) => {
        const previous = existingMenuByKey.get(
          `${mess.id}\u0000${addDays(startDate, -1)}\u0000${mealType}`,
        );
        return [mealType, previous?.items];
      }),
    );

    for (let offset = 0; offset < PAST_DAYS + FUTURE_DAYS; offset += 1) {
      const date = addDays(startDate, offset);
      for (const mealType of MEAL_TYPES) {
        const key = `${mess.id}\u0000${date}\u0000${mealType}`;
        const existing = existingMenuByKey.get(key);

        if (existing && existing.is_sample === false) {
          allMenus.push(existing);
          previousByMeal.set(mealType, existing.items);
          preservedMenus += 1;
          continue;
        }

        const items = generateMenu(mess, date, mealType, previousByMeal.get(mealType));
        const row = {
          id: existing?.id ?? deterministicUuid("menu", mess.id, date, mealType),
          mess_id: mess.id,
          date,
          meal_type: mealType,
          items,
          is_sample: true,
        };
        allMenus.push(row);
        previousByMeal.set(mealType, items);

        if (!existing) {
          insertedMenus += 1;
          menuRowsToWrite.push(row);
        } else if (!sameItems(existing.items, items) || existing.is_sample !== true) {
          updatedMenus += 1;
          menuRowsToWrite.push(row);
        } else {
          unchangedMenus += 1;
        }
      }
    }
  }

  if (allMenus.length !== targetMesses.length * (PAST_DAYS + FUTURE_DAYS) * MEAL_TYPES.length) {
    throw new Error("Not every target menu slot was prepared");
  }

  const savedMenus = await upsertBatches(
    "menus",
    menuRowsToWrite,
    "mess_id,date,meal_type",
    "id, mess_id, date, meal_type, items, is_sample",
  );
  const savedMenuByKey = new Map(
    savedMenus.map((menu) => [
      `${menu.mess_id}\u0000${menu.date}\u0000${menu.meal_type}`,
      menu,
    ]),
  );
  const finalMenus = allMenus.map(
    (menu) =>
      savedMenuByKey.get(`${menu.mess_id}\u0000${menu.date}\u0000${menu.meal_type}`) ??
      menu,
  );
  console.log(
    `  ✓ menus ${startDate} → ${endDate}: ${insertedMenus} inserted, ${updatedMenus} updated, ${unchangedMenus} unchanged, ${preservedMenus} non-demo preserved`,
  );

  const pastMenus = finalMenus.filter((menu) => menu.date <= today);
  const menuById = new Map(finalMenus.map((menu) => [menu.id, menu]));
  const demoUserIds = students.map((student) => student.id);
  const existingRatings = [];

  for (const group of chunks(pastMenus.map((menu) => menu.id), 80)) {
    const { data, error } = await supabase
      .from("ratings")
      .select("id, user_id, menu_id, stars, created_at, is_sample")
      .in("menu_id", group)
      .in("user_id", demoUserIds);
    if (error) throw new Error(`ratings: ${error.message}`);
    existingRatings.push(...(data ?? []));
  }

  const existingRatingByPair = new Map(
    existingRatings.map((rating) => [`${rating.user_id}\u0000${rating.menu_id}`, rating]),
  );
  const blockedRatingUsers = new Map();
  for (const rating of existingRatings) {
    if (rating.is_sample !== false) continue;
    const blocked = blockedRatingUsers.get(rating.menu_id) ?? new Set();
    blocked.add(rating.user_id);
    blockedRatingUsers.set(rating.menu_id, blocked);
  }

  const reserveRatingTime = timestampReserver(
    11,
    existingRatings.filter((rating) => rating.is_sample === true),
  );
  const ratingRows = [];
  const ratingRowsToWrite = [];
  let insertedRatings = 0;
  let updatedRatings = 0;
  let unchangedRatings = 0;

  for (const mess of targetMesses) {
    for (const menu of pastMenus.filter((entry) => entry.mess_id === mess.id)) {
      const random = randomFor("ratings", menu.id);
      const blocked = blockedRatingUsers.get(menu.id) ?? new Set();
      const candidates = students.filter((student) => !blocked.has(student.id));
      if (candidates.length < 3) {
        throw new Error(`Fewer than three demo students are available for ${menu.id}`);
      }
      const count = 3 + Math.floor(random() * 13);
      const selected = shuffle(candidates, random).slice(0, count);

      for (const student of selected) {
        const pair = `${student.id}\u0000${menu.id}`;
        const existing = existingRatingByPair.get(pair);
        const stars = pickStars(mess.weights, random);
        const candidateTime = mealTimestamp(menu.date, menu.meal_type, random);
        const row = {
          id: existing?.id ?? deterministicUuid("rating", student.id, menu.id),
          user_id: student.id,
          menu_id: menu.id,
          stars,
          created_at: existing?.created_at ?? reserveRatingTime(candidateTime, student.id),
          is_sample: true,
        };
        ratingRows.push(row);

        if (!existing) {
          insertedRatings += 1;
          ratingRowsToWrite.push(row);
        } else if (existing.stars !== stars || existing.is_sample !== true) {
          updatedRatings += 1;
          ratingRowsToWrite.push(row);
        } else {
          unchangedRatings += 1;
        }
      }
    }
  }

  await upsertBatches("ratings", ratingRowsToWrite, "user_id,menu_id");
  console.log(
    `  ✓ ratings: ${insertedRatings} inserted, ${updatedRatings} updated, ${unchangedRatings} unchanged`,
  );

  const existingFeedback = [];
  for (const group of chunks(pastMenus.map((menu) => menu.id), 80)) {
    const { data, error } = await supabase
      .from("feedback")
      .select("id, user_id, menu_id, comment, created_at, is_sample")
      .in("menu_id", group)
      .in("user_id", demoUserIds);
    if (error) throw new Error(`feedback: ${error.message}`);
    existingFeedback.push(...(data ?? []));
  }

  const existingFeedbackByPair = new Map();
  for (const feedback of existingFeedback) {
    const pair = `${feedback.user_id}\u0000${feedback.menu_id}`;
    const current = existingFeedbackByPair.get(pair);
    if (!current || (feedback.is_sample && !current.is_sample)) {
      existingFeedbackByPair.set(pair, feedback);
    }
  }

  const reserveFeedbackTime = timestampReserver(
    11,
    existingFeedback.filter((feedback) => feedback.is_sample === true),
  );
  const feedbackRows = [];
  const feedbackRowsToWrite = [];
  let insertedFeedback = 0;
  let updatedFeedback = 0;
  let unchangedFeedback = 0;
  const allocation = targetMesses.map((_, index) =>
    Math.floor(FEEDBACK_COUNT / targetMesses.length) + (index < FEEDBACK_COUNT % targetMesses.length ? 1 : 0),
  );

  targetMesses.forEach((mess, messIndex) => {
    const candidates = ratingRows.filter((rating) => menuById.get(rating.menu_id)?.mess_id === mess.id);
    const random = randomFor("feedback-selection", mess.id, startDate);
    const selected = shuffle(candidates, random).slice(0, allocation[messIndex]);

    for (const rating of selected) {
      const menu = menuById.get(rating.menu_id);
      const commentRandom = randomFor("comment", rating.user_id, rating.menu_id);
      const comment = makeComment(rating.stars, menu.meal_type, menu.items, commentRandom);
      const pair = `${rating.user_id}\u0000${rating.menu_id}`;
      const existing = existingFeedbackByPair.get(pair);
      const row = {
        id: existing?.id ?? deterministicUuid("feedback", rating.user_id, rating.menu_id),
        user_id: rating.user_id,
        menu_id: rating.menu_id,
        comment,
        created_at:
          existing?.created_at ??
          reserveFeedbackTime(
            mealTimestamp(menu.date, menu.meal_type, commentRandom),
            rating.user_id,
          ),
        is_sample: true,
      };
      feedbackRows.push(row);

      if (!existing) {
        insertedFeedback += 1;
        feedbackRowsToWrite.push(row);
      } else if (existing.comment !== comment || existing.is_sample !== true) {
        updatedFeedback += 1;
        feedbackRowsToWrite.push(row);
      } else {
        unchangedFeedback += 1;
      }
    }
  });

  if (feedbackRows.length !== FEEDBACK_COUNT) {
    throw new Error(`Expected ${FEEDBACK_COUNT} feedback rows, prepared ${feedbackRows.length}`);
  }
  await upsertBatches("feedback", feedbackRowsToWrite, "id");
  console.log(
    `  ✓ feedback: ${insertedFeedback} inserted, ${updatedFeedback} updated, ${unchangedFeedback} unchanged`,
  );

  const reportRandom = randomFor("reports", today);
  const messOrder = shuffle(targetMesses, reportRandom);
  const reportStudents = shuffle(students, reportRandom).slice(0, REPORT_COUNT);
  const categories = ["delay", "cleanliness", "quality"];
  const statuses = ["open", "in_progress", "resolved"];
  const reportPlans = Array.from({ length: REPORT_COUNT }, (_, index) => {
    const random = randomFor("report", index);
    const category = categories[index % categories.length];
    const descriptions = REPORT_DESCRIPTIONS[category];
    return {
      id: deterministicUuid("report", index),
      user_id: reportStudents[index].id,
      mess_id: messOrder[index % messOrder.length].id,
      category,
      description: descriptions[Math.floor(random() * descriptions.length)],
      status: statuses[Math.floor(index / 5)],
      candidateTime: randomPastTimestamp(today, random),
      is_sample: true,
    };
  });

  const { data: existingReports, error: reportsError } = await supabase
    .from("reports")
    .select("id, user_id, mess_id, category, description, status, created_at, is_sample")
    .in("id", reportPlans.map((report) => report.id));
  if (reportsError) throw new Error(`reports: ${reportsError.message}`);
  const existingReportById = new Map((existingReports ?? []).map((report) => [report.id, report]));
  const reserveReportTime = timestampReserver(
    25,
    (existingReports ?? []).filter((report) => report.is_sample === true),
  );
  const reportRows = [];
  const reportRowsToWrite = [];
  let insertedReports = 0;
  let updatedReports = 0;
  let unchangedReports = 0;

  for (const plan of reportPlans) {
    const existing = existingReportById.get(plan.id);
    if (existing && existing.is_sample !== true) {
      throw new Error(`Refusing to replace non-demo report ${plan.id}`);
    }
    const row = {
      id: plan.id,
      user_id: plan.user_id,
      mess_id: plan.mess_id,
      category: plan.category,
      description: plan.description,
      status: plan.status,
      created_at: existing?.created_at ?? reserveReportTime(plan.candidateTime, plan.user_id),
      is_sample: true,
    };
    delete row.candidateTime;
    reportRows.push(row);

    if (!existing) {
      insertedReports += 1;
      reportRowsToWrite.push(row);
    } else if (
      existing.user_id !== row.user_id ||
      existing.mess_id !== row.mess_id ||
      existing.category !== row.category ||
      existing.description !== row.description ||
      existing.status !== row.status ||
      existing.is_sample !== true
    ) {
      updatedReports += 1;
      reportRowsToWrite.push(row);
    } else {
      unchangedReports += 1;
    }
  }

  await upsertBatches("reports", reportRowsToWrite, "id");
  console.log(
    `  ✓ reports: ${insertedReports} inserted, ${updatedReports} updated, ${unchangedReports} unchanged`,
  );

  const sampleTotals = {};
  for (const table of ["messes", "menus", "ratings", "feedback", "reports"]) {
    const { count, error } = await supabase
      .from(table)
      .select("id", { count: "exact", head: true })
      .eq("is_sample", true);
    if (error) throw new Error(`${table}: ${error.message}`);
    sampleTotals[table] = count ?? 0;
  }

  const { data: stats, error: statsError } = await supabase.rpc("mess_directory_stats", {
    p_mess_ids: targetMessIds,
  });
  if (statsError) throw new Error(`mess_directory_stats: ${statsError.message}`);
  const statsByMess = new Map((stats ?? []).map((entry) => [entry.mess_id, entry]));

  console.log("\nDemo data summary");
  console.log(
    `  messes: ${demoMesses.inserted} inserted, ${demoMesses.updated} updated, ${sampleTotals.messes} sample total`,
  );
  console.log(
    `  menus: ${insertedMenus} inserted, ${updatedMenus} updated, ${sampleTotals.menus} sample total`,
  );
  console.log(
    `  ratings: ${insertedRatings} inserted, ${updatedRatings} updated, ${sampleTotals.ratings} sample total`,
  );
  console.log(
    `  feedback: ${insertedFeedback} inserted, ${updatedFeedback} updated, ${sampleTotals.feedback} sample total`,
  );
  console.log(
    `  reports: ${insertedReports} inserted, ${updatedReports} updated, ${sampleTotals.reports} sample total`,
  );
  console.log(`  demo students: ${students.length}`);
  console.log("\nDirectory aggregates");
  for (const mess of targetMesses) {
    const entry = statsByMess.get(mess.id);
    const average = entry?.avg_stars == null ? "–" : Number(entry.avg_stars).toFixed(2);
    console.log(
      `  ${mess.name.padEnd(28)} ${average.padStart(5)}★  ${String(entry?.rating_count ?? 0).padStart(5)} ratings  ${String(entry?.comment_count ?? 0).padStart(3)} comments`,
    );
  }
  console.log(`\nDemo login: demo.student1@messmate.test / ${PASSWORD}`);
}

main().catch((error) => {
  console.error(`\nDemo seed failed: ${error.message}`);
  process.exitCode = 1;
});
