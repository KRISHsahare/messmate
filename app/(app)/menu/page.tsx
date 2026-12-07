import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { MealCard } from "@/components/menu/meal-card";
import { EmptyState } from "@/components/ui/empty-state";
import { Stars } from "@/components/ui/stars";
import { requireStudent } from "@/lib/auth";
import {
  addDays,
  formatDate,
  isValidISODate,
  relativeDateLabel,
  todayISO,
} from "@/lib/meals";
import { mealViews, messById, myCommentFor, statsForMess } from "@/lib/queries";

export const metadata: Metadata = { title: "Today's menu" };

export default async function MenuPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const user = await requireStudent();
  const params = await searchParams;
  const today = todayISO();
  const date =
    typeof params.date === "string" && isValidISODate(params.date)
      ? params.date
      : today;

  const mess = await messById(user.mess_id);
  const meals = await mealViews(user.mess_id, date, user.id);
  const stats = await statsForMess(user.mess_id);

  // Each card shows the student's own comment for that meal.
  const comments = new Map<string, string | null>();
  for (const meal of meals) {
    comments.set(meal.menuId, await myCommentFor(meal.menuId, user.id));
  }

  const days = [-1, 0, 1].map((offset) => {
    const value = addDays(today, offset);
    return {
      value,
      label: relativeDateLabel(value, today),
      short: formatDate(value),
      active: value === date,
    };
  });

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-600">
            {mess?.location ?? "Your campus"}
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-extrabold sm:text-4xl">
            {mess?.name ?? "Your mess"}
          </h1>
          <p className="mt-1.5 max-w-xl text-sm text-cocoa-500">
            {relativeDateLabel(date, today)} · {formatDate(date)}. Rate the meal
            you just ate and tell the kitchen what to fix.
          </p>
        </div>

        <div className="flex items-center gap-3 rounded-2xl bg-cream-50 px-4 py-3 shadow-card">
          <span className="grid size-10 place-items-center rounded-xl bg-brand-100 text-brand-700">
            <Icon name="chart" size={19} />
          </span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-cocoa-400">
              Mess average
            </p>
            <p className="flex items-center gap-2 text-sm font-extrabold">
              <Stars value={stats.averageStars} size={14} />
              {stats.averageStars === null
                ? "No ratings"
                : stats.averageStars.toFixed(1)}
              <span className="font-normal text-cocoa-400">
                ({stats.ratingCount})
              </span>
            </p>
          </div>
        </div>
      </div>

      <nav
        className="mt-6 inline-flex rounded-full bg-cream-200/70 p-1"
        aria-label="Choose a date"
      >
        {days.map((day) => (
          <Link
            key={day.value}
            href={`/menu?date=${day.value}`}
            aria-current={day.active ? "page" : undefined}
            className={`flex h-11 items-center gap-2 rounded-full px-4 text-sm font-bold transition ${
              day.active
                ? "bg-cream-50 text-cocoa-900 shadow-card"
                : "text-cocoa-500 hover:text-cocoa-900"
            }`}
          >
            {day.label}
            <span className="hidden text-xs font-semibold text-cocoa-400 sm:inline">
              {day.short}
            </span>
          </Link>
        ))}
      </nav>

      {meals.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            icon="menu"
            title="Nothing on the board for this date"
            description="The mess secretary has not published a menu for this day. Try another date or check back later."
            action={
              <Link href={`/menu?date=${today}`} className="btn btn-secondary">
                Back to today
              </Link>
            }
          />
        </div>
      ) : (
        <div className="mt-5 grid gap-4 lg:grid-cols-3">
          {meals.map((meal) => (
            <MealCard
              key={meal.menuId}
              meal={meal}
              myComment={comments.get(meal.menuId) ?? null}
              canRate={date <= today}
            />
          ))}
        </div>
      )}

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-cream-300 bg-cream-50 p-5">
        <div>
          <h2 className="font-display text-lg font-extrabold">
            Something wrong with the service?
          </h2>
          <p className="mt-1 text-sm text-cocoa-500">
            Hygiene, timing, staff behaviour — file a report and track its
            status.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/report" className="btn btn-primary h-11 px-5 text-sm">
            <Icon name="flag" size={16} />
            Report a problem
          </Link>
          <Link href="/messes" className="btn btn-secondary h-11 px-5 text-sm">
            Compare messes
          </Link>
        </div>
      </div>
    </div>
  );
}
