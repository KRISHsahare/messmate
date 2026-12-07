import { Icon } from "@/components/icons";
import { Stars } from "@/components/ui/stars";
import { AttentionBadge } from "@/components/ui/status-badge";
import { MEAL_LABEL, MEAL_SERVE_TIME } from "@/lib/meals";
import type { MealView } from "@/lib/queries";
import { DishFlags } from "./dish-flags";
import { FeedbackBox } from "./feedback-box";
import { StarRating } from "./star-rating";

export function MealCard({
  meal,
  myComment,
  canRate,
}: {
  meal: MealView;
  myComment: string | null;
  canRate: boolean;
}) {
  return (
    <article className="card flex h-full flex-col p-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-xl font-extrabold">
            {MEAL_LABEL[meal.mealType]}
          </h2>
          <p className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-cocoa-400">
            <Icon name="clock" size={13} />
            {MEAL_SERVE_TIME[meal.mealType]}
          </p>
        </div>
        <div className="text-right">
          <Stars value={meal.averageStars} size={15} />
          <p className="mt-0.5 text-xs text-cocoa-400">
            {meal.averageStars === null
              ? "No ratings yet"
              : `${meal.averageStars.toFixed(1)} · ${meal.ratingCount} rating${
                  meal.ratingCount === 1 ? "" : "s"
                }`}
          </p>
        </div>
      </div>

      {meal.needsAttention && (
        <div className="mt-2">
          <AttentionBadge />
        </div>
      )}

      {canRate ? (
        <DishFlags dishes={meal.dishes} initialFlags={meal.flaggedItemIds} />
      ) : (
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {meal.dishes.length === 0 ? (
            <li className="text-sm text-cocoa-400">No dishes listed.</li>
          ) : (
            meal.dishes.map((dish) => (
              <li
                key={dish.id}
                className="rounded-lg bg-cream-100 px-2 py-1 text-xs font-semibold text-cocoa-700"
              >
                {dish.name}
              </li>
            ))
          )}
        </ul>
      )}

      <div className="mt-4 border-t border-cream-200 pt-3">
        {canRate ? (
          <StarRating menuId={meal.menuId} initial={meal.myRating} />
        ) : (
          <p className="text-xs font-semibold text-cocoa-400">
            Ratings open once this meal is served.
          </p>
        )}

        {canRate && (
          <FeedbackBox menuId={meal.menuId} initialComment={myComment} />
        )}
      </div>
    </article>
  );
}