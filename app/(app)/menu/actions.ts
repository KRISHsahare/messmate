"use server";

import { revalidatePath } from "next/cache";
import { requireStudent } from "@/lib/auth";
import { get, newId, run } from "@/lib/db";
import { todayISO } from "@/lib/meals";
import { LIMITS, parseStars } from "@/lib/validation";

export type ActionResult = { ok?: boolean; error?: string };
export type FeedbackState = (ActionResult & { comment?: string }) | null;

/**
 * Why this meal cannot be rated, commented on or flagged — or null when it can.
 * Two students' worth of rules in one place: it must exist, belong to the
 * student's own mess, and have been served already.
 */
async function menuProblem(
  menuId: string,
  messId: string,
): Promise<string | null> {
  const menu = await get(
    "SELECT mess_id, date FROM menus WHERE id = ? AND deleted_at IS NULL",
    menuId,
  );

  if (!menu) return "That meal is no longer on the menu.";
  if (String(menu.mess_id) !== messId) {
    return "You can only rate meals served at your own mess.";
  }
  if (String(menu.date) > todayISO()) return "This meal hasn't been served yet.";

  return null;
}

export async function rateMeal(
  menuId: string,
  stars: number,
): Promise<ActionResult> {
  const user = await requireStudent();
  const value = parseStars(stars);
  if (!value) return { error: "Pick a rating between 1 and 5 stars." };

  const problem = await menuProblem(menuId, user.mess_id);
  if (problem) return { error: problem };

  await run(
    `INSERT INTO ratings (id, user_id, menu_id, stars, created_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id, menu_id) DO UPDATE SET
       stars = excluded.stars,
       created_at = excluded.created_at`,
    newId("rating"),
    user.id,
    menuId,
    value,
    new Date().toISOString(),
  );

  revalidatePath("/menu");
  revalidatePath("/my-feedback");
  return { ok: true };
}

export async function submitFeedback(
  _previous: FeedbackState,
  formData: FormData,
): Promise<FeedbackState> {
  const user = await requireStudent();
  const menuId = String(formData.get("menu_id") ?? "");
  const comment = String(formData.get("comment") ?? "").trim();

  if (comment.length < 3) {
    return { error: "Add a few words so the kitchen knows what to fix." };
  }

  if (comment.length > LIMITS.feedback) {
    return {
      error: `Keep the comment under ${LIMITS.feedback} characters.`,
      comment,
    };
  }

  const problem = await menuProblem(menuId, user.mess_id);
  if (problem) return { error: problem };

  // `hidden` is deliberately absent from the upsert: editing the text must not
  // undo a secretary's moderation decision.
  await run(
    `INSERT INTO feedback (id, user_id, menu_id, comment, created_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id, menu_id) DO UPDATE SET
       comment = excluded.comment,
       created_at = excluded.created_at`,
    newId("feedback"),
    user.id,
    menuId,
    comment,
    new Date().toISOString(),
  );

  revalidatePath("/menu");
  revalidatePath("/my-feedback");
  revalidatePath("/admin/feedback");
  revalidatePath("/admin");
  return { ok: true };
}

/** One tap on a dish that wasn't right — the raw signal for the admin. */
export async function toggleDishFlag(itemId: string): Promise<ActionResult> {
  const user = await requireStudent();

  const item = await get(
    `SELECT mi.id AS id, m.mess_id AS mess_id, m.date AS date
     FROM menu_items mi JOIN menus m ON m.id = mi.menu_id
     WHERE mi.id = ? AND m.deleted_at IS NULL`,
    itemId,
  );

  if (!item) return { error: "That dish is no longer on the menu." };
  if (String(item.mess_id) !== user.mess_id) {
    return { error: "You can only flag dishes served at your mess." };
  }
  if (String(item.date) > todayISO()) {
    return { error: "This meal hasn't been served yet." };
  }

  const existing = await get(
    "SELECT id FROM dish_flags WHERE user_id = ? AND item_id = ?",
    user.id,
    itemId,
  );

  if (existing) {
    await run("DELETE FROM dish_flags WHERE id = ?", String(existing.id));
  } else {
    // A double submit must not blow up on the (user, item) unique index.
    await run(
      `INSERT INTO dish_flags (id, user_id, item_id, created_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id, item_id) DO NOTHING`,
      newId("flag"),
      user.id,
      itemId,
      new Date().toISOString(),
    );
  }

  revalidatePath("/menu");
  revalidatePath("/admin");
  return { ok: true };
}
