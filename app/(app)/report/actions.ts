"use server";

import { revalidatePath } from "next/cache";
import { requireStudent } from "@/lib/auth";
import { database, newId } from "@/lib/db";
import { isReportCategory, LIMITS } from "@/lib/validation";

export type ReportState = { ok?: boolean; error?: string } | null;

export async function createReport(
  _previous: ReportState,
  formData: FormData,
): Promise<ReportState> {
  const user = await requireStudent();
  const category = String(formData.get("category") ?? "");
  const description = String(formData.get("description") ?? "").trim();

  if (!isReportCategory(category)) {
    return { error: "Choose what the problem is about." };
  }

  if (description.length < 10) {
    return { error: "Add a little detail so it can be acted on." };
  }

  if (description.length > LIMITS.report) {
    return { error: `Keep it under ${LIMITS.report} characters.` };
  }

  const db = database();
  const recent = db
    .prepare(
      "SELECT COUNT(*) AS total FROM reports WHERE user_id = ? AND created_at >= ?",
    )
    .get(user.id, new Date(Date.now() - 60 * 60 * 1000).toISOString()) as {
    total: number;
  };

  if (Number(recent.total) >= 3) {
    return {
      error:
        "You have filed three reports in the last hour — the secretary is on it.",
    };
  }

  const timestamp = new Date().toISOString();
  db.prepare(
    `INSERT INTO reports (id, user_id, mess_id, category, description, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'open', ?, ?)`,
  ).run(
    newId("report"),
    user.id,
    user.mess_id,
    category,
    description,
    timestamp,
    timestamp,
  );

  revalidatePath("/report");
  revalidatePath("/admin/reports");
  revalidatePath("/admin");
  return { ok: true };
}
