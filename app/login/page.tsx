import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BowlMark } from "@/components/logo";
import { Icon } from "@/components/icons";
import { getSessionUser, homeForRole } from "@/lib/auth";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

const POINTS = [
  { icon: "menu" as const, text: "Today's menu, yesterday's ratings" },
  { icon: "message" as const, text: "Feedback the secretary actually reads" },
  { icon: "store" as const, text: "Compare every mess in your area" },
];

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const user = await getSessionUser();
  if (user) redirect(homeForRole(user.role));

  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : null;

  return (
    <div className="bg-warm-wash grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden overflow-hidden bg-cocoa-900 px-12 py-14 text-cream-100 lg:flex lg:flex-col lg:justify-between">
        <div
          className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-brand-600/30 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-32 -left-16 size-96 rounded-full bg-leaf-700/25 blur-3xl"
          aria-hidden="true"
        />

        <Link href="/" className="relative flex items-center gap-3">
          <BowlMark size={44} />
          <span className="font-display text-2xl font-extrabold tracking-tight">
            MESS <span className="text-brand-400">MATE</span>
          </span>
        </Link>

        <div className="relative max-w-md">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-brand-200">
            Hostel mess companion
          </p>
          <h2 className="mt-4 font-display text-4xl leading-tight font-extrabold text-cream-50">
            The kitchen improves when somebody writes it down.
          </h2>
          <p className="mt-4 text-cream-200/80">
            Rate the meal you just ate, tell the secretary what went wrong, and
            see how your mess compares with the one down the road.
          </p>

          <ul className="mt-8 space-y-3">
            {POINTS.map((point) => (
              <li key={point.text} className="flex items-center gap-3 text-sm">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-cream-100/10 text-brand-200">
                  <Icon name={point.icon} size={18} />
                </span>
                {point.text}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-cream-200/50">
          Four messes · 30 days of menus · one honest rating
        </p>
      </section>

      <section className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center justify-between lg:hidden">
            <Link href="/" className="flex items-center gap-2.5">
              <BowlMark size={38} />
              <span className="font-display text-xl font-extrabold">
                MESS <span className="text-brand-600">MATE</span>
              </span>
            </Link>
            <Link href="/messes" className="text-sm font-bold text-cocoa-500">
              Browse messes
            </Link>
          </div>

          <h1 className="font-display text-3xl font-extrabold text-cocoa-900">
            Welcome back
          </h1>
          <p className="mt-1.5 text-sm text-cocoa-500">
            Sign in to rate today&apos;s meals and follow your reports.
          </p>

          <div className="card mt-6 p-5 sm:p-6">
            <LoginForm
              next={next}
              showDemo={process.env.NODE_ENV !== "production"}
            />
          </div>

          <p className="mt-5 text-center text-sm text-cocoa-500">
            New here?{" "}
            <Link href="/signup" className="font-bold text-brand-700 underline">
              Create a student account
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
}
