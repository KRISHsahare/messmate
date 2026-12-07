import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/icons";
import { AttentionBadge } from "@/components/ui/status-badge";
import { Stars } from "@/components/ui/stars";
import { EmptyState } from "@/components/ui/empty-state";
import {
  MEAL_LABEL,
  MEAL_SERVE_TIME,
  formatDate,
  formatDateTime,
  relativeDateLabel,
  rupees,
  todayISO,
} from "@/lib/meals";
import { messDetail } from "@/lib/queries";

type PageParams = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: PageParams): Promise<Metadata> {
  const { id } = await params;
  const detail = await messDetail(id);
  if (!detail) return { title: "Mess not found" };

  return {
    title: detail.mess.name,
    description: `${detail.mess.name}, ${detail.mess.location} — ${rupees(
      detail.mess.price_per_meal,
    )} per meal, rated ${detail.stats.averageStars?.toFixed(1) ?? "—"} by ${
      detail.stats.ratingCount
    } students.`,
  };
}

export default async function MessDetailPage({ params }: PageParams) {
  const { id } = await params;
  const detail = await messDetail(id);
  if (!detail) notFound();

  const { mess, stats, today, upcoming, breakdown, reviews } = detail;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-20 pt-6 sm:px-6">
      <Link
        href="/messes"
        className="inline-flex items-center gap-1.5 text-sm font-bold text-cocoa-500 hover:text-cocoa-900"
      >
        <Icon name="arrowLeft" size={16} />
        Back to the directory
      </Link>

      <header className="card mt-4 overflow-hidden">
        <div className="relative bg-gradient-to-br from-brand-400 via-brand-500 to-brand-700 px-6 py-8 text-cream-50 sm:px-9 sm:py-10">
          <span
            className="pointer-events-none absolute inset-0 opacity-30"
            aria-hidden="true"
            style={{
              backgroundImage:
                "radial-gradient(circle at 85% 0%, rgba(255,255,255,.65), transparent 45%), radial-gradient(circle at 5% 120%, rgba(255,255,255,.35), transparent 40%)",
            }}
          />
          <div className="relative flex flex-wrap items-start justify-between gap-6">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.18em] text-brand-50/80">
                <Icon name="pin" size={13} />
                {mess.location}
              </p>
              <h1 className="mt-2 font-display text-3xl font-extrabold sm:text-4xl">
                {mess.name}
              </h1>
              <p className="mt-2 max-w-xl text-sm text-cream-50/85">
                {mess.tagline}
              </p>
              <p className="mt-3 text-xs text-cream-50/70">{mess.address}</p>
            </div>

            <div className="rounded-3xl bg-cream-50/95 px-5 py-4 text-cocoa-900 shadow-warm">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-cocoa-400">
                Price per meal
              </p>
              <p className="font-display text-3xl font-extrabold text-brand-700">
                {rupees(mess.price_per_meal)}
              </p>
              <p className="mt-1 text-xs text-cocoa-500">Served 3 times a day</p>
            </div>
          </div>
        </div>

        <dl className="grid grid-cols-2 divide-cream-200 border-t border-cream-200 sm:grid-cols-4 sm:divide-x">
          {[
            {
              label: "Average rating",
              value: (
                <span className="flex items-center gap-2">
                  <Stars value={stats.averageStars} size={17} />
                  <span className="font-display text-xl font-extrabold">
                    {stats.averageStars === null
                      ? "—"
                      : stats.averageStars.toFixed(1)}
                  </span>
                </span>
              ),
            },
            {
              label: "Ratings",
              value: (
                <span className="font-display text-xl font-extrabold">
                  {stats.ratingCount}
                </span>
              ),
            },
            {
              label: "Comments",
              value: (
                <span className="font-display text-xl font-extrabold">
                  {stats.commentCount}
                </span>
              ),
            },
            {
              label: "Meals tracked",
              value: (
                <span className="font-display text-xl font-extrabold">
                  {stats.mealCount}
                </span>
              ),
            },
          ].map((item) => (
            <div key={item.label} className="px-5 py-4">
              <dt className="text-[11px] font-bold uppercase tracking-[0.14em] text-cocoa-400">
                {item.label}
              </dt>
              <dd className="mt-1">{item.value}</dd>
            </div>
          ))}
        </dl>
      </header>

      <section className="mt-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-extrabold">
              Today&apos;s live menu
            </h2>
            <p className="mt-1 text-sm text-cocoa-500">
              Fresh from the kitchen board for {relativeDateLabel(todayISO())}.
            </p>
          </div>
          <Link href="/login" className="btn btn-secondary h-11 px-5 text-sm">
            Sign in to rate
          </Link>
        </div>

        {today.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              icon="menu"
              title="No menu published for today"
              description="The secretary has not published today's menu yet. Check back after the morning update."
            />
          </div>
        ) : (
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {today.map((meal) => {
              const bucket = breakdown.find(
                (row) => row.mealType === meal.mealType,
              );

              return (
                <article key={meal.mealType} className="card p-5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-lg font-extrabold">
                      {MEAL_LABEL[meal.mealType]}
                    </h3>
                    <span className="chip bg-cream-200 text-cocoa-700">
                      <Icon name="clock" size={13} />
                      {MEAL_SERVE_TIME[meal.mealType]}
                    </span>
                  </div>

                  <ul className="mt-3 flex flex-wrap gap-1.5">
                    {meal.items.map((item) => (
                      <li
                        key={item}
                        className="rounded-lg bg-cream-100 px-2 py-1 text-xs font-semibold text-cocoa-700"
                      >
                        {item}
                      </li>
                    ))}
                  </ul>

                  <div className="mt-4 flex items-center justify-between border-t border-cream-200 pt-3">
                    <Stars value={bucket?.averageStars ?? null} showValue />
                    <span className="text-xs text-cocoa-400">
                      {bucket?.ratingCount ?? 0} ratings · 30 days
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="mt-10 grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="card p-5 sm:p-6">
          <h2 className="font-display text-2xl font-extrabold">
            Rating breakdown
          </h2>
          <p className="mt-1 text-sm text-cocoa-500">
            How the last 30 days of ratings are distributed, meal by meal.
          </p>

          <div className="mt-5 space-y-5">
            {breakdown.map((bucket) => {
              const total = bucket.distribution.reduce(
                (sum, row) => sum + row.count,
                0,
              );

              return (
                <div key={bucket.mealType}>
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-extrabold uppercase tracking-wide text-cocoa-700">
                      {MEAL_LABEL[bucket.mealType]}
                    </h3>
                    <span className="flex items-center gap-2 text-sm font-bold">
                      <Stars value={bucket.averageStars} size={13} />
                      {bucket.averageStars === null
                        ? "—"
                        : bucket.averageStars.toFixed(1)}
                      <span className="font-normal text-cocoa-400">
                        ({bucket.ratingCount})
                      </span>
                    </span>
                  </div>

                  <div className="mt-2 space-y-1">
                    {[...bucket.distribution].reverse().map((row) => {
                      const share = total === 0 ? 0 : (row.count / total) * 100;
                      return (
                        <div
                          key={row.stars}
                          className="flex items-center gap-2 text-[11px] font-semibold text-cocoa-400"
                        >
                          <span className="w-6 shrink-0 tabular-nums">
                            {row.stars}★
                          </span>
                          <span className="h-2 flex-1 overflow-hidden rounded-full bg-cream-200">
                            <span
                              className="block h-full rounded-full bg-star"
                              style={{ width: `${share}%` }}
                            />
                          </span>
                          <span className="w-7 shrink-0 text-right tabular-nums">
                            {row.count}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="card p-5 sm:p-6">
          <h2 className="font-display text-2xl font-extrabold">
            Recent reviews
          </h2>
          <p className="mt-1 text-sm text-cocoa-500">
            Names are shortened to initials in public reviews.
          </p>

          <div className="mt-4 space-y-3">
            {reviews.length === 0 ? (
              <EmptyState
                icon="message"
                title="No reviews yet"
                description="Be the first to leave a comment about a meal here."
              />
            ) : (
              reviews.map((review) => (
                <article
                  key={review.id}
                  className="rounded-2xl border border-cream-200 bg-cream-100/60 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-extrabold text-cocoa-900">
                      {review.authorLabel}
                    </span>
                    <Stars value={review.stars} size={13} />
                  </div>
                  <p className="mt-1.5 text-sm text-cocoa-700">
                    “{review.comment}”
                  </p>
                  <p className="mt-2 text-[11px] font-semibold uppercase tracking-wide text-cocoa-400">
                    {MEAL_LABEL[review.mealType]} · {formatDate(review.menuDate)}{" "}
                    · {formatDateTime(review.createdAt)}
                  </p>
                </article>
              ))
            )}
          </div>
        </div>
      </section>

      <section className="mt-10">
        <h2 className="font-display text-2xl font-extrabold">Coming up</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {upcoming.map((day) => (
            <div key={day.date} className="card p-4">
              <p className="text-sm font-extrabold text-cocoa-900">
                {relativeDateLabel(day.date)}
              </p>
              <p className="mt-1 font-display text-xs font-bold uppercase tracking-wide text-cocoa-400">
                {formatDate(day.date)}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {day.items.length === 0 ? (
                  <span className="text-xs text-cocoa-400">
                    Menu not published yet
                  </span>
                ) : (
                  day.items.map((mealType) => (
                    <span
                      key={mealType}
                      className="chip bg-cream-200 text-cocoa-700"
                    >
                      {MEAL_LABEL[mealType]}
                    </span>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-10 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-cream-300 bg-cream-50 p-5">
        <div>
          <h2 className="font-display text-xl font-extrabold">
            Eating here every day?
          </h2>
          <p className="mt-1 text-sm text-cocoa-500">
            Rate meals, leave feedback and file reports your secretary can act
            on.
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/signup" className="btn btn-primary">
            Create an account
          </Link>
          <Link href="/login" className="btn btn-secondary">
            Sign in
          </Link>
        </div>
      </section>

      {breakdown.some((bucket) => bucket.averageStars !== null && bucket.averageStars < 2.5) && (
        <div className="mt-6 flex items-center gap-3 rounded-2xl bg-danger-soft px-4 py-3 text-sm font-semibold text-danger">
          <AttentionBadge />
          At least one meal here averaged below 2.5 stars this month.
        </div>
      )}
    </div>
  );
}
