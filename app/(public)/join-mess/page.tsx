import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Icon } from "@/components/icons";
import { BowlMark } from "@/components/logo";
import { getSessionUser, homeForRole } from "@/lib/auth";
import { allMesses } from "@/lib/queries";
import { joinMessAction } from "./actions";
import { CreateMessForm } from "./create-mess-form";

export const metadata: Metadata = { title: "Pick your mess" };

export default async function JoinMessPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.mess_id) redirect(homeForRole(user.role));

  const messes = await allMesses();

  return (
    <div className="bg-warm-wash flex min-h-screen flex-col items-center px-4 py-10 sm:px-8">
      <Link href="/" className="flex items-center gap-3">
        <BowlMark size={40} />
        <span className="font-display text-xl font-extrabold tracking-tight">
          MESS <span className="text-brand-600">MATE</span>
        </span>
      </Link>

      <div className="mt-8 w-full max-w-lg">
        <h1 className="font-display text-3xl font-extrabold">Pick your mess</h1>
        <p className="mt-1.5 text-sm text-cocoa-500">
          Hi {user.name.split(" ")[0]} — choose the mess you eat at. You can rate
          meals, leave feedback and file reports there.
        </p>

        {messes.length === 0 ? (
          <div className="card mt-6 p-5 sm:p-7">
            <p className="text-sm font-semibold text-cocoa-700">
              There are no messes on this board yet.
            </p>
            <p className="mt-1 text-sm text-cocoa-500">
              Set yours up below and you will run it: publish menus, read
              feedback and answer reports.
            </p>
            <div className="mt-4">
              <CreateMessForm />
            </div>
          </div>
        ) : (
          <>
            <ul className="mt-6 space-y-3">
              {messes.map((mess) => (
                <li key={mess.id}>
                  <form
                    action={joinMessAction}
                    className="card flex flex-wrap items-center justify-between gap-3 p-4"
                  >
                    <input type="hidden" name="mess_id" value={mess.id} />
                    <div className="min-w-0">
                      <p className="font-display text-lg font-extrabold">
                        {mess.name}
                      </p>
                      <p className="text-sm text-cocoa-500">
                        {mess.location} · ₹{mess.price_per_meal} per meal
                      </p>
                    </div>
                    <button
                      type="submit"
                      className="btn btn-primary h-11 px-5 text-sm"
                    >
                      Join
                      <Icon name="arrowRight" size={16} />
                    </button>
                  </form>
                </li>
              ))}
            </ul>

            <div className="card mt-4 p-5">
              <h2 className="font-display text-lg font-extrabold">
                Your mess isn&apos;t listed?
              </h2>
              <p className="mt-1 text-sm text-cocoa-500">
                Set it up here. You become its secretary, so you can publish
                menus and answer reports.
              </p>
              <div className="mt-4">
                <CreateMessForm />
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
