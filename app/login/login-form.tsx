"use client";

import { useActionState, useState } from "react";
import { Icon } from "@/components/icons";
import { loginAction, type AuthState } from "@/app/actions/auth";

const DEMOS = [
  { label: "Student", email: "aarav@messmate.test", password: "Messmate@123" },
  { label: "Admin", email: "admin@messmate.test", password: "Messmate@123" },
];

/**
 * The demo fill-in buttons only render outside production: a deployed instance
 * either has no seeded accounts or has ones with generated passwords, so
 * offering "use admin account" there would be wrong and leak a fixed password.
 */
export function LoginForm({
  next,
  showDemo,
}: {
  next: string | null;
  showDemo: boolean;
}) {
  const [state, formAction, pending] = useActionState<AuthState, FormData>(
    loginAction,
    null,
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  return (
    <form action={formAction} className="space-y-4">
      {next && <input type="hidden" name="next" value={next} />}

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
        <label className="label" htmlFor="email">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          className="field"
          placeholder="you@hostel.edu"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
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
          autoComplete="current-password"
          required
          className="field"
          placeholder="••••••••"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </div>

      <button type="submit" className="btn btn-primary w-full" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
        {!pending && <Icon name="arrowRight" size={18} />}
      </button>

      {showDemo && (
        <div className="rounded-2xl border border-cream-300 bg-cream-100/70 p-3">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-cocoa-400">
            Demo accounts
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {DEMOS.map((demo) => (
              <button
                key={demo.email}
                type="button"
                onClick={() => {
                  setEmail(demo.email);
                  setPassword(demo.password);
                }}
                className="chip min-h-9 bg-cream-50 text-cocoa-700 shadow-card transition hover:bg-brand-50 hover:text-brand-700"
              >
                Use {demo.label.toLowerCase()} account
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-cocoa-400">
            aarav@messmate.test · admin@messmate.test · password Messmate@123
          </p>
        </div>
      )}
    </form>
  );
}
