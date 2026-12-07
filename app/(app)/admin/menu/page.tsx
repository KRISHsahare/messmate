import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { requireAdmin } from "@/lib/auth";
import {
  MEAL_LABEL,
  MEAL_ORDER,
  addDays,
  formatDate,
  formatDateTime,
  isValidISODate,
  relativeDateLabel,
  todayISO,
} from "@/lib/meals";
import { weekWindow } from "@/lib/metrics";
import { deletedMenus, menuFor, messById } from "@/lib/queries";
import { isMealType } from "@/lib/validation";
import { deleteMenu, restoreMenu } from "../actions";
import { CopyWeekForm } from "./copy-week";
import { MenuEditor } from "./menu-editor";
import { PriceForm } from "./price-form";

export const metadata: Metadata = { title: "Menu manager" };

export default async function AdminMenuPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; meal?: string }>;
}) {
  const user = await requireAdmin();
  const params = await searchParams;
  const today = todayISO();

  const date =
    typeof params.date === "string" && isValidISODate(params.date)
      ? params.date
      : today;
  const meal =
    typeof params.meal === "string" && isMealType(params.meal)
      ? params.meal
      : "lunch";

  const mess = await messById(user.mess_id);
  const existing = await menuFor(user.mess_id, date, meal);
  const hidden = await deletedMenus(user.mess_id);

  const schedule = Array.from({ length: 9 }, (_, index) =>
    addDays(today, index - 1),
  );

  // One query per day and meal up front: the board below is a plain render.
  const scheduleMenus = new Map<
    string,
    { id: string; items: string[] } | null
  >();
  for (const day of schedule) {
    for (const mealType of MEAL_ORDER) {
      scheduleMenus.set(
        `${day}|${mealType}`,
        await menuFor(user.mess_id, day, mealType),
      );
    }
  }

  // Planning happens a week ahead: fill next week from the menus of this one.
  const weekStart = addDays(weekWindow(today)[0], 7);

  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-600">
        Menu manager
      </p>
      <h1 className="mt-1.5 font-display text-3xl font-extrabold">
        Publish what&apos;s on the plate
      </h1>
      <p className="mt-1.5 max-w-2xl text-sm text-cocoa-500">
        Any date, any meal. Changes appear on the student menu and the public
        directory immediately.
      </p>

      <div className="mt-5 grid gap-5 lg:grid-cols-[0.85fr_1.15fr]">
        <div className="space-y-5">
          <section className="card h-fit p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-extrabold">
                {existing ? "Edit a meal" : "Add a meal"}
              </h2>
              <span className="chip bg-cream-200 text-cocoa-700">
                {relativeDateLabel(date, today)}
              </span>
            </div>
            <MenuEditor
              key={`${date}-${meal}-${existing?.items.join("|") ?? "empty"}`}
              date={date}
              meal={meal}
              items={existing?.items ?? []}
            />
          </section>

          <section className="card h-fit p-5 sm:p-6">
            <h2 className="font-display text-xl font-extrabold">Mess price</h2>
            <p className="mt-1 text-sm text-cocoa-500">
              Shown in the directory and on your mess page.
            </p>
            <PriceForm price={mess?.price_per_meal ?? 60} />
          </section>
        </div>

        <section>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl font-extrabold">
              The next 8 days
            </h2>
            <CopyWeekForm weekStart={weekStart} />
          </div>
          <p className="mt-1 text-xs text-cocoa-400">
            Copies this week&apos;s menus into next week, filling only meals that
            are not published — never overwriting a plan, never un-hiding one.
          </p>

          <div className="mt-3 space-y-3">
            {schedule.map((day) => (
              <div key={day} className="card p-4">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-extrabold text-cocoa-900">
                    {relativeDateLabel(day, today)}
                    <span className="ml-2 text-xs font-semibold text-cocoa-400">
                      {formatDate(day)}
                    </span>
                  </p>
                </div>

                <ul className="mt-2 divide-y divide-cream-200">
                  {MEAL_ORDER.map((mealType) => {
                    const menu = scheduleMenus.get(`${day}|${mealType}`) ?? null;
                    const isEditing = day === date && mealType === meal;

                    return (
                      <li
                        key={mealType}
                        className={`flex flex-wrap items-center gap-2 py-2 ${
                          isEditing ? "rounded-lg bg-brand-50 px-2" : ""
                        }`}
                      >
                        <span className="w-20 shrink-0 text-[11px] font-bold uppercase tracking-wide text-cocoa-400">
                          {MEAL_LABEL[mealType]}
                        </span>

                        <span className="min-w-0 flex-1 text-xs text-cocoa-700">
                          {menu ? (
                            menu.items.join(" · ")
                          ) : (
                            <span className="text-cocoa-300">
                              Not published
                            </span>
                          )}
                        </span>

                        <span className="flex items-center gap-1">
                          <Link
                            href={`/admin/menu?date=${day}&meal=${mealType}`}
                            className="grid size-9 place-items-center rounded-xl text-cocoa-500 transition hover:bg-cream-200 hover:text-cocoa-900"
                            aria-label={`Edit ${mealType} on ${day}`}
                          >
                            <Icon name="pencil" size={15} />
                          </Link>

                          {menu && (
                            <form action={deleteMenu}>
                              <input
                                type="hidden"
                                name="menu_id"
                                value={menu.id}
                              />
                              <button
                                type="submit"
                                className="grid size-9 place-items-center rounded-xl text-cocoa-400 transition hover:bg-danger-soft hover:text-danger"
                                aria-label={`Hide ${mealType} on ${day}`}
                                title="Hide this meal — ratings are kept"
                              >
                                <Icon name="trash" size={15} />
                              </button>
                            </form>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>

          {hidden.length > 0 && (
            <div className="mt-4 rounded-3xl border border-cream-300 bg-cream-50 p-4">
              <h3 className="flex items-center gap-2 text-sm font-extrabold">
                <Icon name="undo" size={15} />
                Hidden meals
              </h3>
              <p className="mt-0.5 text-xs text-cocoa-400">
                Hidden meals keep their ratings and comments. Bring one back if
                you hid it by mistake.
              </p>
              <ul className="mt-2 space-y-2">
                {hidden.map((row) => (
                  <li
                    key={row.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-cream-100 px-3 py-2"
                  >
                    <span className="text-xs font-semibold text-cocoa-700">
                      {relativeDateLabel(row.date, today)} ·{" "}
                      {MEAL_LABEL[row.mealType]} · {row.dishCount} dishes
                      <span className="ml-2 font-normal text-cocoa-400">
                        hidden {formatDateTime(row.deletedAt)}
                      </span>
                    </span>
                    <form action={restoreMenu}>
                      <input type="hidden" name="menu_id" value={row.id} />
                      <button
                        type="submit"
                        className="btn btn-secondary h-8 px-3 text-xs"
                      >
                        Restore
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="mt-3 text-xs text-cocoa-400">
            Hiding a meal removes it from the student menu but keeps its ratings
            and comments for your records.
          </p>
        </section>
      </div>
    </div>
  );
}
