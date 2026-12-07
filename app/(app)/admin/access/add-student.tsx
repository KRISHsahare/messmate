"use client";

import { useActionState, useEffect } from "react";
import { useFormStatus } from "react-dom";
import { useToast } from "@/components/ui/toast";
import { LIMITS } from "@/lib/validation";
import { createStudentAccount, type AdminState } from "../actions";

function Submit() {
  const { pending } = useFormStatus();

  return (
    <button type="submit" className="btn btn-primary w-full" disabled={pending}>
      {pending ? "Creating…" : "Create access"}
    </button>
  );
}

export function AddStudentForm() {
  const [state, formAction] = useActionState<AdminState, FormData>(
    createStudentAccount,
    null,
  );
  const toast = useToast();

  useEffect(() => {
    if (state?.ok) toast.show(state.message ?? "Access created.", "success");
    if (state?.error) toast.show(state.error, "error");
  }, [state, toast]);

  return (
    <form action={formAction} className="mt-3 space-y-3">
      <div>
        <label className="label" htmlFor="access-name">
          Full name
        </label>
        <input
          id="access-name"
          name="name"
          required
          minLength={2}
          className="field"
          placeholder="Student's name"
        />
      </div>
      <div>
        <label className="label" htmlFor="access-email">
          Email
        </label>
        <input
          id="access-email"
          name="email"
          type="email"
          required
          className="field"
          placeholder="student@hostel.edu"
        />
      </div>
      <div>
        <label className="label" htmlFor="access-password">
          Temporary password
        </label>
        <input
          id="access-password"
          name="password"
          type="password"
          required
          minLength={LIMITS.password}
          className="field"
          placeholder={`At least ${LIMITS.password} characters`}
        />
      </div>
      <Submit />
      <p className="text-xs text-cocoa-400">
        They join this mess immediately. Ask them to change it after signing in.
      </p>
    </form>
  );
}
