import type { IconName } from "@/components/icons";
import type { Role } from "@/lib/types";

export type NavItem = {
  href: string;
  label: string;
  icon: IconName;
  short?: string;
};

export function navItemsFor(role: Role): NavItem[] {
  if (role === "admin") {
    return [
      { href: "/admin", label: "Dashboard", icon: "chart", short: "Home" },
      { href: "/admin/menu", label: "Menu manager", icon: "menu", short: "Menu" },
      {
        href: "/admin/feedback",
        label: "Feedback",
        icon: "message",
        short: "Feedback",
      },
      { href: "/admin/reports", label: "Reports", icon: "flag", short: "Reports" },
      { href: "/messes", label: "Mess directory", icon: "store", short: "Messes" },
    ];
  }

  return [
    { href: "/menu", label: "Today's menu", icon: "menu", short: "Menu" },
    {
      href: "/my-feedback",
      label: "My feedback",
      icon: "message",
      short: "Feedback",
    },
    { href: "/report", label: "Report a problem", icon: "flag", short: "Report" },
    { href: "/messes", label: "Mess directory", icon: "store", short: "Messes" },
  ];
}
