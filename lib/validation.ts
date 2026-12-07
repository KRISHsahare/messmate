import type { MealType, ReportCategory } from "./types";

export const LIMITS = {
  feedback: 500,
  report: 600,
  password: 8,
} as const;

export const REPORT_CATEGORY_LABEL: Record<ReportCategory, string> = {
  food_quality: "Food quality",
  hygiene: "Hygiene",
  staff: "Staff behaviour",
  timing: "Timing",
  other: "Something else",
};

export const REPORT_CATEGORIES: ReportCategory[] = [
  "food_quality",
  "hygiene",
  "staff",
  "timing",
  "other",
];

export const REPORT_STATUS_LABEL = {
  open: "Open",
  in_progress: "In progress",
  resolved: "Resolved",
} as const;

export const MEAL_TYPES: MealType[] = ["breakfast", "lunch", "dinner"];

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

export function isMealType(value: string): value is MealType {
  return MEAL_TYPES.includes(value as MealType);
}

export function isReportCategory(value: string): value is ReportCategory {
  return REPORT_CATEGORIES.includes(value as ReportCategory);
}

export function parseStars(raw: string | number): number | null {
  const value = Number(raw);
  return Number.isInteger(value) && value >= 1 && value <= 5 ? value : null;
}

/** Items typed as a comma separated list, cleaned and de-duplicated. */
export function parseMenuItems(raw: string): string[] {
  const items = raw
    .split(/[,\n]/)
    .map((item) => item.trim().replace(/\s+/g, " "))
    .filter((item) => item.length > 0);

  return [...new Set(items)].slice(0, 14);
}
