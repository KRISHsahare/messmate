import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { RatingCharts } from "@/components/admin/rating-charts";
import { Stars } from "@/components/ui/stars";
import { requireAdmin } from "@/lib/auth";
import {
  MEAL_LABEL,
  formatDate,
  formatDateTime,
  relativeDateLabel,
  todayISO,
} from "@/lib/meals";
import { ATTENTION_THRESHOLD } from "@/lib/metrics";
import { adminOverview, auditEntries, topFlaggedDishes } from "@/lib/queries";

export const metadata: Metadata = { title: "Admin console" };

function ScoreCard({
  label,
  hint,
  average,
  ratings,
}: {
  label: string;
  hint: string;
  average: number | null;
  ratings: number;
}) {
  return (
    <div className="card p-4">
      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-cocoa-400">
        {label}
      </p>
      <p className="mt-1 flex items-baseline gap-2">
        <span className="font-display text-3xl font-extrabold">
          {average === null ? "—" : average.toFixed(2)}
        </span>
        <span className="text-sm font-bold text-cocoa-400">/ 5</span>
      </p>
      <div className="mt-1.5 flex items-center justify-between">
        <Stars value={average} size={13} />
        <span className="text-xs text-cocoa-400">{ratings} ratings</span>
      </div>
      <p className="mt-2 text-xs text-cocoa-400">{hint}</p>
    </div>
  );
}

export default async function AdminDashboardPage() {
  const user = await requireAdmin();
  const overview = await adminOverview(user.mess_id);
  const flagged = await topFlaggedDishes(user.mess_id);
  const activity = await auditEntries(6);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-600">
            Overview
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-extrabold">
            How the kitchen is doing
          </h1>
          <p className="mt-1.5 text-sm text-cocoa-500">
            Weighted student ratings, 30-day trend and every comment in one
            place.
          </p>
        </div>
        <Link href="/admin/menu" className="btn btn-primary h-11 px-5 text-sm">
          <Icon name="plus" size={16} />
          Publish a meal
        </Link>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <ScoreCard
          label="Today"
          hint={formatDate(todayISO())}
          average={overview.today.average}
          ratings={overview.today.ratings}
        />
        <ScoreCard
          label="This week"
          hint="Monday to Sunday"
          average={overview.week.average}
          ratings={overview.week.ratings}
        />
        <ScoreCard
          label="This month"
          hint="Calendar month to date"
          average={overview.month.average}
          ratings={overview.month.ratings}
        />
        <div className="card p-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-cocoa-400">
            Feedback total
          </p>
          <p className="mt-1 font-display text-3xl font-extrabold">
            {overview.feedbackTotal}
          </p>
          <p className="mt-2 text-xs text-cocoa-400">
            Written comments from students
          </p>
          <Link
            href="/admin/feedback"
            className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-brand-700"
          >
            Open table
            <Icon name="arrowRight" size={13} />
          </Link>
        </div>
        <div
          className={`card p-4 ${
            overview.openReports > 0 ? "border-danger/30 bg-danger-soft/40" : ""
          }`}
        >
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-cocoa-400">
            Open reports
          </p>
          <p
            className={`mt-1 font-display text-3xl font-extrabold ${
              overview.openReports > 0 ? "text-danger" : ""
            }`}
          >
            {overview.openReports}
          </p>
          <p className="mt-2 text-xs text-cocoa-400">
            Waiting for your first response
          </p>
          <Link
            href="/admin/reports"
            className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-brand-700"
          >
            Triage inbox
            <Icon name="arrowRight" size={13} />
          </Link>
        </div>
      </div>

      {overview.attention.length > 0 && (
        <section className="mt-5 rounded-3xl border border-danger/25 bg-danger-soft/50 p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-danger text-white">
              <Icon name="alert" size={18} />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-lg font-extrabold text-danger">
                {overview.attention.length} meal
                {overview.attention.length === 1 ? "" : "s"}{" "}
                {overview.attention.length === 1 ? "needs" : "need"} attention
              </h2>
              <p className="text-sm text-cocoa-600">
                Average below {ATTENTION_THRESHOLD} stars in the last 30 days.
              </p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {overview.attention.map((meal) => (
                  <li
                    key={meal.menuId}
                    className="chip bg-cream-50 text-cocoa-700 shadow-card"
                  >
                    {relativeDateLabel(meal.date)} · {MEAL_LABEL[meal.mealType]}
                    <span className="font-extrabold text-danger">
                      {meal.averageStars.toFixed(1)}★
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      <div className="mt-5">
        <RatingCharts trend={overview.trend} comparison={overview.comparison} />
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        {overview.comparison.map((meal) => (
          <div key={meal.mealType} className="card flex items-center gap-3 p-4">
            <span className="grid size-10 place-items-center rounded-xl bg-cream-200 text-cocoa-700">
              <Icon name="menu" size={18} />
            </span>
            <div>
              <p className="text-sm font-extrabold">{meal.label}</p>
              <p className="text-xs text-cocoa-400">
                30-day average {meal.averageStars?.toFixed(2) ?? "—"} ·{" "}
                {meal.ratingCount} ratings
              </p>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-5 grid gap-3 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="font-display text-xl font-extrabold">
            Dishes students flagged
          </h2>
          <p className="mt-1 text-sm text-cocoa-500">
            Per-dish taps from the menu page, last 30 days. A dish here is worth
            changing, not just re-seasoning.
          </p>
          {flagged.length === 0 ? (
            <p className="mt-3 text-sm text-cocoa-400">
              Nothing flagged recently — no repeated dish complaints.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {flagged.map((dish) => (
                <li
                  key={dish.name}
                  className="flex items-center justify-between gap-2 rounded-xl bg-cream-100 px-3 py-2"
                >
                  <span className="text-sm font-semibold text-cocoa-800">
                    {dish.name}
                  </span>
                  <span className="chip bg-danger-soft text-danger">
                    <Icon name="flag" size={12} />
                    {dish.flags}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card p-5">
          <h2 className="font-display text-xl font-extrabold">
            Recent admin activity
          </h2>
          <p className="mt-1 text-sm text-cocoa-500">
            Every change to menus, prices, comments and reports, in order.
          </p>
          {activity.length === 0 ? (
            <p className="mt-3 text-sm text-cocoa-400">
              No admin changes recorded yet.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {activity.map((entry) => (
                <li key={entry.id} className="text-sm">
                  <p className="text-cocoa-800">{entry.summary}</p>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-cocoa-400">
                    {entry.actorName} · {formatDateTime(entry.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="mt-6">
        <div className="flex items-end justify-between gap-3">
          <h2 className="font-display text-2xl font-extrabold">
            Latest comments
          </h2>
          <Link
            href="/admin/feedback"
            className="inline-flex items-center gap-1 text-sm font-bold text-brand-700"
          >
            All feedback
            <Icon name="arrowRight" size={15} />
          </Link>
        </div>

        <div className="mt-3 space-y-3">
          {overview.recent.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-cream-300 bg-cream-50/70 px-4 py-6 text-center text-sm text-cocoa-400">
              No comments yet. Students can add one when they rate a meal.
            </p>
          ) : (
            overview.recent.map((row) => (
              <article
                key={row.id}
                className="card flex flex-wrap items-start justify-between gap-3 p-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-extrabold">
                      {row.studentName}
                    </span>
                    <span className="chip bg-cream-200 text-cocoa-700">
                      {row.mealType ? MEAL_LABEL[row.mealType] : "Meal"}
                    </span>
                    <span className="text-xs text-cocoa-400">
                      {row.menuDate ? formatDate(row.menuDate) : "—"}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm text-cocoa-700">“{row.comment}”</p>
                </div>
                <div className="text-right">
                  <Stars value={row.stars} size={13} />
                  <p className="mt-1 text-[11px] text-cocoa-400">
                    {formatDateTime(row.createdAt)}
                  </p>
                </div>
              </article>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
