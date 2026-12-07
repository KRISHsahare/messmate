import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { EmptyState } from "@/components/ui/empty-state";
import { requireUser } from "@/lib/auth";
import { formatDateTime } from "@/lib/meals";
import { notificationsFor } from "@/lib/queries";
import { markAllRead } from "./actions";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const user = await requireUser();
  const rows = await notificationsFor(user.id);
  const unread = rows.filter((row) => row.readAt === null).length;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-600">
            Updates
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-extrabold">
            Notifications
          </h1>
          <p className="mt-1.5 text-sm text-cocoa-500">
            What changed since you last looked — report statuses, mostly.
          </p>
        </div>

        {unread > 0 && (
          <form action={markAllRead}>
            <button type="submit" className="btn btn-secondary h-10 px-4 text-sm">
              <Icon name="check" size={15} />
              Mark all read
            </button>
          </form>
        )}
      </div>

      <div className="mt-6">
        {rows.length === 0 ? (
          <EmptyState
            icon="bell"
            title="Nothing new"
            description="When the secretary updates one of your reports, you will see it here."
          />
        ) : (
          <ul className="space-y-3">
            {rows.map((row) => (
              <li
                key={row.id}
                className={`card flex flex-wrap items-start justify-between gap-3 p-4 ${
                  row.readAt === null ? "border-brand-200" : ""
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-sm font-extrabold">
                    {row.readAt === null && (
                      <span
                        className="inline-block size-2 rounded-full bg-brand-600"
                        aria-label="Unread"
                      />
                    )}
                    {row.title}
                  </p>
                  <p className="mt-1 text-sm text-cocoa-600">{row.body}</p>
                  <p className="mt-1.5 text-[11px] font-semibold uppercase tracking-wide text-cocoa-400">
                    {formatDateTime(row.createdAt)}
                  </p>
                </div>
                <Link
                  href={row.href}
                  className="inline-flex items-center gap-1 text-xs font-bold text-brand-700"
                >
                  Open
                  <Icon name="arrowRight" size={13} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
