import type { Queryable } from "./db";
import { hashPassword } from "./password";
import { addDays, mealTimestamp, todayISO } from "./meals";
import type { MealType, Mess } from "./types";

/**
 * Demo dataset
 * ------------------------------------------------------------------
 * Four messes with distinct prices and rating profiles, thirty days of history
 * and a week of menus ahead. Ratings are generated with a seeded RNG so every
 * fresh install looks the same and each mess keeps a stable average:
 *
 *   Shree Sai  ~4.4  ·  Sunrise ~4.4  ·  Green Valley ~3.4  ·  Hilltop ~2.0
 *
 * Hilltop sits under the 2.5 "needs attention" line so the admin console always
 * has something real to flag.
 */

/** All seeded accounts share one password, supplied by the caller. */

const MEAL_ORDER: MealType[] = ["breakfast", "lunch", "dinner"];

type MessSeed = {
  id: string;
  name: string;
  location: string;
  address: string;
  price: number;
  tagline: string;
  accent: Mess["accent"];
  /** share of 1…5 star ratings */
  weights: [number, number, number, number, number];
  students: { email: string; name: string }[];
  menu: Record<MealType, string[][]>;
};

const MESSES: MessSeed[] = [
  {
    id: "sunrise",
    name: "Sunrise Hostel Mess",
    location: "Warje, Pune",
    address: "Sunrise Boys Hostel, Warje Malwadi Road, Pune 411058",
    price: 62,
    tagline: "Home-style Maharashtrian thalis, chai on the hour.",
    accent: "orange",
    weights: [1, 2, 6, 36, 55],
    students: [
      { email: "aarav@messmate.test", name: "Aarav Sharma" },
      { email: "diya@messmate.test", name: "Diya Patel" },
      { email: "kabir@messmate.test", name: "Kabir Nair" },
    ],
    menu: {
      breakfast: [
        ["Poha", "Jalebi", "Boiled Egg", "Banana", "Masala Chai"],
        ["Idli", "Coconut Chutney", "Sambar", "Sprouts", "Filter Coffee"],
        ["Aloo Paratha", "Curd", "Butter", "Tomato Chutney", "Adrak Chai"],
        ["Misal Pav", "Farsan", "Onion & Lemon", "Buttermilk", "Chai"],
        ["Upma", "Sabudana Vada", "Curd", "Papaya", "Masala Chai"],
        ["Puri Bhaji", "Boiled Egg", "Banana", "Milk", "Chai"],
        ["Dhokla", "Khaman", "Green Chutney", "Coconut Chutney", "Masala Chai"],
      ],
      lunch: [
        ["Roti", "Dal Tadka", "Jeera Rice", "Aloo Gobi", "Curd", "Salad"],
        ["Roti", "Rajma Masala", "Steamed Rice", "Bhindi Fry", "Buttermilk"],
        ["Roti", "Chana Masala", "Lemon Rice", "Cabbage Poriyal", "Curd"],
        ["Roti", "Dal Palak", "Veg Pulao", "Baingan Bharta", "Raita"],
        ["Roti", "Kadhi Pakoda", "Steamed Rice", "Aloo Matar", "Salad"],
        ["Roti", "Dal Fry", "Veg Biryani", "Paneer Tikka Masala", "Raita"],
        ["Roti", "Sambar", "Steamed Rice", "Beans Usili", "Curd", "Papad"],
      ],
      dinner: [
        ["Roti", "Paneer Butter Masala", "Steamed Rice", "Veg Kofta", "Salad"],
        ["Roti", "Mix Veg Sabzi", "Moong Dal Khichdi", "Tomato Chutney"],
        ["Roti", "Sev Tamatar Sabzi", "Steamed Rice", "Paneer Bhurji", "Salad"],
        ["Roti", "Dal Makhani", "Jeera Rice", "Aloo Jeera", "Salad"],
        ["Roti", "Veg Kolhapuri", "Steamed Rice", "Moong Dal", "Curd"],
        ["Pav Bhaji", "Masala Rice", "Onion Salad", "Kheer"],
        ["Roti", "Masoor Dal", "Steamed Rice", "Lauki Sabzi", "Salad"],
      ],
    },
  },
  {
    id: "green-valley",
    name: "Green Valley Hostel Mess",
    location: "Aundh, Pune",
    address: "Green Valley Hostel, Baner Road, Aundh, Pune 411045",
    price: 48,
    tagline: "Budget-friendly plates with a rotating South Indian counter.",
    accent: "green",
    weights: [4, 12, 38, 32, 14],
    students: [
      { email: "ishita@messmate.test", name: "Ishita Deshmukh" },
      { email: "rohan@messmate.test", name: "Rohan Kale" },
      { email: "tara@messmate.test", name: "Tara Menon" },
    ],
    menu: {
      breakfast: [
        ["Bread Omelette", "Milk Tea", "Banana"],
        ["Dalia", "Curd", "Seasonal Fruit"],
        ["Paratha", "Aloo Sabzi", "Chai"],
        ["Idli", "Sambar", "Chutney"],
        ["Poha", "Sev", "Lemon Wedge"],
        ["Upma", "Coconut Chutney", "Tea"],
        ["Sandalwadi Pav", "Egg Curry", "Chai"],
      ],
      lunch: [
        ["Roti", "Dal", "Rice", "Aloo Bhaji", "Salad"],
        ["Roti", "Rajma", "Rice", "Cabbage Sabzi"],
        ["Roti", "Mix Dal", "Jeera Rice", "Gobi Masala"],
        ["Rice", "Sambar", "Vatha Kari", "Curd"],
        ["Roti", "Chana Masala", "Rice", "Papad"],
        ["Veg Pulao", "Raita", "Boondi"],
        ["Roti", "Kadhi", "Rice", "Pickle"],
      ],
      dinner: [
        ["Roti", "Paneer Masala", "Rice", "Salad"],
        ["Roti", "Dal Tadka", "Rice", "Aloo Matar"],
        ["Pav Bhaji", "Salad", "Kadhi"],
        ["Roti", "Aloo Gobhi", "Rice", "Curd"],
        ["Khichdi", "Kadhi", "Papad"],
        ["Roti", "Chole", "Rice", "Salad"],
        ["Rice", "Veg Curry", "Dal", "Curd"],
      ],
    },
  },
  {
    id: "shree-sai",
    name: "Shree Sai Chatralaya",
    location: "Karve Nagar, Pune",
    address: "Shree Sai Chatralaya, ITM Road, Karve Nagar, Pune 411052",
    price: 75,
    tagline: "Premium thali mess with a sweet at every lunch.",
    accent: "violet",
    weights: [0, 2, 10, 33, 55],
    students: [
      { email: "ananya@messmate.test", name: "Ananya Iyer" },
      { email: "vikram@messmate.test", name: "Vikram Singh" },
      { email: "sara@messmate.test", name: "Sara Sheikh" },
    ],
    menu: {
      breakfast: [
        ["Masala Dosa", "Sambar", "Three Chutneys", "Filter Coffee"],
        ["Rava Upma", "Medu Vada", "Coconut Chutney", "Milk"],
        ["Idli", "Medu Vada", "Sambar", "Podi", "Filter Coffee"],
        ["Kande Pohe", "Lassi", "Banana"],
        ["Appam", "Coconut Stew", "Vegetable Kurma"],
        ["Poori with Potato Kurma", "Kesari", "Chai"],
        ["Uttapam", "Tomato Chutney", "Curd", "Fruit Bowl"],
      ],
      lunch: [
        ["Ghee Rice", "Sambar", "Beans Poriyal", "Curd", "Payasam"],
        ["Roti", "Paneer Labdar", "Jeera Rice", "Palak Dal", "Raita"],
        ["Veg Thali", "Four Sabzi", "Dal", "Roti", "Rice", "Sweet"],
        ["Coconut Rice", "Veg Chutney", "Mor Kuzhambu", "Boondi"],
        ["Lemon Rice", "Rajma Gashi", "Cucumber Salad", "Curd"],
        ["Bisi Bele Bath", "Kosambari", "Potato Chips", "Buttermilk"],
        ["Roti", "Dal Makhani", "Veg Kolhapuri", "Jeera Rice", "Gulab Jamun"],
      ],
      dinner: [
        ["Malai Kofta", "Butter Roti", "Steamed Rice", "Gajar Halwa"],
        ["Chole Kulche", "Dahi", "Onion Salad", "Masala Chaas"],
        ["Palak Paneer", "Roomali Roti", "Dal Tadka", "Raita"],
        ["Veg Biryani", "Kanjhi", "Boondi Raita", "Soya Cubes"],
        ["Rasam Rice", "Bhindi Masala", "Roti", "Papad"],
        ["Paneer Bhurji", "Paratha", "Curd", "Achar"],
        ["Tomato Rice", "Veg Kofta", "Papad", "Ice Cream"],
      ],
    },
  },
  {
    id: "hilltop",
    name: "Hilltop Boys Hostel Mess",
    location: "Baner, Pune",
    address: "Hilltop Boys Hostel, Mumbai–Pandharpur Road, Baner, Pune 411045",
    price: 40,
    tagline: "The cheapest plate on the list — and the reviews show it.",
    accent: "rose",
    weights: [40, 35, 15, 7, 3],
    students: [
      { email: "neha@messmate.test", name: "Neha Bhosale" },
      { email: "farhan@messmate.test", name: "Farhan Qureshi" },
      { email: "aditya@messmate.test", name: "Aditya Rane" },
    ],
    menu: {
      breakfast: [
        ["Bread Butter", "Tea"],
        ["Poha", "Chai"],
        ["Paratha", "Achar"],
        ["Idli", "Sambar"],
        ["Daliya", "Milk"],
        ["Bread Omelette", "Tea"],
        ["Upma", "Chai"],
      ],
      lunch: [
        ["Roti", "Dal", "Aloo Sabzi"],
        ["Rice", "Dal", "Pickle"],
        ["Roti", "Rajma", "Salad"],
        ["Rice", "Veg Curry"],
        ["Roti", "Chana", "Curd"],
        ["Rice", "Sambar", "Vadi"],
        ["Roti", "Dal Fry"],
      ],
      dinner: [
        ["Roti", "Dal", "Aloo Bhaji"],
        ["Rice", "Paneer Curry"],
        ["Roti", "Mix Sabzi", "Dal"],
        ["Rice", "Sambar"],
        ["Bread Sabzi", "Tea"],
        ["Roti", "Rajma"],
        ["Khichdi", "Kadhi"],
      ],
    },
  },
];

const POSITIVE_COMMENTS = [
  "The paneer today was properly spiced and still hot when I reached.",
  "Whoever made the dal today deserves a raise. Perfect consistency.",
  "Fruit was fresh this week — thank you for listening to the last feedback.",
  "Lunch queue moved fast and the rotis were soft.",
  "Loved the misal. Farsan was crisp, not soggy.",
];

const MIXED_COMMENTS = [
  "Dal was a bit watery today, rest of the thali was fine.",
  "Sabzi was good but the rice was cold by the time we sat down.",
  "Decent plate, though the salad was just onion and cucumber again.",
  "Breakfast was okay — chai had been sitting out too long.",
  "Too much oil in the aloo sabzi for a weekday lunch.",
];

const NEGATIVE_COMMENTS = [
  "Roti was hard as a chapati from yesterday and the dal had no salt.",
  "Found a hair in the sabzi. Please look at the kitchen hygiene.",
  "Same bland menu three days running — please change the cycle.",
  "Food ran out before the second batch came in for lunch.",
  "Very little paneer, mostly gravy. For this price it is unfair.",
];

const REPORTS: {
  mess: string;
  studentEmail: string;
  category: "food_quality" | "hygiene" | "staff" | "timing" | "other";
  description: string;
  status: "open" | "in_progress" | "resolved";
  daysAgo: number;
}[] = [
  {
    mess: "sunrise",
    studentEmail: "aarav@messmate.test",
    category: "hygiene",
    description:
      "The serving counter had spilled dal from the morning shift still on it at lunch. Needs a wipe-down between meals.",
    status: "open",
    daysAgo: 1,
  },
  {
    mess: "sunrise",
    studentEmail: "diya@messmate.test",
    category: "food_quality",
    description:
      "Saturday dinner paneer was undercooked and rubbery. Three of us at the table left most of it.",
    status: "in_progress",
    daysAgo: 3,
  },
  {
    mess: "sunrise",
    studentEmail: "kabir@messmate.test",
    category: "timing",
    description:
      "Dinner opens at 20:20 instead of 20:00 most days, and the second batch gets cold rice.",
    status: "open",
    daysAgo: 5,
  },
  {
    mess: "sunrise",
    studentEmail: "aarav@messmate.test",
    category: "staff",
    description:
      "Requesting a second serving is met with a lot of resistance even when food is left over.",
    status: "resolved",
    daysAgo: 12,
  },
  {
    mess: "hilltop",
    studentEmail: "neha@messmate.test",
    category: "hygiene",
    description:
      "Drinking water dispenser filter has not been changed this month. Water tastes metallic.",
    status: "open",
    daysAgo: 2,
  },
  {
    mess: "green-valley",
    studentEmail: "rohan@messmate.test",
    category: "other",
    description:
      "The menu board still shows last week's cycle, so nobody knows what is being served.",
    status: "in_progress",
    daysAgo: 4,
  },
];

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickStars(
  weights: [number, number, number, number, number],
  value: number,
): number {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let accumulator = 0;

  for (let index = 0; index < weights.length; index += 1) {
    accumulator += weights[index];
    if (value * total < accumulator) return index + 1;
  }
  return 5;
}

const DEMO_ACCOUNTS = {
  admin: "admin@messmate.test",
  student: "aarav@messmate.test",
};

/**
 * Fills an empty database with the demo messes, menus and ratings. Called once
 * by `lib/db.ts` on first open (development, or production with SEED_DEMO_DATA=1)
 * with a password from `lib/demo.ts` — never a hard-coded one in production.
 */
export async function seedDatabase(
  tx: Queryable,
  password: string,
): Promise<void> {
  const random = seededRandom(20261207);
  const passwordHash = hashPassword(password);
  const today = todayISO();
  const createdAt = new Date().toISOString();

  const statement = (sql: string) => ({
    run: (...params: (string | number | null)[]) => tx.run(sql, ...params),
  });

  const insertMess = statement(
    `INSERT INTO messes (id, name, location, address, price_per_meal, tagline, accent)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  const insertUser = statement(
    `INSERT INTO users (id, email, name, role, mess_id, password_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  const insertMenu = statement(
    `INSERT INTO menus (id, mess_id, date, meal_type, updated_at)
     VALUES (?, ?, ?, ?, ?)`,
  );
  const insertItem = statement(
    `INSERT INTO menu_items (id, menu_id, name, position) VALUES (?, ?, ?, ?)`,
  );
  const insertRating = statement(
    `INSERT INTO ratings (id, user_id, menu_id, stars, created_at)
     VALUES (?, ?, ?, ?, ?)`,
  );
  const insertFeedback = statement(
    `INSERT INTO feedback (id, user_id, menu_id, comment, created_at)
     VALUES (?, ?, ?, ?, ?)`,
  );
  const insertFlag = statement(
    `INSERT INTO dish_flags (id, user_id, item_id, created_at) VALUES (?, ?, ?, ?)`,
  );
  const insertReport = statement(
    `INSERT INTO reports (id, user_id, mess_id, category, description, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );

  const comments = {
    5: POSITIVE_COMMENTS,
    4: POSITIVE_COMMENTS,
    3: MIXED_COMMENTS,
    2: NEGATIVE_COMMENTS,
    1: NEGATIVE_COMMENTS,
  } as const;

  const students: { id: string; mess: string }[] = [];

  {
    for (const seed of MESSES) {
      await insertMess.run(
        seed.id,
        seed.name,
        seed.location,
        seed.address,
        seed.price,
        seed.tagline,
        seed.accent,
      );

      const isDemoAdmin = seed.id === "sunrise";
      await insertUser.run(
        `admin-${seed.id}`,
        isDemoAdmin ? DEMO_ACCOUNTS.admin : `admin.${seed.id}@messmate.test`,
        isDemoAdmin ? "Meera Joshi" : `${seed.name.split(" ")[0]} Secretary`,
        "admin",
        seed.id,
        passwordHash,
        createdAt,
      );

      for (const student of seed.students) {
        const id = `user-${student.email.split("@")[0]}`;
        await insertUser.run(
          id,
          student.email,
          student.name,
          "student",
          seed.id,
          passwordHash,
          createdAt,
        );
        students.push({ id, mess: seed.id });
      }
    }

    for (const seed of MESSES) {
      const messStudents = students.filter((student) => student.mess === seed.id);

      for (let offset = -30; offset <= 7; offset += 1) {
        const date = addDays(today, offset);
        const dayIndex = Math.abs(offset) % 7;

        for (const mealType of MEAL_ORDER) {
          const menuId = `menu-${seed.id}-${date}-${mealType}`;
          await insertMenu.run(menuId, seed.id, date, mealType, createdAt);
          const dayDishes = seed.menu[mealType][dayIndex];
          for (let index = 0; index < dayDishes.length; index += 1) {
            await insertItem.run(
              `${menuId}-${index}`,
              menuId,
              dayDishes[index],
              index,
            );
          }

          // Ratings only exist for meals that have already been served.
          if (offset > 0) continue;

          for (const student of messStudents) {
            if (random() > 0.72) continue;

            const stars = pickStars(seed.weights, random());
            const at = mealTimestamp(date, mealType, Math.floor(random() * 90));
            await insertRating.run(
              `rating-${menuId}-${student.id}`,
              student.id,
              menuId,
              stars,
              at,
            );

            // A dish is flagged when a meal went badly wrong, which is what the
            // admin "most flagged dishes" card is built from.
            if (stars <= 2 && random() < 0.45) {
              const dishes = seed.menu[mealType][dayIndex];
              const index = Math.floor(random() * dishes.length);
              await insertFlag.run(
                `flag-${menuId}-${student.id}-${index}`,
                student.id,
                `${menuId}-${index}`,
                at,
              );
            }

            if (random() < 0.16) {
              const pool = comments[stars as 1 | 2 | 3 | 4 | 5];
              await insertFeedback.run(
                `feedback-${menuId}-${student.id}`,
                student.id,
                menuId,
                pool[Math.floor(random() * pool.length)],
                at,
              );
            }
          }
        }
      }
    }

    for (const report of REPORTS) {
      const student = students.find(
        (candidate) =>
          candidate.mess === report.mess &&
          candidate.id === `user-${report.studentEmail.split("@")[0]}`,
      );
      if (!student) continue;

      const timestamp = new Date(
        Date.now() - report.daysAgo * 24 * 60 * 60 * 1000,
      ).toISOString();

      await insertReport.run(
        `report-${report.mess}-${report.daysAgo}`,
        student.id,
        report.mess,
        report.category,
        report.description,
        report.status,
        timestamp,
        timestamp,
      );
    }

  }
}
