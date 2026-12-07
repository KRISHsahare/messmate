"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/icons";
import type { NavItem } from "@/components/nav-items";

function isActive(pathname: string, href: string): boolean {
  if (href === "/admin") return pathname === "/admin";
  if (href === "/menu") return pathname === "/menu";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function NavLinks({ items }: { items: NavItem[] }) {
  const pathname = usePathname();

  return (
    <>
      {items.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`flex h-10 items-center gap-2 rounded-full px-3.5 text-sm font-bold transition ${
              active
                ? "bg-brand-100 text-brand-700"
                : "text-cocoa-500 hover:bg-cream-200 hover:text-cocoa-900"
            }`}
          >
            <Icon name={item.icon} size={17} />
            {item.label}
          </Link>
        );
      })}
    </>
  );
}
