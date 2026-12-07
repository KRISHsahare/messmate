import type { MealType } from "./types";

export const MEAL_ORDER: MealType[] = ["breakfast", "lunch", "dinner"];

export const MEAL_LABEL: Record<MealType, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
};

const MEAL_HOUR: Record<MealType, number> = {
  breakfast: 8,
  lunch: 13,
  dinner: 20,
};

export const MEAL_SERVE_TIME: Record<MealType, string> = {
  breakfast: "8:00 am",
  lunch: "1:00 pm",
  dinner: "8:00 pm",
};

/** Today in India as YYYY-MM-DD, regardless of the server's timezone. */
export function todayISO(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function addDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days))
    .toISOString()
    .slice(0, 10);
}

export function isoDate(offset = 0): string {
  return addDays(todayISO(), offset);
}

/** A back-dated timestamp for a meal, never in the future. */
export function mealTimestamp(
  menuDate: string,
  mealType: MealType,
  minutesAgo = 0,
): string {
  const [year, month, day] = menuDate.split("-").map(Number);
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const servedAt =
    Date.UTC(year, month - 1, day, MEAL_HOUR[mealType], 0, 0) - istOffsetMs;
  const latestSafe = Date.now() - (5 + minutesAgo) * 60 * 1000;

  return new Date(Math.min(servedAt, latestSafe)).toISOString();
}

const DAY_FORMAT: Intl.DateTimeFormatOptions = {
  weekday: "short",
  day: "numeric",
  month: "short",
};

export function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Intl.DateTimeFormat("en-IN", {
    ...DAY_FORMAT,
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

export function formatDateTime(isoTimestamp: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  }).format(new Date(isoTimestamp));
}

/** "Today", "Tomorrow", "Yesterday" or the formatted date. */
export function relativeDateLabel(isoDate: string, today = todayISO()): string {
  if (isoDate === today) return "Today";
  if (isoDate === addDays(today, 1)) return "Tomorrow";
  if (isoDate === addDays(today, -1)) return "Yesterday";
  return formatDate(isoDate);
}

export function isValidISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

export function rupees(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return "Price not listed";
  }
  return `₹${new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount)}`;
}
