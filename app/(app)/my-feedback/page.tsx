import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { EmptyState } from "@/components/ui/empty-state";
import { Stars } from "@/components/ui/stars";
import { requireStudent } from "@/lib/auth";
import { MEAL_LABEL, formatDate, formatDateTime } from "@/lib/meals";
import { myFeedback } from "@/lib/queries";

export const metadata: Metadata = { title: "My feedback" };

export default async function MyFeedbackPage() {
  const user = await requireStudent();
  const rows = await myFeedback(user.id);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-600">
            Your history
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-extrabold">
            My feedback
          </h1>
          <p className="mt-1.5 max-w-xl text-sm text-cocoa-500">
            Every comment you have left, with the meal and rating it belongs to.
            Comments can be edited from the menu page on the same day.
          </p>
        </div>
        <Link href="/menu" className="btn btn-secondary h-11 px-5 text-sm">
          <Icon name="menu" size={16} />
          Today&apos;s menu
        </Link>
      </div>

      <div className="mt-6">
        {rows.length === 0 ? (
          <EmptyState
            icon="message"
            title="No comments yet"
            description="Rate a meal on the menu page and add a note — it lands straight in the secretary's feedback table."
            action={
              <Link href="/menu" className="btn btn-primary">
                Rate today&apos;s meal
              </Link>
            }
          />
        ) : (
          <ul className="space-y-3">
            {rows.map((row) => (
              <li key={row.id} className="card p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="chip bg-cream-200 text-cocoa-700">
                      {row.mealType ? MEAL_LABEL[row.mealType] : "Meal"}
                    </span>
                    <span className="text-sm font-bold text-cocoa-900">
                      {row.menuDate ? formatDate(row.menuDate) : "—"}
                    </span>
                    <span className="text-xs text-cocoa-400">
                      {row.messName}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <Stars value={row.stars} size={14} />
                    <span className="text-xs text-cocoa-400">
                      {formatDateTime(row.createdAt)}
                    </span>
                  </div>
                </div>
                <p className="mt-2.5 text-sm text-cocoa-700">“{row.comment}”</p>
                {row.hidden && (
                  <p className="mt-1.5 chip bg-danger-soft text-danger">
                    Hidden from the public mess page by the secretary
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
