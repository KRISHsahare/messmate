"use client";

import { useActionState } from "react";
import { Icon } from "@/components/icons";
import { signupAction, type AuthState } from "@/app/actions/auth";

export function SignupForm({
  messes,
}: {
  messes: { id: string; name: string; location: string }[];
}) {
  const [state, formAction, pending] = useActionState<AuthState, FormData>(
    signupAction,
    null,
  );

  return (
    <form action={formAction} className="space-y-4">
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
        <label className="label" htmlFor="name">
          Full name
        </label>
        <input
          id="name"
          name="name"
          required
          autoComplete="name"
          className="field"
          placeholder="Aarav Sharma"
          defaultValue={state?.name ?? ""}
        />
      </div>

      <div>
        <label className="label" htmlFor="email">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          className="field"
          placeholder="you@hostel.edu"
          defaultValue={state?.email ?? ""}
        />
      </div>

      <div>
        <label className="label" htmlFor="password">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          className="field"
          placeholder="At least 8 characters"
        />
      </div>

      <div>
        <label className="label" htmlFor="mess_id">
          Your mess
        </label>
        <select id="mess_id" name="mess_id" className="field" required>
          {messes.map((mess) => (
            <option key={mess.id} value={mess.id}>
              {mess.name} — {mess.location}
            </option>
          ))}
        </select>
      </div>

      <button type="submit" className="btn btn-primary w-full" disabled={pending}>
        {pending ? "Creating account…" : "Create account"}
        {!pending && <Icon name="arrowRight" size={18} />}
      </button>

      <p className="text-center text-xs text-cocoa-400">
        Your password is stored as a salted scrypt hash. It is never shown to
        anyone, including the mess secretary.
      </p>
    </form>
  );
}
