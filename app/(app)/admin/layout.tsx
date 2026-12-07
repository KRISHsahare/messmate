import { Icon } from "@/components/icons";
import { NavLinks } from "@/components/nav-links";
import { requireAdmin } from "@/lib/auth";
import { messById } from "@/lib/queries";

const ADMIN_TABS = [
  { href: "/admin", label: "Overview", icon: "chart" as const },
  { href: "/admin/menu", label: "Menu manager", icon: "menu" as const },
  { href: "/admin/feedback", label: "Feedback", icon: "message" as const },
  { href: "/admin/reports", label: "Reports", icon: "flag" as const },
  { href: "/admin/access", label: "Access", icon: "user" as const },
];

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireAdmin();
  const mess = await messById(user.mess_id);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-cocoa-900 text-brand-200">
            <Icon name="shield" size={20} />
          </span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-cocoa-400">
              Administrator console
            </p>
            <p className="font-display text-lg font-extrabold leading-tight">
              {mess?.name ?? "Your mess"}
            </p>
          </div>
        </div>
        <span className="chip bg-leaf-100 text-leaf-700">
          <Icon name="user" size={13} />
          {user.name}
        </span>
      </div>

      <nav
        className="mt-4 flex gap-1 overflow-x-auto rounded-full bg-cream-200/70 p-1"
        aria-label="Admin sections"
      >
        <NavLinks items={ADMIN_TABS} />
      </nav>

      <div className="mt-6">{children}</div>
    </div>
  );
}
