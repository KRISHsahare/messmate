import type { Metadata } from "next";
import { Icon } from "@/components/icons";
import { MessDirectory } from "@/components/messes/mess-directory";
import { getSessionUser } from "@/lib/auth";
import { messDirectory } from "@/lib/queries";

export const metadata: Metadata = {
  title: "Mess directory",
  description:
    "Compare hostel messes in Pune: price per meal, average student rating and today's menu.",
};

/** "Four kitchens, one honest scoreboard", counted from the directory itself. */
function headline(count: number): string {
  if (count === 0) return "One honest scoreboard, waiting for its first kitchen";

  const words = [
    "No",
    "One",
    "Two",
    "Three",
    "Four",
    "Five",
    "Six",
    "Seven",
    "Eight",
    "Nine",
    "Ten",
  ];
  const number = words[count] ?? String(count);

  return `${number} ${count === 1 ? "kitchen" : "kitchens"}, one honest scoreboard`;
}

export default async function MessesPage() {
  const [user, directory] = await Promise.all([
    getSessionUser(),
    messDirectory(),
  ]);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-20 pt-10 sm:px-6">
      <div className="max-w-2xl">
        <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.2em] text-brand-600">
          <Icon name="store" size={14} />
          Mess directory
        </p>
        <h1 className="mt-2 font-display text-3xl font-extrabold sm:text-4xl">
          {headline(directory.length)}
        </h1>
        <p className="mt-2 text-sm text-cocoa-500 sm:text-base">
          Price per meal, average rating over the last month and today&apos;s
          menu. Tick two or three messes to compare them side by side.
        </p>
      </div>

      <div className="mt-7">
        <MessDirectory
          messes={directory}
          currentMessId={user?.mess_id ?? null}
        />
      </div>
    </div>
  );
}
