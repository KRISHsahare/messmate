"use client";

import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { Icon } from "@/components/icons";
import { useToast } from "@/components/ui/toast";
import {
  LIMITS,
  REPORT_CATEGORIES,
  REPORT_CATEGORY_LABEL,
} from "@/lib/validation";
import { createReport, type ReportState } from "./actions";

function Submit() {
  const { pending } = useFormStatus();

  return (
    <button type="submit" className="btn btn-primary w-full" disabled={pending}>
      {pending ? "Sending…" : "Send report"}
      {!pending && <Icon name="arrowRight" size={17} />}
    </button>
  );
}

export function ReportForm() {
  const [state, formAction] = useActionState<ReportState, FormData>(
    createReport,
    null,
  );
  const formRef = useRef<HTMLFormElement>(null);
  const toast = useToast();

  useEffect(() => {
    if (state?.ok) {
      formRef.current?.reset();
      toast.show("Report sent to the mess secretary.", "success");
    }
    if (state?.error) toast.show(state.error, "error");
  }, [state, toast]);

  return (
    <form ref={formRef} action={formAction} className="mt-4 space-y-4">
      <div>
        <label className="label" htmlFor="category">
          What is it about?
        </label>
        <select id="category" name="category" className="field" required>
          {REPORT_CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {REPORT_CATEGORY_LABEL[category]}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="label" htmlFor="description">
          What happened?
        </label>
        <textarea
          id="description"
          name="description"
          rows={5}
          required
          minLength={10}
          maxLength={LIMITS.report}
          className="field resize-y"
          placeholder="Be specific — which meal, which counter, what went wrong."
        />
      </div>

      {state?.error && (
        <p className="flex items-start gap-2 rounded-2xl bg-danger-soft px-3.5 py-3 text-sm font-semibold text-danger">
          <Icon name="alert" size={16} className="mt-0.5 shrink-0" />
          {state.error}
        </p>
      )}

      {state?.ok && (
        <p className="flex items-start gap-2 rounded-2xl bg-leaf-100 px-3.5 py-3 text-sm font-semibold text-leaf-700">
          <Icon name="check" size={16} className="mt-0.5 shrink-0" />
          Report received. It is now in the secretary&apos;s inbox.
        </p>
      )}

      <Submit />
    </form>
  );
}
