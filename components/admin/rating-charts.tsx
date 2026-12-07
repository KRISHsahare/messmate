"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { MealComparison, TrendPoint } from "@/lib/metrics";

const MEAL_COLORS = {
  breakfast: "#f4b740",
  lunch: "#f97316",
  dinner: "#5a4030",
} as const;

function formatStars(value: unknown): string {
  const numeric = typeof value === "number" ? value : Number(value);
  return Number.isFinite(numeric) ? `${numeric.toFixed(2)} ★` : "—";
}

export function RatingCharts({
  trend,
  comparison,
}: {
  trend: TrendPoint[];
  comparison: MealComparison[];
}) {
  const barData = comparison.map((row) => ({
    label: row.label,
    average: row.averageStars === null ? 0 : Number(row.averageStars.toFixed(2)),
    ratings: row.ratingCount,
  }));

  return (
    <div className="grid gap-5 xl:grid-cols-[1.35fr_1fr]">
      <section className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-extrabold">
              Rating trend, last 30 days
            </h2>
            <p className="mt-1 text-sm text-cocoa-500">
              Daily average per meal. Gaps are days with no ratings.
            </p>
          </div>
          <span className="chip bg-cream-200 text-cocoa-700">1–5 stars</span>
        </div>

        <div className="mt-4 h-64 w-full sm:h-72">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trend} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid stroke="#f7e3c6" strokeDasharray="3 4" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: "#a08a79" }}
                tickLine={false}
                axisLine={{ stroke: "#f7e3c6" }}
                interval="preserveStartEnd"
                minTickGap={24}
              />
              <YAxis
                domain={[1, 5]}
                ticks={[1, 2, 3, 4, 5]}
                tick={{ fontSize: 11, fill: "#a08a79" }}
                tickLine={false}
                axisLine={false}
                width={40}
              />
              <Tooltip
                formatter={(value) => [formatStars(value), "Average"]}
                labelFormatter={(label) => `Day ${label}`}
                contentStyle={{
                  borderRadius: 14,
                  border: "1px solid #f7e3c6",
                  fontSize: 12,
                  boxShadow: "0 18px 40px -22px rgba(194,65,12,.45)",
                }}
              />
              <Legend
                iconType="circle"
                iconSize={8}
                wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
              />
              <Line
                type="monotone"
                dataKey="breakfast"
                name="Breakfast"
                stroke={MEAL_COLORS.breakfast}
                strokeWidth={2.4}
                dot={false}
                connectNulls
                activeDot={{ r: 4 }}
              />
              <Line
                type="monotone"
                dataKey="lunch"
                name="Lunch"
                stroke={MEAL_COLORS.lunch}
                strokeWidth={2.4}
                dot={false}
                connectNulls
                activeDot={{ r: 4 }}
              />
              <Line
                type="monotone"
                dataKey="dinner"
                name="Dinner"
                stroke={MEAL_COLORS.dinner}
                strokeWidth={2.4}
                dot={false}
                connectNulls
                activeDot={{ r: 4 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-extrabold">
              Breakfast vs lunch vs dinner
            </h2>
            <p className="mt-1 text-sm text-cocoa-500">
              Weighted average of the last 30 days.
            </p>
          </div>
        </div>

        <div className="mt-4 h-64 w-full sm:h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={barData}
              margin={{ top: 6, right: 8, left: -18, bottom: 0 }}
            >
              <CartesianGrid stroke="#f7e3c6" strokeDasharray="3 4" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 12, fill: "#806a58" }}
                tickLine={false}
                axisLine={{ stroke: "#f7e3c6" }}
              />
              <YAxis
                domain={[0, 5]}
                ticks={[0, 1, 2, 3, 4, 5]}
                tick={{ fontSize: 11, fill: "#a08a79" }}
                tickLine={false}
                axisLine={false}
                width={40}
              />
              <Tooltip
                cursor={{ fill: "rgba(249,115,22,0.06)" }}
                formatter={(value, name) =>
                  name === "average"
                    ? [formatStars(value), "Average"]
                    : [String(value), "Ratings"]
                }
                contentStyle={{
                  borderRadius: 14,
                  border: "1px solid #f7e3c6",
                  fontSize: 12,
                  boxShadow: "0 18px 40px -22px rgba(194,65,12,.45)",
                }}
              />
              <Bar dataKey="average" name="Average" radius={[12, 12, 4, 4]} maxBarSize={64}>
                {barData.map((row) => (
                  <Cell
                    key={row.label}
                    fill={
                      row.average < 2.5
                        ? "#dc2626"
                        : row.label === "Breakfast"
                          ? MEAL_COLORS.breakfast
                          : row.label === "Lunch"
                            ? MEAL_COLORS.lunch
                            : MEAL_COLORS.dinner
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <p className="mt-2 text-xs text-cocoa-400">
          A bar in red is under the 2.5 &ldquo;needs attention&rdquo; line.
        </p>
      </section>
    </div>
  );
}
