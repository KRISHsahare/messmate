import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { requireAdmin } from "@/lib/auth";
import { formatDate, formatDateTime } from "@/lib/meals";
import { reportGroups, reportsFor } from "@/lib/queries";
import {
  isReportCategory,
  REPORT_CATEGORY_LABEL,
  REPORT_CATEGORIES,
  REPORT_STATUS_LABEL,
} from "@/lib/validation";
import type { ReportStatus } from "@/lib/types";
import { updateReportStatus } from "../actions";

export const metadata: Metadata = { title: "Reports inbox" };

const STATUSES: ReportStatus[] = ["open", "in_progress", "resolved"];

export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; category?: string }>;
}) {
  const user = await requireAdmin();
  const params = await searchParams;

  const status =
    typeof params.status === "string" &&
    (STATUSES as string[]).includes(params.status)
      ? (params.status as ReportStatus | "all")
      : "all";
  const category =
    typeof params.category === "string" && isReportCategory(params.category)
      ? params.category
      : "all";

  const rows = await reportsFor(user.mess_id, { status, category });
  const all = await reportsFor(user.mess_id);
  const groups = await reportGroups(user.mess_id);

  const counts: Record<ReportStatus, number> = {
    open: all.filter((row) => row.status === "open").length,
    in_progress: all.filter((row) => row.status === "in_progress").length,
    resolved: all.filter((row) => row.status === "resolved").length,
  };

  const filterHref = (nextStatus: ReportStatus | "all") => {
    const query = new URLSearchParams();
    if (nextStatus !== "all") query.set("status", nextStatus);
    if (category !== "all") query.set("category", category);
    const suffix = query.toString();
    return suffix ? `/admin/reports?${suffix}` : "/admin/reports";
  };

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-600">
            Reports inbox
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-extrabold">
            Problems students reported
          </h1>
          <p className="mt-1.5 text-sm text-cocoa-500">
            Move each report through open → in progress → resolved. Students see
            the status change on their own page.
          </p>
        </div>
        {counts.open > 0 && (
          <span className="chip bg-danger-soft px-3 py-2 text-danger">
            <Icon name="alert" size={14} />
            {counts.open} open
          </span>
        )}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <Link
          href={filterHref("all")}
          className={`chip min-h-10 px-3.5 ${
            status === "all"
              ? "bg-cocoa-900 text-cream-50"
              : "bg-cream-200 text-cocoa-700"
          }`}
        >
          All ({all.length})
        </Link>
        {STATUSES.map((value) => (
          <Link
            key={value}
            href={filterHref(value)}
            className={`chip min-h-10 px-3.5 ${
              status === value
                ? "bg-cocoa-900 text-cream-50"
                : "bg-cream-200 text-cocoa-700"
            }`}
          >
            {REPORT_STATUS_LABEL[value]} ({counts[value]})
          </Link>
        ))}

        <form method="get" className="ml-auto flex items-center gap-2">
          {status !== "all" && (
            <input type="hidden" name="status" value={status} />
          )}
          <label className="sr-only" htmlFor="category">
            Category
          </label>
          <select
            id="category"
            name="category"
            defaultValue={category}
            className="field h-10 min-h-10 py-0 text-sm"
          >
            <option value="all">All categories</option>
            {REPORT_CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {REPORT_CATEGORY_LABEL[value]}
              </option>
            ))}
          </select>
          <button type="submit" className="btn btn-secondary h-10 px-4 text-sm">
            Filter
          </button>
        </form>
      </div>

      {groups.length > 0 && (
        <div className="mt-4 rounded-2xl border border-danger/25 bg-danger-soft/50 p-4">
          <p className="flex items-center gap-2 text-sm font-extrabold text-danger">
            <Icon name="alert" size={15} />
            More than one report about the same thing
          </p>
          <p className="mt-0.5 text-xs text-cocoa-600">
            Grouped by category and day. Several students reporting the same
            problem is one issue to fix, not several tickets.
          </p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {groups.map((group) => (
              <li
                key={`${group.category}-${group.day}`}
                className="chip bg-cream-50 text-cocoa-700 shadow-card"
              >
                {REPORT_CATEGORY_LABEL[group.category]} · {group.total} reports
                on {formatDate(group.day)}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4">
        {rows.length === 0 ? (
          <EmptyState
            icon="flag"
            title="Nothing in this part of the inbox"
            description="No reports match the current filters. Open reports appear here the moment a student files one."
          />
        ) : (
          <ul className="space-y-3">
            {rows.map((report) => (
              <li key={report.id} className="card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="chip bg-cream-200 text-cocoa-700">
                        {REPORT_CATEGORY_LABEL[report.category]}
                      </span>
                      <StatusBadge status={report.status} />
                    </div>
                    <p className="mt-2 text-sm font-extrabold text-cocoa-900">
                      {report.studentName}
                    </p>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-cocoa-400">
                      Filed {formatDateTime(report.created_at)}
                      {report.updated_at !== report.created_at &&
                        ` · updated ${formatDateTime(report.updated_at)}`}
                    </p>
                  </div>

                  <form
                    action={updateReportStatus}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="hidden"
                      name="report_id"
                      value={report.id}
                    />
                    <label className="sr-only" htmlFor={`status-${report.id}`}>
                      Status
                    </label>
                    <select
                      id={`status-${report.id}`}
                      name="status"
                      defaultValue={report.status}
                      className="field h-10 min-h-10 w-40 py-0 text-sm"
                    >
                      {STATUSES.map((value) => (
                        <option key={value} value={value}>
                          {REPORT_STATUS_LABEL[value]}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      className="btn btn-primary h-10 px-4 text-sm"
                    >
                      Update
                    </button>
                  </form>
                </div>

                <p className="mt-3 rounded-2xl bg-cream-100 px-4 py-3 text-sm text-cocoa-700">
                  {report.description}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
