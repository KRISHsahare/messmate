import type { Metadata } from "next";
import { Icon } from "@/components/icons";
import { requireAdmin } from "@/lib/auth";
import { accessAccounts } from "@/lib/queries";
import { LOGIN_FAILURE_WINDOW_MS, MAX_LOGIN_FAILURES } from "@/lib/throttle";
import { unlockAccount } from "../actions";
import { ResetPasswordForm } from "../reset-password";
import { AddStudentForm } from "./add-student";

export const metadata: Metadata = { title: "Access" };

export default async function AdminAccessPage() {
  const user = await requireAdmin();
  const accounts = await accessAccounts(user.mess_id);
  const students = accounts.filter((account) => account.role === "student");
  const locked = accounts.filter((account) => account.lockedForMs > 0);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-600">
            Access
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-extrabold">
            Who can sign in
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-cocoa-500">
            Sign-in is limited to {MAX_LOGIN_FAILURES} failed attempts per email
            every {LOGIN_FAILURE_WINDOW_MS / 60000} minutes. Clear a lockout,
            set a new password, or create an account for someone who never
            signed up.
          </p>
        </div>
        {locked.length > 0 && (
          <span className="chip bg-danger-soft px-3 py-2 text-danger">
            <Icon name="alert" size={14} />
            {locked.length} locked out
          </span>
        )}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
        <section className="card overflow-hidden">
          <h2 className="border-b border-cream-200 px-4 py-3 font-display text-lg font-extrabold">
            This mess
          </h2>
          <ul className="divide-y divide-cream-200">
            {accounts.map((account) => {
              const minutesLeft = Math.ceil(account.lockedForMs / 60000);

              return (
                <li
                  key={account.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-extrabold text-cocoa-900">
                      {account.name}
                      {account.role === "admin" && (
                        <span className="chip bg-brand-600 text-white">Admin</span>
                      )}
                    </p>
                    <p className="truncate text-xs text-cocoa-400">
                      {account.email}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`chip ${
                        account.lockedForMs > 0
                          ? "bg-danger-soft text-danger"
                          : account.failedAttempts > 0
                            ? "bg-cream-200 text-cocoa-700"
                            : "bg-leaf-100 text-leaf-700"
                      }`}
                    >
                      {account.lockedForMs > 0
                        ? `Locked · ${minutesLeft} min left`
                        : account.failedAttempts > 0
                          ? `${account.failedAttempts} failed attempt${
                              account.failedAttempts === 1 ? "" : "s"
                            }`
                          : "No failed sign-ins"}
                    </span>

                    {account.failedAttempts > 0 && (
                      <form action={unlockAccount}>
                        <input
                          type="hidden"
                          name="user_id"
                          value={account.id}
                        />
                        <button
                          type="submit"
                          className="btn btn-secondary h-9 px-3 text-xs"
                        >
                          <Icon name="undo" size={13} />
                          Unlock
                        </button>
                      </form>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="border-t border-cream-200 px-4 py-3 text-xs text-cocoa-400">
            A failed attempt count resets on a successful sign-in, or after{" "}
            {LOGIN_FAILURE_WINDOW_MS / 60000} quiet minutes.
          </p>
        </section>

        <div className="space-y-5">
          <section className="card h-fit p-5">
            <h2 className="font-display text-xl font-extrabold">
              Add a student
            </h2>
            <p className="mt-1 text-sm text-cocoa-500">
              Create an account and hand them the password — no signup needed.
            </p>
            <AddStudentForm />
          </section>

          <section className="card h-fit p-5">
            <h2 className="font-display text-xl font-extrabold">
              Reset a password
            </h2>
            <p className="mt-1 text-sm text-cocoa-500">
              Signs the student out everywhere and clears their lockout.
            </p>
            {students.length === 0 ? (
              <p className="mt-3 text-sm text-cocoa-400">
                No student accounts in this mess yet.
              </p>
            ) : (
              <ResetPasswordForm students={students} />
            )}
          </section>

          <section className="rounded-3xl border border-cream-300 bg-cream-50 p-5">
            <h2 className="flex items-center gap-2 font-display text-lg font-extrabold">
              <Icon name="shield" size={17} />
              Locked out yourself?
            </h2>
            <p className="mt-1 text-sm text-cocoa-500">
              If the only admin account is locked out or its password is lost,
              nobody can reach this page. Run this on the machine that hosts the
              app to restore access:
            </p>
            <pre className="mt-2 overflow-x-auto rounded-xl bg-cocoa-900 px-3 py-2 text-[11px] leading-relaxed text-cream-100">
              <code>{`npm run access -- --list
npm run access -- --email you@hostel.edu --unlock
npm run access -- --email you@hostel.edu --password 'new-password'`}</code>
            </pre>
          </section>
        </div>
      </div>
    </div>
  );
}
