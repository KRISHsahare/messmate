"use client";

import { useActionState, useEffect } from "react";
import { useFormStatus } from "react-dom";
import { useToast } from "@/components/ui/toast";
import { LIMITS } from "@/lib/validation";
import { resetStudentPassword, type AdminState } from "./actions";

function Submit() {
  const { pending } = useFormStatus();

  return (
    <button type="submit" className="btn btn-secondary w-full" disabled={pending}>
      {pending ? "Resetting…" : "Reset password"}
    </button>
  );
}

export function ResetPasswordForm({
  students,
}: {
  students: { id: string; name: string; email: string }[];
}) {
  const [state, formAction] = useActionState<AdminState, FormData>(
    resetStudentPassword,
    null,
  );
  const toast = useToast();

  useEffect(() => {
    if (state?.ok) toast.show(state.message ?? "Password reset.", "success");
    if (state?.error) toast.show(state.error, "error");
  }, [state, toast]);

  return (
    <form action={formAction} className="mt-3 space-y-3">
      <div>
        <label className="label" htmlFor="reset-user">
          Student
        </label>
        <select id="reset-user" name="user_id" className="field" required>
          {students.map((student) => (
            <option key={student.id} value={student.id}>
              {student.name} — {student.email}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="reset-password">
          New password
        </label>
        <input
          id="reset-password"
          name="password"
          type="password"
          minLength={LIMITS.password}
          required
          className="field"
          placeholder={`At least ${LIMITS.password} characters`}
        />
      </div>
      <Submit />
      <p className="text-xs text-cocoa-400">
        Signs them out everywhere and clears any sign-in lockout.
      </p>
    </form>
  );
}
