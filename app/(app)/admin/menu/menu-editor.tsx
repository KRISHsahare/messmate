"use client";

import { useActionState, useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { Icon } from "@/components/icons";
import { useToast } from "@/components/ui/toast";
import { MEAL_TYPES, parseMenuItems } from "@/lib/validation";
import { MEAL_LABEL } from "@/lib/meals";
import { saveMenu, type AdminState } from "../actions";

function SaveButton({ label }: { label: string }) {
  const { pending } = useFormStatus();

  return (
    <button type="submit" className="btn btn-primary w-full" disabled={pending}>
      {pending ? "Publishing…" : label}
      {!pending && <Icon name="check" size={17} />}
    </button>
  );
}

export function MenuEditor({
  date,
  meal,
  items,
}: {
  date: string;
  meal: string;
  items: string[];
}) {
  const [state, formAction] = useActionState<AdminState, FormData>(
    saveMenu,
    null,
  );
  const [draft, setDraft] = useState(items.join(", "));
  const toast = useToast();

  useEffect(() => {
    if (state?.ok) toast.show(state.message ?? "Menu saved.", "success");
    if (state?.error) toast.show(state.error, "error");
  }, [state, toast]);

  const preview = parseMenuItems(draft);

  return (
    <form action={formAction} className="mt-4 space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="date">
            Date
          </label>
          <input
            id="date"
            name="date"
            type="date"
            required
            defaultValue={date}
            className="field"
          />
        </div>
        <div>
          <label className="label" htmlFor="meal_type">
            Meal
          </label>
          <select
            id="meal_type"
            name="meal_type"
            defaultValue={meal}
            className="field"
          >
            {MEAL_TYPES.map((mealType) => (
              <option key={mealType} value={mealType}>
                {MEAL_LABEL[mealType]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="label" htmlFor="items">
          Dishes — separate with commas
        </label>
        <textarea
          id="items"
          name="items"
          rows={3}
          required
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          className="field resize-y"
          placeholder="Roti, Dal tadka, Jeera rice, Salad"
        />
      </div>

      {preview.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {preview.map((item) => (
            <li
              key={item}
              className="rounded-lg bg-cream-200 px-2 py-1 text-xs font-semibold text-cocoa-700"
            >
              {item}
            </li>
          ))}
        </ul>
      )}

      {state?.error && (
        <p className="flex items-start gap-2 rounded-2xl bg-danger-soft px-3 py-2.5 text-sm font-semibold text-danger">
          <Icon name="alert" size={16} className="mt-0.5 shrink-0" />
          {state.error}
        </p>
      )}

      <SaveButton label={items.length > 0 ? "Update meal" : "Publish meal"} />
      <p className="text-xs text-cocoa-400">
        Saving an existing date and meal replaces its dishes. Students keep their
        ratings and comments for that meal.
      </p>
    </form>
  );
}
