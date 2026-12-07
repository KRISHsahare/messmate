import { requireAdmin } from "@/lib/auth";
import { MEAL_LABEL, formatDateTime, isValidISODate, todayISO } from "@/lib/meals";
import {
  feedbackRows,
  filterAndSortFeedback,
  type FeedbackSort,
} from "@/lib/queries";
import { isMealType } from "@/lib/validation";

/** Quotes a cell and doubles any quotes inside it, per RFC 4180. */
function cell(value: string | number | boolean | null): string {
  const text = value === null ? "" : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

export async function GET(request: Request) {
  const user = await requireAdmin();
  const params = new URL(request.url).searchParams;

  const from = isValidISODate(params.get("from") ?? "")
    ? (params.get("from") as string)
    : undefined;
  const to = isValidISODate(params.get("to") ?? "")
    ? (params.get("to") as string)
    : undefined;
  const mealParam = params.get("meal") ?? "all";
  const sortParam = params.get("sort") ?? "created";
  const sortFields: FeedbackSort[] = [
    "created",
    "stars",
    "student",
    "date",
    "meal",
  ];
  const sort = sortFields.includes(sortParam as FeedbackSort)
    ? (sortParam as FeedbackSort)
    : "created";

  const rows = filterAndSortFeedback(await feedbackRows(user.mess_id), {
    from,
    to,
    mealType: isMealType(mealParam) ? mealParam : "all",
    sort,
    direction: params.get("dir") === "asc" ? "asc" : "desc",
  });

  const lines = [
    ["Student", "Meal", "Date", "Stars", "Received", "Hidden", "Comment"],
    ...rows.map((row) => [
      row.studentName,
      row.mealType ? MEAL_LABEL[row.mealType] : "",
      row.menuDate ?? "",
      row.stars === null ? "" : String(row.stars),
      formatDateTime(row.createdAt),
      row.hidden ? "yes" : "no",
      row.comment,
    ]),
  ].map((line) => line.map(cell).join(","));

  return new Response(`\uFEFF${lines.join("\r\n")}\r\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="messmate-feedback-${todayISO()}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
