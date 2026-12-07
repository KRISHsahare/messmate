import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { EmptyState } from "@/components/ui/empty-state";
import { Stars } from "@/components/ui/stars";
import { requireAdmin } from "@/lib/auth";
import { MEAL_LABEL, formatDate, formatDateTime, isValidISODate } from "@/lib/meals";
import {
  feedbackRows,
  filterAndSortFeedback,
  type FeedbackSort,
} from "@/lib/queries";
import { isMealType, MEAL_TYPES } from "@/lib/validation";
import { setFeedbackVisibility } from "../actions";

export const metadata: Metadata = { title: "Feedback" };

const SORTABLE: { field: FeedbackSort; label: string }[] = [
  { field: "student", label: "Student" },
  { field: "meal", label: "Meal" },
  { field: "date", label: "Date" },
  { field: "stars", label: "Stars" },
  { field: "created", label: "Received" },
];

function sortLink(
  field: FeedbackSort,
  current: FeedbackSort,
  direction: "asc" | "desc",
  base: URLSearchParams,
): string {
  const query = new URLSearchParams(base);
  query.set("sort", field);
  query.set("dir", current === field && direction === "desc" ? "asc" : "desc");
  return `/admin/feedback?${query.toString()}`;
}

export default async function AdminFeedbackPage({
  searchParams,
}: {
  searchParams: Promise<{
    from?: string;
    to?: string;
    meal?: string;
    sort?: string;
    dir?: string;
  }>;
}) {
  const user = await requireAdmin();
  const params = await searchParams;

  const from =
    typeof params.from === "string" && isValidISODate(params.from)
      ? params.from
      : undefined;
  const to =
    typeof params.to === "string" && isValidISODate(params.to)
      ? params.to
      : undefined;
  const meal =
    typeof params.meal === "string" && isMealType(params.meal)
      ? params.meal
      : "all";
  const sortFields: FeedbackSort[] = [
    "created",
    "stars",
    "student",
    "date",
    "meal",
  ];
  const sort: FeedbackSort = sortFields.includes(params.sort as FeedbackSort)
    ? (params.sort as FeedbackSort)
    : "created";
  const direction = params.dir === "asc" ? "asc" : "desc";

  const rows = filterAndSortFeedback(await feedbackRows(user.mess_id), {
    from,
    to,
    mealType: meal,
    sort,
    direction,
  });

  const base = new URLSearchParams();
  if (from) base.set("from", from);
  if (to) base.set("to", to);
  if (meal !== "all") base.set("meal", meal);
  base.set("sort", sort);
  base.set("dir", direction);

  const rated = rows.filter((row) => row.stars !== null);
  const average =
    rated.length === 0
      ? null
      : rated.reduce((sum, row) => sum + (row.stars ?? 0), 0) / rated.length;

  const hasFilters = Boolean(from || to || meal !== "all");

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-600">
            Feedback table
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-extrabold">
            Every comment, in one place
          </h1>
          <p className="mt-1.5 text-sm text-cocoa-500">
            Filter by date range or meal, then sort any column.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/admin/feedback/export?${base.toString()}`}
            className="btn btn-secondary h-10 px-4 text-sm"
            prefetch={false}
          >
            Export CSV
          </Link>
          <span className="chip bg-cream-200 px-3 py-2 text-cocoa-700">
            {rows.length} comment{rows.length === 1 ? "" : "s"}
          </span>
          <span className="chip bg-cream-200 px-3 py-2 text-cocoa-700">
            <Stars value={average} size={12} />
            {average === null ? "—" : average.toFixed(2)} avg
          </span>
        </div>
      </div>

      <form
        method="get"
        className="card mt-5 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto_auto]"
      >
        <input type="hidden" name="sort" value={sort} />
        <input type="hidden" name="dir" value={direction} />

        <div>
          <label className="label" htmlFor="from">
            From
          </label>
          <input
            id="from"
            name="from"
            type="date"
            defaultValue={from ?? ""}
            className="field"
          />
        </div>
        <div>
          <label className="label" htmlFor="to">
            To
          </label>
          <input
            id="to"
            name="to"
            type="date"
            defaultValue={to ?? ""}
            className="field"
          />
        </div>
        <div>
          <label className="label" htmlFor="meal">
            Meal
          </label>
          <select
            id="meal"
            name="meal"
            defaultValue={meal}
            className="field"
          >
            <option value="all">All meals</option>
            {MEAL_TYPES.map((mealType) => (
              <option key={mealType} value={mealType}>
                {MEAL_LABEL[mealType]}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-end">
          <button type="submit" className="btn btn-primary h-12 w-full px-5 text-sm">
            <Icon name="filter" size={16} />
            Apply
          </button>
        </div>
        <div className="flex items-end">
          <Link
            href="/admin/feedback"
            className={`btn btn-secondary h-12 w-full px-5 text-sm ${
              hasFilters ? "" : "pointer-events-none opacity-50"
            }`}
          >
            Reset
          </Link>
        </div>
      </form>

      {rows.length === 0 ? (
        <div className="mt-5">
          <EmptyState
            icon="message"
            title="No comments match these filters"
            description={
              hasFilters
                ? "Try a wider date range or a different meal."
                : "Students can add a comment whenever they rate a meal."
            }
          />
        </div>
      ) : (
        <>
          <div className="mt-5 hidden overflow-hidden rounded-3xl border border-cream-300 bg-cream-50 shadow-card md:block">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">
                Student feedback, filterable and sortable
              </caption>
              <thead className="bg-cream-100">
                <tr>
                  {SORTABLE.map((column) => {
                    const active = sort === column.field;
                    return (
                      <th
                        key={column.field}
                        scope="col"
                        aria-sort={
                          active
                            ? direction === "asc"
                              ? "ascending"
                              : "descending"
                            : "none"
                        }
                        className="whitespace-nowrap px-4 py-3 text-[11px] font-bold uppercase tracking-[0.1em] text-cocoa-500"
                      >
                        <Link
                          href={sortLink(column.field, sort, direction, base)}
                          className={`inline-flex items-center gap-1 hover:text-cocoa-900 ${
                            active ? "text-brand-700" : ""
                          }`}
                        >
                          {column.label}
                          <span aria-hidden="true">
                            {active ? (direction === "asc" ? "↑" : "↓") : "↕"}
                          </span>
                        </Link>
                      </th>
                    );
                  })}
                  <th
                    scope="col"
                    className="px-4 py-3 text-[11px] font-bold uppercase tracking-[0.1em] text-cocoa-500"
                  >
                    Comment
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cream-200">
                {rows.map((row) => (
                  <tr key={row.id} className="align-top hover:bg-cream-100/60">
                    <td className="whitespace-nowrap px-4 py-3 font-bold text-cocoa-900">
                      {row.studentName}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-cocoa-700">
                      {row.mealType ? MEAL_LABEL[row.mealType] : "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-cocoa-700">
                      {row.menuDate ? formatDate(row.menuDate) : "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {row.stars === null ? (
                        <span className="text-xs text-cocoa-300">No rating</span>
                      ) : (
                        <Stars value={row.stars} size={13} />
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-cocoa-400">
                      {formatDateTime(row.createdAt)}
                    </td>
                    <td className="max-w-md px-4 py-3 text-cocoa-700">
                      <span
                        className={row.hidden ? "line-through opacity-60" : ""}
                      >
                        {row.comment}
                      </span>
                      <div className="mt-1 flex items-center gap-2">
                        {row.hidden && (
                          <span className="chip bg-danger-soft text-danger">
                            Hidden from public
                          </span>
                        )}
                        <form action={setFeedbackVisibility}>
                          <input
                            type="hidden"
                            name="feedback_id"
                            value={row.id}
                          />
                          <input
                            type="hidden"
                            name="hidden"
                            value={row.hidden ? "0" : "1"}
                          />
                          <button
                            type="submit"
                            className="text-[11px] font-bold text-brand-700 underline-offset-2 hover:underline"
                          >
                            {row.hidden ? "Show again" : "Hide"}
                          </button>
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="mt-5 space-y-3 md:hidden">
            {rows.map((row) => (
              <li key={row.id} className="card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-extrabold">
                    {row.studentName}
                  </span>
                  <Stars value={row.stars} size={13} />
                </div>
                <p className="mt-1 flex flex-wrap gap-x-2 text-[11px] font-semibold uppercase tracking-wide text-cocoa-400">
                  <span>{row.mealType ? MEAL_LABEL[row.mealType] : "Meal"}</span>
                  <span>{row.menuDate ? formatDate(row.menuDate) : "—"}</span>
                  <span>{formatDateTime(row.createdAt)}</span>
                </p>
                <p
                  className={`mt-2 text-sm text-cocoa-700 ${
                    row.hidden ? "line-through opacity-60" : ""
                  }`}
                >
                  {row.comment}
                </p>
                <div className="mt-1.5 flex items-center gap-2">
                  {row.hidden && (
                    <span className="chip bg-danger-soft text-danger">
                      Hidden from public
                    </span>
                  )}
                  <form action={setFeedbackVisibility}>
                    <input type="hidden" name="feedback_id" value={row.id} />
                    <input
                      type="hidden"
                      name="hidden"
                      value={row.hidden ? "0" : "1"}
                    />
                    <button
                      type="submit"
                      className="text-[11px] font-bold text-brand-700 underline-offset-2 hover:underline"
                    >
                      {row.hidden ? "Show again" : "Hide"}
                    </button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
