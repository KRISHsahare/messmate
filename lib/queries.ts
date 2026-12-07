import { all, get } from "./db";
import { MEAL_LABEL, MEAL_ORDER, addDays, todayISO } from "./meals";
import { lockRemainingMs } from "./throttle";
import {
  ATTENTION_THRESHOLD,
  buildMealComparison,
  buildTrendSeries,
  monthWindow,
  needsAttention,
  recentDates,
  weekWindow,
  weightedAverage,
  type MealComparison,
  type RatedMeal,
  type TrendPoint,
} from "./metrics";
import type {
  MealType,
  Menu,
  Mess,
  Report,
  ReportCategory,
  ReportStatus,
  Role,
} from "./types";

/**
 * Read layer
 * ------------------------------------------------------------------
 * Every page gets its data through these functions, and every one of them is a
 * parameterised SQL query — no string interpolation of user input. Components
 * never touch the database directly.
 *
 * They are async because the Postgres driver is; the SQL itself is engine-neutral
 * (see `lib/db.ts`, which rewrites `?` to `$n`).
 */

type Param = string | number | null;
type Row = Record<string, unknown>;

function text(value: unknown): string {
  return value === null || value === undefined ? "" : String(value);
}

function num(value: unknown): number {
  return Number(value ?? 0);
}

function nullableNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

const MEAL_SORT = `CASE m.meal_type WHEN 'breakfast' THEN 0 WHEN 'lunch' THEN 1 ELSE 2 END`;

function maskName(name: string): string {
  const parts = name.trim().split(/\s+/);
  const initials = parts
    .slice(0, 2)
    .map((part) => `${part.charAt(0).toUpperCase()}.`)
    .join(" ");
  return initials || "A resident";
}

function toMess(row: Row): Mess {
  return {
    id: text(row.id),
    name: text(row.name),
    location: text(row.location),
    address: text(row.address),
    price_per_meal: num(row.price_per_meal),
    tagline: text(row.tagline),
    accent: text(row.accent) as Mess["accent"],
  };
}

export async function messById(id: string): Promise<Mess | null> {
  const row = await get("SELECT * FROM messes WHERE id = ?", id);
  return row ? toMess(row) : null;
}

export async function allMesses(): Promise<Mess[]> {
  return (await all("SELECT * FROM messes ORDER BY name")).map(toMess);
}

/** A user row including the hash — server-side only, never sent to a page. */
export type UserRecord = {
  id: string;
  name: string;
  email: string;
  role: Role;
  /** Null until the account picks a mess after signing in. */
  mess_id: string | null;
  password_hash: string;
};

export async function userByEmail(email: string): Promise<UserRecord | null> {
  const row = await get(
    `SELECT id, name, email, role, mess_id, password_hash
     FROM users WHERE lower(email) = lower(?)`,
    email.trim(),
  );
  if (!row) return null;
  return {
    id: text(row.id),
    name: text(row.name),
    email: text(row.email),
    role: text(row.role) as Role,
    mess_id:
      row.mess_id === null || row.mess_id === undefined
        ? null
        : text(row.mess_id),
    password_hash: text(row.password_hash),
  };
}

export type AccessAccount = {
  id: string;
  name: string;
  email: string;
  role: Role;
  failedAttempts: number;
  /** Milliseconds left on the sign-in lockout; 0 when the account is usable. */
  lockedForMs: number;
  lastFailureAt: string | null;
};

/** Everyone in the mess, with the lockout state the admin can act on. */
export async function accessAccounts(messId: string): Promise<AccessAccount[]> {
  return (
    await all(
      `SELECT u.id AS id, u.name AS name, u.email AS email, u.role AS role,
              COALESCE(lf.count, 0) AS failures, lf.last_at AS last_at
       FROM users u
       LEFT JOIN login_failures lf ON lf.email = lower(u.email)
       WHERE u.mess_id = ?
       ORDER BY u.role, u.name`,
      messId,
    )
  ).map((row) => {
    const failures = num(row.failures);
    const lastAt = row.last_at === null ? null : text(row.last_at);

    return {
      id: text(row.id),
      name: text(row.name),
      email: text(row.email),
      role: text(row.role) as Role,
      failedAttempts: failures,
      lockedForMs: lastAt ? lockRemainingMs(failures, lastAt) : 0,
      lastFailureAt: lastAt,
    };
  });
}

export type DishItem = { id: string; name: string };

async function dishItemsFor(menuId: string): Promise<DishItem[]> {
  return (
    await all(
      "SELECT id, name FROM menu_items WHERE menu_id = ? ORDER BY position",
      menuId,
    )
  ).map((row) => ({ id: text(row.id), name: text(row.name) }));
}

async function flaggedItemsFor(
  menuId: string,
  userId?: string,
): Promise<string[]> {
  if (!userId) return [];
  return (
    await all(
      `SELECT df.item_id AS id
       FROM dish_flags df
       JOIN menu_items mi ON mi.id = df.item_id
       WHERE mi.menu_id = ? AND df.user_id = ?`,
      menuId,
      userId,
    )
  ).map((row) => text(row.id));
}

export type MealView = {
  menuId: string;
  mealType: MealType;
  averageStars: number | null;
  ratingCount: number;
  myRating: number | null;
  needsAttention: boolean;
  dishes: DishItem[];
  flaggedItemIds: string[];
};

export async function mealViews(
  messId: string,
  date: string,
  userId?: string,
): Promise<MealView[]> {
  const rows = await all(
    `SELECT m.id, m.meal_type,
       (SELECT COUNT(*) FROM ratings r WHERE r.menu_id = m.id) AS rating_count,
       (SELECT AVG(r.stars) FROM ratings r WHERE r.menu_id = m.id) AS average,
       (SELECT r.stars FROM ratings r WHERE r.menu_id = m.id AND r.user_id = ?) AS mine
     FROM menus m
     WHERE m.mess_id = ? AND m.date = ? AND m.deleted_at IS NULL
     ORDER BY ${MEAL_SORT}`,
    userId ?? "",
    messId,
    date,
  );

  return Promise.all(
    rows.map(async (row) => {
      const id = text(row.id);
      const averageStars = nullableNumber(row.average);

      return {
        menuId: id,
        mealType: text(row.meal_type) as MealType,
        averageStars,
        ratingCount: num(row.rating_count),
        myRating: nullableNumber(row.mine),
        needsAttention: needsAttention(averageStars),
        dishes: await dishItemsFor(id),
        flaggedItemIds: await flaggedItemsFor(id, userId),
      };
    }),
  );
}

export async function todayMeals(
  messId: string,
  date = todayISO(),
): Promise<{ mealType: MealType; items: string[] }[]> {
  const rows = await all(
    `SELECT m.id, m.meal_type FROM menus m
     WHERE m.mess_id = ? AND m.date = ? AND m.deleted_at IS NULL
     ORDER BY ${MEAL_SORT}`,
    messId,
    date,
  );

  return Promise.all(
    rows.map(async (row) => ({
      mealType: text(row.meal_type) as MealType,
      items: (await dishItemsFor(text(row.id))).map((item) => item.name),
    })),
  );
}

export type MessStats = {
  averageStars: number | null;
  ratingCount: number;
  commentCount: number;
  mealCount: number;
};

export async function statsForMess(messId: string): Promise<MessStats> {
  const row = await get(
    `SELECT
       (SELECT AVG(r.stars) FROM ratings r
          JOIN menus m ON m.id = r.menu_id
         WHERE m.mess_id = ? AND m.deleted_at IS NULL) AS average,
       (SELECT COUNT(*) FROM ratings r
          JOIN menus m ON m.id = r.menu_id
         WHERE m.mess_id = ? AND m.deleted_at IS NULL) AS rating_count,
       (SELECT COUNT(*) FROM feedback f
          JOIN menus m ON m.id = f.menu_id
         WHERE m.mess_id = ? AND m.deleted_at IS NULL) AS comment_count,
       (SELECT COUNT(*) FROM menus m
         WHERE m.mess_id = ? AND m.deleted_at IS NULL) AS meal_count`,
    messId,
    messId,
    messId,
    messId,
  );

  return {
    averageStars: nullableNumber(row?.average),
    ratingCount: num(row?.rating_count),
    commentCount: num(row?.comment_count),
    mealCount: num(row?.meal_count),
  };
}

export type MessSummary = {
  mess: Mess;
  stats: MessStats;
  today: { mealType: MealType; items: string[] }[];
};

export type DirectorySort = "rating" | "price" | "name";

export async function messDirectory(options?: {
  search?: string;
  sort?: DirectorySort;
}): Promise<MessSummary[]> {
  const search = options?.search?.trim().toLowerCase() ?? "";
  const sort = options?.sort ?? "rating";

  const messes = (await all("SELECT * FROM messes"))
    .map(toMess)
    .filter((mess) => {
      if (!search) return true;
      return `${mess.name} ${mess.location} ${mess.tagline}`
        .toLowerCase()
        .includes(search);
    });

  const rows: MessSummary[] = [];

  for (const mess of messes) {
    rows.push({
      mess,
      stats: await statsForMess(mess.id),
      today: await todayMeals(mess.id),
    });
  }

  if (sort === "price") {
    return rows.sort((a, b) => a.mess.price_per_meal - b.mess.price_per_meal);
  }

  if (sort === "name") {
    return rows.sort((a, b) => a.mess.name.localeCompare(b.mess.name));
  }

  return rows.sort((a, b) => {
    const left = a.stats.averageStars ?? -1;
    const right = b.stats.averageStars ?? -1;
    if (right !== left) return right - left;
    return a.mess.name.localeCompare(b.mess.name);
  });
}

export type RatingBucket = {
  mealType: MealType;
  averageStars: number | null;
  ratingCount: number;
  distribution: { stars: 1 | 2 | 3 | 4 | 5; count: number }[];
};

export type PublicReview = {
  id: string;
  createdAt: string;
  stars: number | null;
  comment: string;
  mealType: MealType;
  menuDate: string;
  authorLabel: string;
};

export type MessDetail = {
  mess: Mess;
  stats: MessStats;
  today: { mealType: MealType; items: string[] }[];
  upcoming: { date: string; items: MealType[] }[];
  breakdown: RatingBucket[];
  reviews: PublicReview[];
};

export async function messDetail(messId: string): Promise<MessDetail | null> {
  const mess = await messById(messId);
  if (!mess) return null;

  const today = todayISO();
  const windowStart = addDays(today, -29);

  const distributionRows = await all(
    `SELECT m.meal_type AS meal_type, r.stars AS stars, COUNT(*) AS total
     FROM ratings r
     JOIN menus m ON m.id = r.menu_id
     WHERE m.mess_id = ? AND m.deleted_at IS NULL AND m.date BETWEEN ? AND ?
     GROUP BY m.meal_type, r.stars`,
    messId,
    windowStart,
    today,
  );

  const buckets = new Map<
    MealType,
    { sum: number; count: number; distribution: number[] }
  >();

  for (const row of distributionRows) {
    const mealType = text(row.meal_type) as MealType;
    const stars = num(row.stars);
    const total = num(row.total);
    const bucket = buckets.get(mealType) ?? {
      sum: 0,
      count: 0,
      distribution: [0, 0, 0, 0, 0],
    };
    bucket.sum += stars * total;
    bucket.count += total;
    if (stars >= 1 && stars <= 5) bucket.distribution[stars - 1] += total;
    buckets.set(mealType, bucket);
  }

  const breakdown: RatingBucket[] = MEAL_ORDER.map((mealType) => {
    const bucket = buckets.get(mealType);
    return {
      mealType,
      averageStars:
        bucket && bucket.count > 0 ? bucket.sum / bucket.count : null,
      ratingCount: bucket?.count ?? 0,
      distribution: ([1, 2, 3, 4, 5] as const).map((stars) => ({
        stars,
        count: bucket?.distribution[stars - 1] ?? 0,
      })),
    };
  });

  const reviewRows = await all(
    `SELECT f.id AS id, f.comment AS comment, f.created_at AS created_at,
            m.meal_type AS meal_type, m.date AS menu_date, u.name AS author,
            (SELECT r.stars FROM ratings r
              WHERE r.user_id = f.user_id AND r.menu_id = f.menu_id) AS stars
     FROM feedback f
     JOIN menus m ON m.id = f.menu_id
     JOIN users u ON u.id = f.user_id
     WHERE m.mess_id = ? AND m.deleted_at IS NULL AND f.hidden = 0
       AND length(f.comment) > 0
     ORDER BY f.created_at DESC
     LIMIT 6`,
    messId,
  );

  const reviews: PublicReview[] = reviewRows.map((row) => ({
    id: text(row.id),
    createdAt: text(row.created_at),
    stars: nullableNumber(row.stars),
    comment: text(row.comment),
    mealType: text(row.meal_type) as MealType,
    menuDate: text(row.menu_date),
    authorLabel: maskName(text(row.author)),
  }));

  const upcomingDates = [1, 2, 3].map((offset) => addDays(today, offset));
  const upcomingRows = await all(
    `SELECT date, meal_type FROM menus
     WHERE mess_id = ? AND deleted_at IS NULL AND date IN (?, ?, ?)`,
    messId,
    upcomingDates[0],
    upcomingDates[1],
    upcomingDates[2],
  );

  return {
    mess,
    stats: await statsForMess(messId),
    today: await todayMeals(messId),
    upcoming: upcomingDates.map((date) => ({
      date,
      items: upcomingRows
        .filter((row) => text(row.date) === date)
        .map((row) => text(row.meal_type) as MealType)
        .sort((a, b) => MEAL_ORDER.indexOf(a) - MEAL_ORDER.indexOf(b)),
    })),
    breakdown,
    reviews,
  };
}

export type FeedbackRow = {
  id: string;
  comment: string;
  studentName: string;
  mealType: MealType | null;
  menuDate: string | null;
  stars: number | null;
  createdAt: string;
  hidden: boolean;
};

export async function feedbackRows(messId: string): Promise<FeedbackRow[]> {
  return (
    await all(
      `SELECT f.id AS id, f.comment AS comment, f.hidden AS hidden,
              f.created_at AS created_at, u.name AS student,
              m.meal_type AS meal_type, m.date AS menu_date,
              (SELECT r.stars FROM ratings r
                WHERE r.user_id = f.user_id AND r.menu_id = f.menu_id) AS stars
       FROM feedback f
       JOIN menus m ON m.id = f.menu_id
       JOIN users u ON u.id = f.user_id
       WHERE m.mess_id = ? AND m.deleted_at IS NULL
       ORDER BY f.created_at DESC`,
      messId,
    )
  ).map((row) => ({
    id: text(row.id),
    comment: text(row.comment),
    studentName: text(row.student),
    mealType: row.meal_type === null ? null : (text(row.meal_type) as MealType),
    menuDate: row.menu_date === null ? null : text(row.menu_date),
    stars: nullableNumber(row.stars),
    createdAt: text(row.created_at),
    hidden: num(row.hidden) === 1,
  }));
}

export type FeedbackSort = "created" | "stars" | "student" | "date" | "meal";

export function filterAndSortFeedback(
  rows: FeedbackRow[],
  options: {
    from?: string;
    to?: string;
    mealType?: MealType | "all";
    sort?: FeedbackSort;
    direction?: "asc" | "desc";
    includeHidden?: boolean;
  },
): FeedbackRow[] {
  const {
    from,
    to,
    mealType = "all",
    sort = "created",
    direction = "desc",
    includeHidden = true,
  } = options;

  const filtered = rows.filter((row) => {
    if (!includeHidden && row.hidden) return false;
    if (from && (!row.menuDate || row.menuDate < from)) return false;
    if (to && (!row.menuDate || row.menuDate > to)) return false;
    if (mealType !== "all" && row.mealType !== mealType) return false;
    return true;
  });

  const factor = direction === "asc" ? 1 : -1;
  const value = (row: FeedbackRow) => {
    switch (sort) {
      case "stars":
        return row.stars;
      case "student":
        return row.studentName;
      case "date":
        return row.menuDate;
      case "meal":
        return row.mealType;
      default:
        return row.createdAt;
    }
  };

  return [...filtered].sort((a, b) => {
    const left = value(a);
    const right = value(b);
    if (left === null || left === undefined) return 1;
    if (right === null || right === undefined) return -1;
    if (left === right) return a.id.localeCompare(b.id);
    return (left < right ? -1 : 1) * factor;
  });
}

export type ReportRow = Report & { studentName: string };

export async function reportsFor(
  messId: string,
  filter?: { status?: ReportStatus | "all"; category?: ReportCategory | "all" },
): Promise<ReportRow[]> {
  const status = filter?.status ?? "all";
  const category = filter?.category ?? "all";

  return (
    await all(
      `SELECT r.*, u.name AS student
       FROM reports r JOIN users u ON u.id = r.user_id
       WHERE r.mess_id = ?
       ORDER BY r.created_at DESC`,
      messId,
    )
  )
    .map((row) => ({
      id: text(row.id),
      user_id: text(row.user_id),
      mess_id: text(row.mess_id),
      category: text(row.category) as ReportCategory,
      description: text(row.description),
      status: text(row.status) as ReportStatus,
      created_at: text(row.created_at),
      updated_at: text(row.updated_at),
      studentName: text(row.student),
    }))
    .filter((report) => status === "all" || report.status === status)
    .filter((report) => category === "all" || report.category === category);
}

export async function openReportCount(messId: string): Promise<number> {
  const row = await get(
    "SELECT COUNT(*) AS total FROM reports WHERE mess_id = ? AND status = 'open'",
    messId,
  );
  return num(row?.total);
}

/**
 * Reports about the same thing, filed close together. Grouped by category and
 * day, which is the signal available without reading the text: six hygiene
 * reports on one day is one problem, not six.
 */
export type ReportGroup = { category: ReportCategory; day: string; total: number };

export async function reportGroups(
  messId: string,
  days = 7,
): Promise<ReportGroup[]> {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

  return (
    await all(
      `SELECT category, substr(created_at, 1, 10) AS day, COUNT(*) AS total
       FROM reports
       WHERE mess_id = ? AND created_at >= ? AND status != 'resolved'
       GROUP BY category, day
       HAVING COUNT(*) > 1
       ORDER BY day DESC, total DESC
       LIMIT 6`,
      messId,
      since,
    )
  ).map((row) => ({
    category: text(row.category) as ReportCategory,
    day: text(row.day),
    total: num(row.total),
  }));
}

export type AdminOverview = {
  today: { average: number | null; ratings: number };
  week: { average: number | null; ratings: number };
  month: { average: number | null; ratings: number };
  feedbackTotal: number;
  openReports: number;
  trend: TrendPoint[];
  comparison: MealComparison[];
  attention: RatedMeal[];
  recent: FeedbackRow[];
};

export async function adminOverview(messId: string): Promise<AdminOverview> {
  const today = todayISO();

  const ratedMeals: RatedMeal[] = (
    await all(
      `SELECT m.id AS menu_id, m.date AS date, m.meal_type AS meal_type,
              AVG(r.stars) AS average, COUNT(r.id) AS total
       FROM menus m JOIN ratings r ON r.menu_id = m.id
       WHERE m.mess_id = ? AND m.deleted_at IS NULL
       GROUP BY m.id`,
      messId,
    )
  ).map((row) => ({
    menuId: text(row.menu_id),
    date: text(row.date),
    mealType: text(row.meal_type) as MealType,
    averageStars: nullableNumber(row.average) ?? 0,
    ratingCount: num(row.total),
  }));

  const dates = recentDates(today, 30);
  const windowStart = dates[0];
  const lastThirty = ratedMeals.filter(
    (meal) => meal.date >= windowStart && meal.date <= today,
  );

  const summarize = (from: string, to: string) => {
    const inWindow = lastThirty.filter(
      (meal) => meal.date >= from && meal.date <= to,
    );
    return {
      average: weightedAverage(inWindow),
      ratings: inWindow.reduce((sum, meal) => sum + meal.ratingCount, 0),
    };
  };

  const [weekFrom, weekTo] = weekWindow(today);
  const [monthFrom, monthTo] = monthWindow(today);

  const attention = lastThirty
    .filter(
      (meal) => meal.ratingCount > 0 && meal.averageStars < ATTENTION_THRESHOLD,
    )
    .sort((a, b) => a.averageStars - b.averageStars)
    .slice(0, 6);

  const feedbackTotal = num(
    (
      await get(
        `SELECT COUNT(*) AS total FROM feedback f
         JOIN menus m ON m.id = f.menu_id
         WHERE m.mess_id = ? AND m.deleted_at IS NULL`,
        messId,
      )
    )?.total,
  );

  return {
    today: summarize(today, today),
    week: summarize(weekFrom, weekTo),
    month: summarize(monthFrom, monthTo),
    feedbackTotal,
    openReports: await openReportCount(messId),
    trend: buildTrendSeries(ratedMeals, dates),
    comparison: buildMealComparison(ratedMeals, MEAL_LABEL),
    attention,
    recent: (await feedbackRows(messId)).slice(0, 6),
  };
}

export type DishFlagSummary = { name: string; flags: number };

/** Which dishes keep getting flagged, so the admin knows what to change. */
export async function topFlaggedDishes(
  messId: string,
  days = 30,
): Promise<DishFlagSummary[]> {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

  return (
    await all(
      `SELECT MIN(mi.name) AS name, COUNT(*) AS flags
       FROM dish_flags df
       JOIN menu_items mi ON mi.id = df.item_id
       JOIN menus m ON m.id = mi.menu_id
       WHERE m.mess_id = ? AND m.deleted_at IS NULL AND df.created_at >= ?
       GROUP BY lower(trim(mi.name))
       HAVING COUNT(*) > 1
       ORDER BY flags DESC, name ASC
       LIMIT 5`,
      messId,
      since,
    )
  ).map((row) => ({ name: text(row.name), flags: num(row.flags) }));
}

export type AuditEntry = {
  id: string;
  actorName: string;
  action: string;
  summary: string;
  createdAt: string;
};

export async function auditEntries(limit = 6): Promise<AuditEntry[]> {
  return (
    await all("SELECT * FROM audit_log ORDER BY created_at DESC LIMIT ?", limit)
  ).map((row) => ({
    id: text(row.id),
    actorName: text(row.actor_name),
    action: text(row.action),
    summary: text(row.summary),
    createdAt: text(row.created_at),
  }));
}

export type Notification = {
  id: string;
  title: string;
  body: string;
  href: string;
  readAt: string | null;
  createdAt: string;
};

export async function notificationsFor(userId: string): Promise<Notification[]> {
  return (
    await all(
      `SELECT * FROM notifications WHERE user_id = ?
       ORDER BY created_at DESC LIMIT 30`,
      userId,
    )
  ).map((row) => ({
    id: text(row.id),
    title: text(row.title),
    body: text(row.body),
    href: text(row.href),
    readAt: row.read_at === null ? null : text(row.read_at),
    createdAt: text(row.created_at),
  }));
}

export async function unreadNotificationCount(
  userId: string,
): Promise<number> {
  const row = await get(
    "SELECT COUNT(*) AS total FROM notifications WHERE user_id = ? AND read_at IS NULL",
    userId,
  );
  return num(row?.total);
}

export type MyFeedbackRow = FeedbackRow & { messName: string };

export async function myFeedback(userId: string): Promise<MyFeedbackRow[]> {
  return (
    await all(
      `SELECT f.id AS id, f.comment AS comment, f.hidden AS hidden,
              f.created_at AS created_at, m.meal_type AS meal_type,
              m.date AS menu_date, me.name AS mess_name,
              (SELECT r.stars FROM ratings r
                WHERE r.user_id = f.user_id AND r.menu_id = f.menu_id) AS stars
       FROM feedback f
       JOIN menus m ON m.id = f.menu_id
       JOIN messes me ON me.id = m.mess_id
       WHERE f.user_id = ? AND m.deleted_at IS NULL
       ORDER BY f.created_at DESC`,
      userId,
    )
  ).map((row) => ({
    id: text(row.id),
    comment: text(row.comment),
    studentName: "You",
    mealType: text(row.meal_type) as MealType,
    menuDate: text(row.menu_date),
    stars: nullableNumber(row.stars),
    createdAt: text(row.created_at),
    hidden: num(row.hidden) === 1,
    messName: text(row.mess_name),
  }));
}

export async function myReports(userId: string): Promise<Report[]> {
  return (
    await all(
      "SELECT * FROM reports WHERE user_id = ? ORDER BY created_at DESC",
      userId,
    )
  ).map((row) => ({
    id: text(row.id),
    user_id: text(row.user_id),
    mess_id: text(row.mess_id),
    category: text(row.category) as ReportCategory,
    description: text(row.description),
    status: text(row.status) as ReportStatus,
    created_at: text(row.created_at),
    updated_at: text(row.updated_at),
  }));
}

export async function menuFor(
  messId: string,
  date: string,
  mealType: MealType,
): Promise<Menu | null> {
  const row = await get(
    `SELECT * FROM menus
     WHERE mess_id = ? AND date = ? AND meal_type = ? AND deleted_at IS NULL`,
    messId,
    date,
    mealType,
  );
  if (!row) return null;

  return {
    id: text(row.id),
    mess_id: text(row.mess_id),
    date: text(row.date),
    meal_type: text(row.meal_type) as MealType,
    items: (await dishItemsFor(text(row.id))).map((item) => item.name),
  };
}

export type DeletedMenu = {
  id: string;
  date: string;
  mealType: MealType;
  deletedAt: string;
  dishCount: number;
};

/** Hidden meals the admin can bring back, newest first. */
export async function deletedMenus(
  messId: string,
  limit = 5,
): Promise<DeletedMenu[]> {
  return (
    await all(
      `SELECT m.id AS id, m.date AS date, m.meal_type AS meal_type,
              m.deleted_at AS deleted_at,
              (SELECT COUNT(*) FROM menu_items mi WHERE mi.menu_id = m.id) AS dishes
       FROM menus m
       WHERE m.mess_id = ? AND m.deleted_at IS NOT NULL
       ORDER BY m.deleted_at DESC
       LIMIT ?`,
      messId,
      limit,
    )
  ).map((row) => ({
    id: text(row.id),
    date: text(row.date),
    mealType: text(row.meal_type) as MealType,
    deletedAt: text(row.deleted_at),
    dishCount: num(row.dishes),
  }));
}

/** The student's own comment on a meal, shown back in its comment box. */
export async function myCommentFor(
  menuId: string,
  userId: string,
): Promise<string | null> {
  const row = await get(
    "SELECT comment FROM feedback WHERE menu_id = ? AND user_id = ?",
    menuId,
    userId,
  );
  return row ? text(row.comment) : null;
}
