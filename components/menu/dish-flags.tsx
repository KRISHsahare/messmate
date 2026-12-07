"use client";

import { useState, useTransition } from "react";
import { Icon } from "@/components/icons";
import type { DishItem } from "@/lib/queries";
import { toggleDishFlag } from "@/app/(app)/menu/actions";

/**
 * Per-dish flagging. A 2★ lunch with good paneer is not the same signal as a
 * 2★ lunch where the dal was cold, and the admin can only fix the second one
 * if they know which dish it was.
 */
export function DishFlags({
  dishes,
  initialFlags,
}: {
  dishes: DishItem[];
  initialFlags: string[];
}) {
  const [flagged, setFlagged] = useState<string[]>(initialFlags);
  const [pending, startTransition] = useTransition();

  if (dishes.length === 0) {
    return <p className="mt-3 text-sm text-cocoa-400">No dishes listed.</p>;
  }

  function toggle(id: string) {
    if (pending) return;
    const wasFlagged = flagged.includes(id);

    setFlagged((current) =>
      wasFlagged ? current.filter((item) => item !== id) : [...current, id],
    );

    startTransition(async () => {
      const result = await toggleDishFlag(id);
      if (result.error) {
        setFlagged((current) =>
          wasFlagged ? [...current, id] : current.filter((item) => item !== id),
        );
      }
    });
  }

  return (
    <div className="mt-3">
      <ul className="flex flex-wrap gap-1.5" aria-label="Dishes in this meal">
        {dishes.map((dish) => {
          const active = flagged.includes(dish.id);

          return (
            <li key={dish.id}>
              <button
                type="button"
                onClick={() => toggle(dish.id)}
                disabled={pending}
                aria-pressed={active}
                title={
                  active
                    ? "Flagged — tap to undo"
                    : "Was this dish not right? Tap to flag it for the secretary"
                }
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold transition ${
                  active
                    ? "bg-danger-soft text-danger"
                    : "bg-cream-100 text-cocoa-700 hover:bg-cream-200"
                }`}
              >
                {active && <Icon name="flag" size={11} />}
                {dish.name}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-1.5 text-[11px] text-cocoa-400">
        Tap a dish that was not right — it goes straight to the secretary.
      </p>
    </div>
  );
}