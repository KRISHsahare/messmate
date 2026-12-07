"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/icons";
import { navItemsFor } from "@/components/nav-items";
import type { Role } from "@/lib/types";

export function BottomNav({ role }: { role: Role }) {
  const pathname = usePathname();
  const items = navItemsFor(role).slice(0, 4);

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-cream-300/80 bg-cream-50/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      aria-label="Primary"
    >
      <ul className="mx-auto flex max-w-md items-stretch justify-between px-2 py-1.5">
        {items.map((item) => {
          const active =
            item.href === "/admin"
              ? pathname === "/admin"
              : item.href === "/menu"
                ? pathname === "/menu"
                : pathname === item.href || pathname.startsWith(`${item.href}/`);

          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-2xl px-1 text-[11px] font-bold transition ${
                  active
                    ? "bg-brand-100 text-brand-700"
                    : "text-cocoa-400 hover:text-cocoa-700"
                }`}
              >
                <Icon name={item.icon} size={20} />
                {item.short ?? item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
