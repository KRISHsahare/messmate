import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { MessCard } from "@/components/mess-card";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Stars } from "@/components/ui/stars";
import { getSessionUser, homeForRole } from "@/lib/auth";
import { MEAL_LABEL } from "@/lib/meals";
import { messDirectory } from "@/lib/queries";

const STUDENT_POINTS = [
  "See yesterday, today and tomorrow's menu at a glance",
  "Rate each meal in one tap — one rating per meal, editable",
  "Leave a 500-character comment the secretary will actually read",
  "File a hygiene, timing or staff report and follow its status",
];

const ADMIN_POINTS = [
  "Average rating for today, this week and this month",
  "30-day rating trend per meal, plus breakfast vs lunch vs dinner",
  "Every comment with student name, meal, date and stars",
  "Meals under 2.5 stars flagged automatically as needing attention",
];

export default async function HomePage() {
  const user = await getSessionUser();
  const directory = await messDirectory();

  const totalRatings = directory.reduce(
    (sum, row) => sum + row.stats.ratingCount,
    0,
  );
  const totalMeals = directory.reduce(
    (sum, row) => sum + row.stats.mealCount,
    0,
  );
  const weightedSum = directory.reduce(
    (sum, row) => sum + (row.stats.averageStars ?? 0) * row.stats.ratingCount,
    0,
  );
  const overall = totalRatings === 0 ? null : weightedSum / totalRatings;
  const featured = directory.slice(0, 3);
  const busiest = directory[0];

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader user={user} />

      <main className="flex-1">
        <section className="bg-warm-wash">
          <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 pb-16 pt-10 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:pb-24 lg:pt-16">
            <div>
              <span className="chip bg-cream-50 text-cocoa-700 shadow-card">
                <Icon name="sparkles" size={14} className="text-brand-600" />
                {directory.length} mess{directory.length === 1 ? "" : "es"} ·{" "}
                {totalMeals} meals on the board
              </span>

              <h1 className="mt-5 font-display text-4xl font-extrabold leading-[1.05] text-cocoa-900 sm:text-5xl lg:text-6xl">
                Never queue for a{" "}
                <span className="text-brand-600">surprise</span> again.
              </h1>

              <p className="mt-4 max-w-xl text-base leading-relaxed text-cocoa-500 sm:text-lg">
                MESS MATE shows your hostel mess menu before you leave the room,
                turns every meal into an honest rating, and puts the numbers in
                front of the person who runs the kitchen.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                {user ? (
                  <Link href={homeForRole(user.role)} className="btn btn-primary h-14 px-7">
                    {user.role === "admin" ? "Open admin console" : "Rate today's meal"}
                    <Icon name="arrowRight" size={18} />
                  </Link>
                ) : (
                  <Link href="/signup" className="btn btn-primary h-14 px-7">
                    Join your mess board
                    <Icon name="arrowRight" size={18} />
                  </Link>
                )}
                <Link href="/messes" className="btn btn-secondary h-14 px-6">
                  <Icon name="store" size={18} />
                  Compare messes
                </Link>
              </div>

              <dl className="mt-9 flex flex-wrap gap-x-8 gap-y-4">
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-[0.16em] text-cocoa-400">
                    Mess average
                  </dt>
                  <dd className="mt-1 flex items-center gap-2">
                    <Stars value={overall} size={17} />
                    <span className="font-display text-xl font-extrabold">
                      {overall === null ? "—" : overall.toFixed(1)}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-[0.16em] text-cocoa-400">
                    Student ratings
                  </dt>
                  <dd className="font-display text-xl font-extrabold">
                    {totalRatings.toLocaleString("en-IN")}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-[0.16em] text-cocoa-400">
                    Menus published
                  </dt>
                  <dd className="font-display text-xl font-extrabold">
                    {totalMeals.toLocaleString("en-IN")}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="relative">
              <div className="overflow-hidden rounded-[2rem] border border-cream-300 bg-cream-50 shadow-warm">
                <Image
                  src="/images/hero-thali.jpg"
                  alt="A steel thali with roti, dal, rice, sabzi and chai"
                  width={1024}
                  height={768}
                  priority
                  className="h-64 w-full object-cover sm:h-80 lg:h-[26rem]"
                />
              </div>

              {busiest && (
                <div className="card absolute -bottom-6 left-4 right-4 flex items-center gap-3 p-4 sm:left-6 sm:right-auto sm:w-80">
                  <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-100 text-brand-700">
                    <Icon name="menu" size={20} />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-extrabold text-cocoa-900">
                      {busiest.mess.name}
                    </p>
                    <p className="flex items-center gap-1.5 text-xs text-cocoa-500">
                      <Stars value={busiest.stats.averageStars} size={12} />
                      {busiest.stats.averageStars?.toFixed(1) ?? "—"}
                      <span className="text-cocoa-300">·</span>
                      Top rated today
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-600">
                The directory
              </p>
              <h2 className="mt-2 font-display text-3xl font-extrabold">
                What the neighbours are eating
              </h2>
              <p className="mt-1.5 max-w-xl text-sm text-cocoa-500">
                Price, average rating and today&apos;s menu for every mess on the
                board. Add two or three to see them side by side.
              </p>
            </div>
            <Link
              href="/messes"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-brand-700"
            >
              All {directory.length} messes
              <Icon name="arrowRight" size={15} />
            </Link>
          </div>

          <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((summary) => (
              <MessCard key={summary.mess.id} summary={summary} />
            ))}
          </div>
        </section>

        <section className="border-y border-cream-300/70 bg-cream-50">
          <div className="mx-auto grid w-full max-w-6xl gap-5 px-4 py-16 sm:px-6 md:grid-cols-2">
            <article className="rounded-3xl border border-cream-300 bg-cream-100 p-6 sm:p-8">
              <span className="chip bg-brand-100 text-brand-700">
                <Icon name="user" size={14} />
                For students
              </span>
              <h3 className="mt-4 font-display text-2xl font-extrabold">
                Eat, rate, be heard
              </h3>
              <ul className="mt-4 space-y-2.5">
                {STUDENT_POINTS.map((point) => (
                  <li key={point} className="flex gap-2.5 text-sm text-cocoa-700">
                    <Icon name="check" size={17} className="mt-0.5 shrink-0 text-leaf-700" />
                    {point}
                  </li>
                ))}
              </ul>
              <Link
                href={user ? homeForRole(user.role) : "/signup"}
                className="mt-6 inline-flex items-center gap-1.5 text-sm font-bold text-brand-700"
              >
                {user ? "Go to your dashboard" : "Create your account"}
                <Icon name="arrowRight" size={15} />
              </Link>
            </article>

            <article className="rounded-3xl border border-cocoa-900/10 bg-cocoa-900 p-6 text-cream-100 sm:p-8">
              <span className="chip bg-cream-100/10 text-brand-200">
                <Icon name="shield" size={14} />
                For the mess secretary
              </span>
              <h3 className="mt-4 font-display text-2xl font-extrabold text-cream-50">
                One console, every complaint
              </h3>
              <ul className="mt-4 space-y-2.5">
                {ADMIN_POINTS.map((point) => (
                  <li key={point} className="flex gap-2.5 text-sm text-cream-200/85">
                    <Icon name="check" size={17} className="mt-0.5 shrink-0 text-brand-200" />
                    {point}
                  </li>
                ))}
              </ul>
              <Link
                href="/login"
                className="mt-6 inline-flex items-center gap-1.5 text-sm font-bold text-brand-200"
              >
                Sign in as an administrator
                <Icon name="arrowRight" size={15} />
              </Link>
            </article>
          </div>
        </section>

        <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-600">
            How it works
          </p>
          <h2 className="mt-2 font-display text-3xl font-extrabold">
            Three taps between the plate and the plan
          </h2>

          <ol className="mt-8 grid gap-5 md:grid-cols-3">
            {[
              {
                step: "01",
                title: "The secretary publishes",
                body: "Menus go up for any date and meal type, so the board is never out of date.",
                meal: "breakfast" as const,
              },
              {
                step: "02",
                title: "Students rate the meal",
                body: "One to five stars plus an optional comment, tied to that exact meal.",
                meal: "lunch" as const,
              },
              {
                step: "03",
                title: "The numbers surface",
                body: "Weak meals get flagged, reports land in the inbox, and next week's menu gets better.",
                meal: "dinner" as const,
              },
            ].map((item) => (
              <li key={item.step} className="card p-6">
                <div className="flex items-center justify-between">
                  <span className="font-display text-3xl font-extrabold text-brand-200">
                    {item.step}
                  </span>
                  <span className="chip bg-cream-200 text-cocoa-700">
                    {MEAL_LABEL[item.meal]}
                  </span>
                </div>
                <h3 className="mt-4 text-lg font-extrabold">{item.title}</h3>
                <p className="mt-1.5 text-sm text-cocoa-500">{item.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mx-auto w-full max-w-6xl px-4 pb-20 sm:px-6">
          <div className="relative overflow-hidden rounded-[2rem] bg-brand-600 px-6 py-12 text-center text-cream-50 sm:px-12">
            <span
              className="pointer-events-none absolute -left-16 -top-20 size-64 rounded-full bg-cream-50/15 blur-2xl"
              aria-hidden="true"
            />
            <h2 className="relative font-display text-3xl font-extrabold sm:text-4xl">
              Your mess, measured honestly.
            </h2>
            <p className="relative mx-auto mt-3 max-w-xl text-brand-50/90">
              Students keep the kitchen accountable. Secretaries get a month of
              evidence instead of a corridor complaint.
            </p>
            <div className="relative mt-7 flex flex-wrap justify-center gap-3">
              <Link
                href={user ? homeForRole(user.role) : "/signup"}
                className="btn h-14 bg-cream-50 px-7 text-brand-700 hover:bg-cream-100"
              >
                {user ? "Open my dashboard" : "Get started — it's free"}
              </Link>
              <Link
                href="/messes"
                className="btn h-14 border border-cream-50/40 px-6 text-cream-50 hover:bg-brand-700"
              >
                Browse the directory
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
