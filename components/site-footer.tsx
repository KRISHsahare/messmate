import Link from "next/link";
import { Logo } from "@/components/logo";

export function SiteFooter() {
  return (
    <footer className="border-t border-cream-300/70 bg-cream-50">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div>
          <Logo />
          <p className="mt-3 max-w-sm text-sm text-cocoa-500">
            A mess companion for hostel students and the secretaries who run
            them. Menus, ratings, feedback and reports in one place.
          </p>
        </div>

        <nav className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-bold text-cocoa-500">
          <Link href="/messes" className="hover:text-cocoa-900">
            Mess directory
          </Link>
          <Link href="/login" className="hover:text-cocoa-900">
            Sign in
          </Link>
          <Link href="/signup" className="hover:text-cocoa-900">
            Create account
          </Link>
        </nav>
      </div>
      <div className="border-t border-cream-200 px-4 py-4 text-center text-xs text-cocoa-400">
        © {new Date().getFullYear()} MESS MATE · Demo data for four Pune messes
      </div>
    </footer>
  );
}
