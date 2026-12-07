import Link from "next/link";
import { Logo } from "@/components/logo";
import { NavLinks } from "@/components/nav-links";
import { navItemsFor } from "@/components/nav-items";
import { Icon } from "@/components/icons";
import { logoutAction } from "@/app/actions/auth";
import type { SessionUser } from "@/lib/auth";
import { homeForRole } from "@/lib/auth";
import { unreadNotificationCount } from "@/lib/queries";

export async function SiteHeader({
  user,
}: {
  user: SessionUser | null;
}) {
  const items = user ? navItemsFor(user.role) : [];
  const unread = user ? await unreadNotificationCount(user.id) : 0;

  return (
    <header className="sticky top-0 z-40 border-b border-cream-300/70 bg-cream-100/85 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-2 px-4 sm:px-6">
        <Logo compact />

        <nav className="ml-3 hidden items-center gap-1 md:flex" aria-label="Main">
          <NavLinks items={items} />
          {!user && (
            <Link
              href="/messes"
              className="flex h-10 items-center gap-2 rounded-full px-3.5 text-sm font-bold text-cocoa-500 transition hover:bg-cream-200 hover:text-cocoa-900"
            >
              <Icon name="store" size={17} />
              Mess directory
            </Link>
          )}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          {user ? (
            <>
              <Link
                href="/notifications"
                className="relative grid size-10 place-items-center rounded-xl text-cocoa-500 transition hover:bg-cream-200 hover:text-cocoa-900"
                aria-label={
                  unread > 0
                    ? `Notifications, ${unread} unread`
                    : "Notifications"
                }
              >
                <Icon name="bell" size={18} />
                {unread > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 grid h-[1.15rem] min-w-[1.15rem] place-items-center rounded-full bg-danger px-1 text-[10px] font-extrabold text-white">
                    {unread > 9 ? "9+" : unread}
                  </span>
                )}
              </Link>
              <Link
                href={homeForRole(user.role)}
                className="hidden items-center gap-2 rounded-full bg-cream-50 px-3 py-1.5 text-sm font-bold text-cocoa-700 shadow-card sm:flex"
              >
                <span className="grid size-6 place-items-center rounded-full bg-brand-100 text-brand-700">
                  <Icon name="user" size={14} />
                </span>
                <span className="max-w-[9rem] truncate">
                  {user.name.split(" ")[0]}
                </span>
                {user.role === "admin" && (
                  <span className="chip bg-brand-600 text-white">Admin</span>
                )}
              </Link>
              <form action={logoutAction}>
                <button
                  type="submit"
                  className="btn btn-ghost h-10 px-3 text-sm"
                  aria-label="Sign out"
                >
                  <Icon name="logout" size={17} />
                  <span className="hidden sm:inline">Sign out</span>
                </button>
              </form>
            </>
          ) : (
            <>
              <Link href="/login" className="btn btn-ghost h-10 px-3 text-sm">
                Sign in
              </Link>
              <Link
                href="/signup"
                className="btn btn-primary h-10 px-4 text-sm sm:h-11"
              >
                Join free
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
