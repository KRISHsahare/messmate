import type { ReportStatus } from "@/lib/types";

const STYLES: Record<ReportStatus, string> = {
  open: "bg-danger-soft text-danger",
  in_progress: "bg-sky-100 text-sky-700",
  resolved: "bg-leaf-100 text-leaf-700",
};

export function StatusBadge({ status }: { status: ReportStatus }) {
  const label =
    status === "in_progress"
      ? "In progress"
      : status === "open"
        ? "Open"
        : "Resolved";

  return (
    <span className={`chip ${STYLES[status]}`}>
      <span
        className="size-1.5 rounded-full bg-current"
        aria-hidden="true"
      />
      {label}
    </span>
  );
}

export function AttentionBadge() {
  return (
    <span className="chip bg-danger-soft text-danger">
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      Needs attention
    </span>
  );
}
