import type { Metadata } from "next";
import { Icon } from "@/components/icons";
import { StatusBadge } from "@/components/ui/status-badge";
import { requireStudent } from "@/lib/auth";
import { formatDateTime } from "@/lib/meals";
import { myReports } from "@/lib/queries";
import { REPORT_CATEGORY_LABEL } from "@/lib/validation";
import { ReportForm } from "./report-form";

export const metadata: Metadata = { title: "Report a problem" };

export default async function ReportPage() {
  const user = await requireStudent();
  const reports = await myReports(user.id);

  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-600">
        Service desk
      </p>
      <h1 className="mt-1.5 font-display text-3xl font-extrabold">
        Report a problem
      </h1>
      <p className="mt-1.5 max-w-2xl text-sm text-cocoa-500">
        Hygiene, food quality, staff behaviour or timing. The secretary sees
        every report in their inbox and moves it through open → in progress →
        resolved.
      </p>

      <div className="mt-6 grid gap-5 lg:grid-cols-[0.95fr_1.05fr]">
        <div className="card h-fit p-5 sm:p-6">
          <h2 className="font-display text-xl font-extrabold">New report</h2>
          <ReportForm />
        </div>

        <div>
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-extrabold">
              Your reports
            </h2>
            <span className="chip bg-cream-200 text-cocoa-700">
              {reports.length} total
            </span>
          </div>

          <div className="mt-3 space-y-3">
            {reports.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-cream-300 bg-cream-50/70 px-5 py-8 text-center text-sm text-cocoa-400">
                No reports filed yet — hopefully it stays that way.
              </div>
            ) : (
              reports.map((report) => (
                <article key={report.id} className="card p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="chip bg-cream-200 text-cocoa-700">
                      {REPORT_CATEGORY_LABEL[report.category]}
                    </span>
                    <StatusBadge status={report.status} />
                  </div>
                  <p className="mt-2 text-sm text-cocoa-700">
                    {report.description}
                  </p>
                  <p className="mt-2 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-cocoa-400">
                    <Icon name="clock" size={12} />
                    Filed {formatDateTime(report.created_at)}
                  </p>
                </article>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
