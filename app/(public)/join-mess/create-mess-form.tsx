"use client";

import { useActionState } from "react";
import { Icon } from "@/components/icons";
import { createMessAction, type JoinState } from "./actions";

export function CreateMessForm() {
  const [state, formAction, pending] = useActionState<JoinState, FormData>(
    createMessAction,
    null,
  );

  return (
    <form action={formAction} className="space-y-3">
      {state?.error && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-2xl bg-danger-soft px-3.5 py-3 text-sm font-semibold text-danger"
        >
          <Icon name="alert" size={17} className="mt-0.5 shrink-0" />
          {state.error}
        </p>
      )}

      <div>
        <label className="label" htmlFor="mess_name">
          Mess name
        </label>
        <input
          id="mess_name"
          name="mess_name"
          required
          className="field"
          placeholder="Sunrise Hostel Mess"
        />
      </div>

      <div>
        <label className="label" htmlFor="location">
          Location
        </label>
        <input
          id="location"
          name="location"
          required
          className="field"
          placeholder="Warje, Pune"
        />
      </div>

      <div>
        <label className="label" htmlFor="price">
          Price per meal (₹)
        </label>
        <input
          id="price"
          name="price"
          type="number"
          min={1}
          max={5000}
          step={1}
          required
          defaultValue={60}
          className="field"
        />
      </div>

      <button type="submit" className="btn btn-secondary w-full" disabled={pending}>
        {pending ? "Setting up…" : "Set up my mess"}
      </button>
    </form>
  );
}
