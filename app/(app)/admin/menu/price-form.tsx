"use client";

import { useActionState, useEffect } from "react";
import { useFormStatus } from "react-dom";
import { useToast } from "@/components/ui/toast";
import { saveMessPrice, type AdminState } from "../actions";

function Submit() {
  const { pending } = useFormStatus();

  return (
    <button type="submit" className="btn btn-secondary w-full" disabled={pending}>
      {pending ? "Saving…" : "Save price"}
    </button>
  );
}

export function PriceForm({ price }: { price: number }) {
  const [state, formAction] = useActionState<AdminState, FormData>(
    saveMessPrice,
    null,
  );
  const toast = useToast();

  useEffect(() => {
    if (state?.ok) toast.show(state.message ?? "Price updated.", "success");
    if (state?.error) toast.show(state.error, "error");
  }, [state, toast]);

  return (
    <form action={formAction} className="mt-3 space-y-2">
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
        defaultValue={price}
        className="field"
      />
      <Submit />
      {state?.error && (
        <p className="text-xs font-semibold text-danger">{state.error}</p>
      )}
    </form>
  );
}
