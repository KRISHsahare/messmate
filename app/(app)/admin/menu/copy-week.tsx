"use client";

import { useActionState, useEffect } from "react";
import { useFormStatus } from "react-dom";
import { useToast } from "@/components/ui/toast";
import { copyWeek, type AdminState } from "../actions";

function Submit() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      className="btn btn-secondary h-9 px-3 text-xs"
      disabled={pending}
    >
      {pending ? "Copying…" : "Copy last week"}
    </button>
  );
}

export function CopyWeekForm({ weekStart }: { weekStart: string }) {
  const [state, formAction] = useActionState<AdminState, FormData>(
    copyWeek,
    null,
  );
  const toast = useToast();

  useEffect(() => {
    if (state?.ok) toast.show(state.message ?? "Week copied.", "success");
    if (state?.error) toast.show(state.error, "error");
  }, [state, toast]);

  return (
    <form action={formAction}>
      <input type="hidden" name="week_start" value={weekStart} />
      <Submit />
    </form>
  );
}
