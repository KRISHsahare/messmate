import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/icons";
import { Stars } from "@/components/ui/stars";
import { MEAL_LABEL, rupees } from "@/lib/meals";
import type { MessSummary } from "@/lib/queries";

const ACCENT: Record<string, string> = {
  orange: "from-[#fdba74] via-[#fb8c2b] to-[#c2410c]",
  green: "from-[#a7dbb6] via-[#5aa877] to-[#2f7a46]",
  violet: "from-[#c4b5fd] via-[#8b6cd8] to-[#5b21b6]",
  rose: "from-[#fda4af] via-[#e2667f] to-[#9f1239]",
};

export function MessCard({
  summary,
  footer,
  highlight = false,
}: {
  summary: MessSummary;
  footer?: ReactNode;
  highlight?: boolean;
}) {
  const { mess, stats, today } = summary;
  const gradient = ACCENT[mess.accent] ?? ACCENT.orange;

  return (
    <article
      className={`card flex h-full flex-col overflow-hidden transition hover:-translate-y-0.5 hover:shadow-warm ${
        highlight ? "ring-2 ring-brand-400" : ""
      }`}
    >
      <div className={`relative h-20 bg-gradient-to-br ${gradient}`}>
        <span
          className="absolute inset-0 opacity-25"
          aria-hidden="true"
          style={{
            backgroundImage:
              "radial-gradient(circle at 20% 120%, rgba(255,255,255,.9), transparent 45%), radial-gradient(circle at 85% -20%, rgba(255,255,255,.6), transparent 40%)",
          }}
        />
        <span className="absolute -bottom-5 left-5 grid size-12 place-items-center rounded-2xl bg-cream-50 font-display text-xl font-extrabold text-cocoa-900 shadow-warm">
          {mess.name.charAt(0)}
        </span>
        <span className="absolute right-4 top-4 chip bg-cream-50/95 text-cocoa-700">
          <Icon name="coin" size={13} />
          {rupees(mess.price_per_meal)}
          <span className="font-normal text-cocoa-400">/meal</span>
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-3 px-5 pb-5 pt-7">
        <div>
          <h3 className="font-display text-lg font-extrabold leading-tight">
            <Link href={`/messes/${mess.id}`} className="hover:text-brand-700">
              {mess.name}
            </Link>
          </h3>
          <p className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-cocoa-400">
            <Icon name="pin" size={13} />
            {mess.location}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Stars value={stats.averageStars} showValue />
          <span className="text-xs text-cocoa-400">
            {stats.ratingCount} rating{stats.ratingCount === 1 ? "" : "s"}
          </span>
        </div>

        <div className="space-y-1.5 border-t border-cream-200 pt-3">
          {today.length === 0 ? (
            <p className="text-xs text-cocoa-400">
              No menu published for today yet.
            </p>
          ) : (
            today.map((meal) => (
              <div key={meal.mealType} className="flex gap-2 text-xs">
                <span className="w-[4.5rem] shrink-0 font-bold uppercase tracking-wide text-cocoa-400">
                  {MEAL_LABEL[meal.mealType]}
                </span>
                <span className="line-clamp-1 text-cocoa-700">
                  {meal.items.slice(0, 4).join(" · ")}
                  {meal.items.length > 4 ? ` +${meal.items.length - 4}` : ""}
                </span>
              </div>
            ))
          )}
        </div>

        <div className="mt-auto flex items-center justify-between gap-2 pt-2">
          <Link
            href={`/messes/${mess.id}`}
            className="inline-flex items-center gap-1.5 text-sm font-bold text-brand-700 hover:text-brand-600"
          >
            View mess
            <Icon name="arrowRight" size={15} />
          </Link>
          {footer}
        </div>
      </div>
    </article>
  );
}
