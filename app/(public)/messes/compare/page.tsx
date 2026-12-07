import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { EmptyState } from "@/components/ui/empty-state";
import { Stars } from "@/components/ui/stars";
import { MEAL_LABEL, rupees } from "@/lib/meals";
import { messDirectory, type MessSummary } from "@/lib/queries";

export const metadata: Metadata = {
  title: "Compare messes",
  description: "Two or three messes compared on price, rating and today's menu.",
};

function bestOf(
  rows: MessSummary[],
  score: (row: MessSummary) => number | null,
  mode: "max" | "min",
): string | null {
  const scored = rows
    .map((row) => ({ id: row.mess.id, value: score(row) }))
    .filter((entry): entry is { id: string; value: number } => entry.value !== null);

  if (scored.length < 2) return null;

  return scored.reduce((best, entry) => {
    if (mode === "max") return entry.value > best.value ? entry : best;
    return entry.value < best.value ? entry : best;
  }).id;
}

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<{ ids?: string | string[] }>;
}) {
  const params = await searchParams;
  const raw = Array.isArray(params.ids) ? params.ids.join(",") : (params.ids ?? "");
  const ids = [...new Set(raw.split(",").map((id) => id.trim()))]
    .filter(Boolean)
    .slice(0, 3);

  const directory = await messDirectory();
  const chosen = ids
    .map((id) => directory.find((row) => row.mess.id === id))
    .filter((row): row is MessSummary => Boolean(row));

  if (chosen.length < 2) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6">
        <EmptyState
          icon="store"
          title="Pick two or three messes to compare"
          description="Head to the directory and tick the messes you want side by side on price, average rating and today's menu."
          action={
            <Link href="/messes" className="btn btn-primary">
              Open the directory
            </Link>
          }
        />
      </div>
    );
  }

  const bestRating = bestOf(chosen, (row) => row.stats.averageStars, "max");
  const bestPrice = bestOf(chosen, (row) => row.mess.price_per_meal, "min");

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-20 pt-8 sm:px-6">
      <Link
        href="/messes"
        className="inline-flex items-center gap-1.5 text-sm font-bold text-cocoa-500 hover:text-cocoa-900"
      >
        <Icon name="arrowLeft" size={16} />
        Back to the directory
      </Link>

      <h1 className="mt-3 font-display text-3xl font-extrabold sm:text-4xl">
        {chosen.map((row) => row.mess.name.split(" ")[0]).join(" vs ")}
      </h1>
      <p className="mt-1.5 text-sm text-cocoa-500">
        Price, student rating and today&apos;s menu, side by side.
      </p>

      <div className="mt-6 overflow-x-auto">
        <table className="w-full min-w-[42rem] border-separate border-spacing-0 text-left">
          <caption className="sr-only">
            Comparison of selected messes
          </caption>
          <thead>
            <tr>
              <th scope="col" className="w-40 pb-3 pr-4 align-bottom text-xs font-bold uppercase tracking-[0.14em] text-cocoa-400">
                Compare
              </th>
              {chosen.map((row) => (
                <th key={row.mess.id} scope="col" className="pb-3 pl-2 align-bottom">
                  <div className="card p-4">
                    <p className="font-display text-lg font-extrabold leading-tight">
                      <Link
                        href={`/messes/${row.mess.id}`}
                        className="hover:text-brand-700"
                      >
                        {row.mess.name}
                      </Link>
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-cocoa-400">
                      <Icon name="pin" size={12} />
                      {row.mess.location}
                    </p>
                  </div>
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            <tr>
              <th scope="row" className="border-t border-cream-200 py-4 pr-4 text-sm font-bold text-cocoa-500">
                Price / meal
              </th>
              {chosen.map((row) => (
                <td key={row.mess.id} className="border-t border-cream-200 py-4 pl-2">
                  <div className="flex items-center gap-2">
                    <span className="font-display text-2xl font-extrabold text-brand-700">
                      {rupees(row.mess.price_per_meal)}
                    </span>
                    {bestPrice === row.mess.id && (
                      <span className="chip bg-leaf-100 text-leaf-700">
                        Cheapest
                      </span>
                    )}
                  </div>
                </td>
              ))}
            </tr>

            <tr>
              <th scope="row" className="border-t border-cream-200 py-4 pr-4 text-sm font-bold text-cocoa-500">
                Average rating
              </th>
              {chosen.map((row) => (
                <td key={row.mess.id} className="border-t border-cream-200 py-4 pl-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Stars value={row.stats.averageStars} showValue />
                    <span className="text-xs text-cocoa-400">
                      {row.stats.ratingCount} ratings
                    </span>
                    {bestRating === row.mess.id && (
                      <span className="chip bg-leaf-100 text-leaf-700">
                        Best rated
                      </span>
                    )}
                  </div>
                </td>
              ))}
            </tr>

            <tr>
              <th scope="row" className="border-t border-cream-200 py-4 pr-4 text-sm font-bold text-cocoa-500">
                Comments
              </th>
              {chosen.map((row) => (
                <td key={row.mess.id} className="border-t border-cream-200 py-4 pl-2 text-sm font-bold text-cocoa-700">
                  {row.stats.commentCount}
                </td>
              ))}
            </tr>

            <tr>
              <th scope="row" className="border-t border-cream-200 py-4 pr-4 text-sm font-bold text-cocoa-500">
                Today&apos;s menu
              </th>
              {chosen.map((row) => (
                <td key={row.mess.id} className="border-t border-cream-200 py-4 pl-2 align-top">
                  {row.today.length === 0 ? (
                    <span className="text-xs text-cocoa-400">
                      Nothing published yet
                    </span>
                  ) : (
                    <ul className="space-y-2">
                      {row.today.map((meal) => (
                        <li key={meal.mealType}>
                          <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-cocoa-400">
                            {MEAL_LABEL[meal.mealType]}
                          </p>
                          <p className="text-sm text-cocoa-700">
                            {meal.items.join(" · ")}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>

      <p className="mt-6 text-xs text-cocoa-400">
        Ratings are the weighted average of every student rating in the last 30
        days.
      </p>
    </div>
  );
}
