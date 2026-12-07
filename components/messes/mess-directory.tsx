"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/icons";
import { MessCard } from "@/components/mess-card";
import { EmptyState } from "@/components/ui/empty-state";
import type { MessSummary } from "@/lib/queries";

type SortKey = "rating" | "price" | "name";

const SORTS: { key: SortKey; label: string }[] = [
  { key: "rating", label: "Top rated" },
  { key: "price", label: "Lowest price" },
  { key: "name", label: "A–Z" },
];

export function MessDirectory({
  messes,
  currentMessId,
}: {
  messes: MessSummary[];
  currentMessId: string | null;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("rating");
  const [selected, setSelected] = useState<string[]>([]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const rows = messes.filter((row) => {
      if (!needle) return true;
      const haystack =
        `${row.mess.name} ${row.mess.location} ${row.mess.tagline}`.toLowerCase();
      return haystack.includes(needle);
    });

    const copy = [...rows];
    if (sort === "price") {
      copy.sort((a, b) => a.mess.price_per_meal - b.mess.price_per_meal);
    } else if (sort === "name") {
      copy.sort((a, b) => a.mess.name.localeCompare(b.mess.name));
    } else {
      copy.sort(
        (a, b) =>
          (b.stats.averageStars ?? -1) - (a.stats.averageStars ?? -1) ||
          a.mess.name.localeCompare(b.mess.name),
      );
    }
    return copy;
  }, [messes, query, sort]);

  function toggle(id: string) {
    setSelected((current) => {
      if (current.includes(id)) return current.filter((value) => value !== id);
      if (current.length >= 3) return current;
      return [...current, id];
    });
  }

  function compare() {
    if (selected.length < 2) return;
    router.push(`/messes/compare?ids=${selected.join(",")}`);
  }

  return (
    <div>
      <div className="card flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Icon
            name="search"
            size={18}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-cocoa-400"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by mess name or area…"
            aria-label="Search messes"
            className="field pl-10"
          />
        </div>

        <div className="flex items-center gap-1 rounded-full bg-cream-100 p-1">
          {SORTS.map((option) => (
            <button
              key={option.key}
              type="button"
              onClick={() => setSort(option.key)}
              aria-pressed={sort === option.key}
              className={`h-10 flex-1 rounded-full px-3.5 text-xs font-bold transition sm:flex-none ${
                sort === option.key
                  ? "bg-cream-50 text-cocoa-900 shadow-card"
                  : "text-cocoa-500 hover:text-cocoa-900"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <p className="mt-4 text-sm text-cocoa-500" aria-live="polite">
        Showing <span className="font-bold text-cocoa-900">{visible.length}</span>{" "}
        of {messes.length} mess{messes.length === 1 ? "" : "es"}
        {selected.length > 0 && (
          <span className="text-cocoa-400">
            {" "}
            · {selected.length} selected for comparison
          </span>
        )}
      </p>

      {visible.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            icon="search"
            title="No mess matches that search"
            description="Try the area name instead — for example “Baner” or “Karve Nagar”."
          />
        </div>
      ) : (
        <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((summary) => {
            const isSelected = selected.includes(summary.mess.id);
            const full = selected.length >= 3 && !isSelected;

            return (
              <MessCard
                key={summary.mess.id}
                summary={summary}
                highlight={summary.mess.id === currentMessId}
                footer={
                  <button
                    type="button"
                    onClick={() => toggle(summary.mess.id)}
                    disabled={full}
                    aria-pressed={isSelected}
                    className={`chip min-h-9 border px-3 transition ${
                      isSelected
                        ? "border-brand-500 bg-brand-500 text-white"
                        : "border-cream-300 bg-cream-50 text-cocoa-500 hover:border-brand-300 hover:text-brand-700"
                    } ${full ? "cursor-not-allowed opacity-40" : ""}`}
                  >
                    <Icon name={isSelected ? "check" : "plus"} size={14} />
                    {isSelected ? "Added" : "Compare"}
                  </button>
                }
              />
            );
          })}
        </div>
      )}

      {selected.length > 0 && (
        <div className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4">
          <div className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-full border border-cream-300 bg-cream-50 px-4 py-2.5 shadow-warm">
            <span className="text-sm font-bold text-cocoa-700">
              {selected.length}/3 selected
            </span>
            <button
              type="button"
              onClick={() => setSelected([])}
              className="text-xs font-bold text-cocoa-400 hover:text-cocoa-700"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={compare}
              disabled={selected.length < 2}
              className="btn btn-primary ml-auto h-11 px-5 text-sm"
            >
              Compare
              <Icon name="arrowRight" size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
