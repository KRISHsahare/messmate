import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BowlMark } from "@/components/logo";
import { getSessionUser, homeForRole } from "@/lib/auth";
import { allMesses } from "@/lib/queries";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "Create your account" };

export default async function SignupPage() {
  const user = await getSessionUser();
  if (user) redirect(homeForRole(user.role));

  const messes = (await allMesses()).map((mess) => ({
    id: mess.id,
    name: mess.name,
    location: mess.location,
  }));

  return (
    <div className="bg-warm-wash flex min-h-screen flex-col items-center px-4 py-10 sm:px-8">
      <Link href="/" className="flex items-center gap-3">
        <BowlMark size={40} />
        <span className="font-display text-xl font-extrabold tracking-tight">
          MESS <span className="text-brand-600">MATE</span>
        </span>
      </Link>

      <div className="mt-8 w-full max-w-lg">
        <h1 className="font-display text-3xl font-extrabold">
          Join your mess board
        </h1>
        <p className="mt-1.5 text-sm text-cocoa-500">
          Pick the mess you eat at. You can rate meals, leave feedback and file
          reports right away.
        </p>

        <div className="card mt-6 p-5 sm:p-7">
          <SignupForm messes={messes} />
        </div>

        <p className="mt-5 text-center text-sm text-cocoa-500">
          Already have an account?{" "}
          <Link href="/login" className="font-bold text-brand-700 underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
