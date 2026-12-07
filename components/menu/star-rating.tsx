"use client";

import { useState, useTransition } from "react";
import { StarIcon } from "@/components/icons";
import { useToast } from "@/components/ui/toast";
import { rateMeal } from "@/app/(app)/menu/actions";

export function StarRating({
  menuId,
  initial,
}: {
  menuId: string;
  initial: number | null;
}) {
  const [value, setValue] = useState(initial ?? 0);
  const [hovered, setHovered] = useState(0);
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  function save(next: number) {
    if (pending) return;
    const previous = value;
    setValue(next);

    startTransition(async () => {
      const result = await rateMeal(menuId, next);
      if (result.error) {
        setValue(previous);
        toast.show(result.error, "error");
      } else {
        toast.show("Rating saved — thanks for the honesty.", "success");
      }
    });
  }

  const shown = hovered || value;

  return (
    <div className="flex items-center gap-2">
      <div
        className="flex items-center gap-1"
        onMouseLeave={() => setHovered(0)}
        role="group"
        aria-label="Rate this meal from 1 to 5 stars"
      >
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            disabled={pending}
            aria-label={`Rate ${star} star${star === 1 ? "" : "s"}`}
            aria-pressed={value === star}
            onMouseEnter={() => setHovered(star)}
            onFocus={() => setHovered(star)}
            onBlur={() => setHovered(0)}
            onClick={() => save(star)}
            className={`grid size-10 place-items-center rounded-xl transition ${
              star <= shown
                ? "text-star"
                : "text-cocoa-300 hover:text-star/60"
            } ${pending ? "opacity-60" : "hover:bg-cream-200"}`}
          >
            <StarIcon filled={star <= shown} size={26} />
          </button>
        ))}
      </div>
      <span className="text-xs font-bold text-cocoa-500">
        {pending ? "Saving…" : value > 0 ? `You rated ${value}/5` : "Tap to rate"}
      </span>
    </div>
  );
}
