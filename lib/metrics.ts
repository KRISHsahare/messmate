import { addDays } from "./meals";
import type { MealType } from "./types";

/**
 * Pure maths behind the dashboard, free of any data access so the numbers
 * are predictable and easy to reason about.
 */

/** A meal below this average is surfaced to the admin as a problem. */
export const ATTENTION_THRESHOLD = 2.5;

export type RatedMeal = {
  menuId: string;
  date: string;
  mealType: MealType;
  averageStars: number;
  ratingCount: number;
};

/** Weighted average — a 50-rater day counts more than a 1-rater day. */
export function weightedAverage(
  meals: { averageStars: number; ratingCount: number }[],
): number | null {
  const totalRatings = meals.reduce((sum, meal) => sum + meal.ratingCount, 0);
  if (totalRatings === 0) return null;

  const weightedSum = meals.reduce(
    (sum, meal) => sum + meal.averageStars * meal.ratingCount,
    0,
  );

  return weightedSum / totalRatings;
}

export function mealsOnDate(meals: RatedMeal[], date: string): RatedMeal[] {
  return meals.filter((meal) => meal.date === date);
}

/** Current week, Monday → Sunday, as date strings. */
export function weekWindow(today: string): [string, string] {
  const [year, month, day] = today.split("-").map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const sinceMonday = weekday === 0 ? 6 : weekday - 1;

  return [addDays(today, -sinceMonday), addDays(today, 6 - sinceMonday)];
}

/** First and last day of the month containing `today`. */
export function monthWindow(today: string): [string, string] {
  const [year, month] = today.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const pad = (value: number) => String(value).padStart(2, "0");

  return [`${year}-${pad(month)}-01`, `${year}-${pad(month)}-${pad(lastDay)}`];
}

/** The last `days` dates, oldest first, ending today. */
export function recentDates(today: string, days = 30): string[] {
  return Array.from({ length: days }, (_, index) =>
    addDays(today, index - (days - 1)),
  );
}

export type TrendPoint = {
  date: string;
  label: string;
  breakfast: number | null;
  lunch: number | null;
  dinner: number | null;
};

/** One point per day, with a value per meal type for the multi-line chart. */
export function buildTrendSeries(
  meals: RatedMeal[],
  dates: string[],
): TrendPoint[] {
  return dates.map((date) => {
    const onThisDay = mealsOnDate(meals, date);
    const byType = (mealType: MealType) =>
      weightedAverage(onThisDay.filter((meal) => meal.mealType === mealType));

    return {
      date,
      label: date.slice(5),
      breakfast: byType("breakfast"),
      lunch: byType("lunch"),
      dinner: byType("dinner"),
    };
  });
}

export type MealComparison = {
  mealType: MealType;
  label: string;
  averageStars: number | null;
  ratingCount: number;
};

export function buildMealComparison(
  meals: RatedMeal[],
  labels: Record<MealType, string>,
): MealComparison[] {
  const order: MealType[] = ["breakfast", "lunch", "dinner"];

  return order.map((mealType) => {
    const ofMeal = meals.filter((meal) => meal.mealType === mealType);

    return {
      mealType,
      label: labels[mealType],
      averageStars: weightedAverage(ofMeal),
      ratingCount: ofMeal.reduce((sum, meal) => sum + meal.ratingCount, 0),
    };
  });
}

export function needsAttention(
  averageStars: number | null,
  threshold = ATTENTION_THRESHOLD,
): boolean {
  return averageStars !== null && averageStars < threshold;
}
