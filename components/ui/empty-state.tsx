import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/icons";

export function EmptyState({
  icon = "sparkles",
  title,
  description,
  action,
}: {
  icon?: IconName;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-cream-300 bg-cream-50/70 px-6 py-10 text-center">
      <span className="grid size-12 place-items-center rounded-2xl bg-brand-50 text-brand-600">
        <Icon name={icon} size={22} />
      </span>
      <h3 className="text-lg font-bold text-cocoa-900">{title}</h3>
      <p className="max-w-md text-sm text-cocoa-500">{description}</p>
      {action}
    </div>
  );
}
