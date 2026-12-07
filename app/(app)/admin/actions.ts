"use server";

import { revalidatePath } from "next/cache";
import { hashPassword } from "@/lib/password";
import { requireAdmin, revokeSessions } from "@/lib/auth";
import {
  get,
  newId,
  recordAudit,
  transaction,
  type Queryable,
} from "@/lib/db";
import { userByEmail } from "@/lib/queries";
import {
  addDays,
  MEAL_LABEL,
  MEAL_ORDER,
  isValidISODate,
  todayISO,
} from "@/lib/meals";
import {
  isMealType,
  isValidEmail,
  LIMITS,
  parseMenuItems,
  REPORT_CATEGORY_LABEL,
  REPORT_STATUS_LABEL,
} from "@/lib/validation";
import type { MealType, ReportStatus } from "@/lib/types";

export type AdminState = { ok?: boolean; error?: string; message?: string } | null;

function revalidateAdminSurfaces() {
  revalidatePath("/admin");
  revalidatePath("/admin/access");
  revalidatePath("/admin/menu");
  revalidatePath("/admin/feedback");
  revalidatePath("/admin/reports");
  revalidatePath("/menu");
  revalidatePath("/messes");
  revalidatePath("/messes/[id]", "page");
}

async function notify(
  tx: Queryable,
  userId: string,
  title: string,
  body: string,
  href: string,
): Promise<void> {
  await tx.run(
    `INSERT INTO notifications (id, user_id, title, body, href, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    newId("note"),
    userId,
    title,
    body,
    href,
    new Date().toISOString(),
  );
}

type ExistingMenu = { id: string; deleted_at: string | null };

export async function saveMenu(
  _previous: AdminState,
  formData: FormData,
): Promise<AdminState> {
  const admin = await requireAdmin();
  const date = String(formData.get("date") ?? "");
  const mealType = String(formData.get("meal_type") ?? "");
  const items = parseMenuItems(String(formData.get("items") ?? ""));

  if (!isValidISODate(date)) {
    return { error: "Pick a valid date for the menu." };
  }

  if (!isMealType(mealType)) {
    return { error: "Choose breakfast, lunch or dinner." };
  }

  if (items.length === 0) {
    return { error: "Add at least one dish — separate dishes with commas." };
  }

  await transaction(async (tx) => {
    const existing = (await tx.get(
      "SELECT id, deleted_at FROM menus WHERE mess_id = ? AND date = ? AND meal_type = ?",
      admin.mess_id,
      date,
      mealType,
    )) as ExistingMenu | undefined;

    const now = new Date().toISOString();
    const menuId = existing?.id ?? `menu-${admin.mess_id}-${date}-${mealType}`;

    if (existing) {
      await tx.run(
        "UPDATE menus SET deleted_at = NULL, updated_at = ? WHERE id = ?",
        now,
        menuId,
      );
    } else {
      await tx.run(
        `INSERT INTO menus (id, mess_id, date, meal_type, updated_at)
         VALUES (?, ?, ?, ?, ?)`,
        menuId,
        admin.mess_id,
        date,
        mealType,
        now,
      );
    }

    // Reuse the row of a dish that is still on the menu so its flags survive
    // an edit; only genuinely new dishes get new rows.
    const current = (await tx.all(
      "SELECT id, name FROM menu_items WHERE menu_id = ? ORDER BY position",
      menuId,
    )) as { id: string; name: string }[];

    const reusable = new Map<string, string[]>();
    for (const item of current) {
      const key = item.name.trim().toLowerCase();
      reusable.set(key, [...(reusable.get(key) ?? []), item.id]);
    }

    const kept = new Set<string>();

    for (let index = 0; index < items.length; index += 1) {
      const name = items[index];
      const match = reusable.get(name.toLowerCase())?.shift();
      if (match) {
        kept.add(match);
        await tx.run(
          "UPDATE menu_items SET name = ?, position = ? WHERE id = ?",
          name,
          index,
          match,
        );
      } else {
        await tx.run(
          "INSERT INTO menu_items (id, menu_id, name, position) VALUES (?, ?, ?, ?)",
          newId("item"),
          menuId,
          name,
          index,
        );
      }
    }

    for (const item of current) {
      if (!kept.has(item.id)) {
        await tx.run("DELETE FROM menu_items WHERE id = ?", item.id);
      }
    }

    await recordAudit(tx, {
      actorId: admin.id,
      actorName: admin.name,
      action: existing ? "menu.update" : "menu.publish",
      summary: `${existing ? "Updated" : "Published"} ${
        MEAL_LABEL[mealType as MealType]
      } for ${date}`,
    });
  });

  revalidateAdminSurfaces();
  return { ok: true, message: `Saved ${mealType} for ${date}.` };
}

/**
 * Hiding a meal keeps its ratings and comments. A typo in the menu board is a
 * one-minute mistake; permanently destroying a day of feedback is not a
 * reasonable consequence of it.
 */
export async function deleteMenu(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const menuId = String(formData.get("menu_id") ?? "");

  await transaction(async (tx) => {
    const menu = (await tx.get(
      "SELECT id, date, meal_type, deleted_at FROM menus WHERE id = ? AND mess_id = ?",
      menuId,
      admin.mess_id,
    )) as
      | { id: string; date: string; meal_type: MealType; deleted_at: string | null }
      | undefined;

    if (!menu || menu.deleted_at) return;

    await tx.run(
      "UPDATE menus SET deleted_at = ? WHERE id = ?",
      new Date().toISOString(),
      menuId,
    );
    await recordAudit(tx, {
      actorId: admin.id,
      actorName: admin.name,
      action: "menu.hide",
      summary: `Hid ${MEAL_LABEL[menu.meal_type]} for ${menu.date} (ratings kept)`,
    });
  });

  revalidateAdminSurfaces();
}

export async function restoreMenu(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const menuId = String(formData.get("menu_id") ?? "");

  await transaction(async (tx) => {
    const menu = (await tx.get(
      "SELECT id, date, meal_type FROM menus WHERE id = ? AND mess_id = ? AND deleted_at IS NOT NULL",
      menuId,
      admin.mess_id,
    )) as { id: string; date: string; meal_type: MealType } | undefined;

    if (!menu) return;

    await tx.run(
      "UPDATE menus SET deleted_at = NULL, updated_at = ? WHERE id = ?",
      new Date().toISOString(),
      menuId,
    );
    await recordAudit(tx, {
      actorId: admin.id,
      actorName: admin.name,
      action: "menu.restore",
      summary: `Restored ${MEAL_LABEL[menu.meal_type]} for ${menu.date}`,
    });
  });

  revalidateAdminSurfaces();
}

/**
 * "Same as last week" — the thing every secretary does by hand. It only creates
 * meals that are not published at all: a planned meal is never overwritten and a
 * meal the admin deliberately hid is never resurrected behind their back.
 */
export async function copyWeek(
  _previous: AdminState,
  formData: FormData,
): Promise<AdminState> {
  const admin = await requireAdmin();
  const weekStart = String(formData.get("week_start") ?? "");

  if (!isValidISODate(weekStart)) {
    return { error: "Pick a valid week to copy into." };
  }

  const today = todayISO();

  const copied = await transaction(async (tx) => {
    const now = new Date().toISOString();
    let count = 0;

    for (let offset = 0; offset < 7; offset += 1) {
      const targetDate = addDays(weekStart, offset);
      // Never back-fill history, even if an old or forged week is submitted.
      if (targetDate < today) continue;
      const sourceDate = addDays(targetDate, -7);

      for (const mealType of MEAL_ORDER) {
        const target = await tx.get(
          "SELECT id FROM menus WHERE mess_id = ? AND date = ? AND meal_type = ?",
          admin.mess_id,
          targetDate,
          mealType,
        );
        if (target) continue;

        const source = (await tx.get(
          "SELECT id FROM menus WHERE mess_id = ? AND date = ? AND meal_type = ?",
          admin.mess_id,
          sourceDate,
          mealType,
        )) as { id: string } | undefined;
        if (!source) continue;

        const dishes = (await tx.all(
          "SELECT name FROM menu_items WHERE menu_id = ? ORDER BY position",
          source.id,
        )) as { name: string }[];
        if (dishes.length === 0) continue;

        const menuId = `menu-${admin.mess_id}-${targetDate}-${mealType}`;
        await tx.run(
          `INSERT INTO menus (id, mess_id, date, meal_type, updated_at)
           VALUES (?, ?, ?, ?, ?)`,
          menuId,
          admin.mess_id,
          targetDate,
          mealType,
          now,
        );

        for (let index = 0; index < dishes.length; index += 1) {
          await tx.run(
            "INSERT INTO menu_items (id, menu_id, name, position) VALUES (?, ?, ?, ?)",
            `${menuId}-copy-${index}`,
            menuId,
            dishes[index].name,
            index,
          );
        }
        count += 1;
      }
    }

    await recordAudit(tx, {
      actorId: admin.id,
      actorName: admin.name,
      action: "menu.copy",
      summary: `Copied ${count} meal${count === 1 ? "" : "s"} from the week before ${weekStart}`,
    });

    return count;
  });

  revalidateAdminSurfaces();

  if (copied === 0) {
    return {
      error:
        "Nothing to copy — last week was empty, or every meal is already on the board.",
    };
  }

  return {
    ok: true,
    message: `Copied ${copied} meal${copied === 1 ? "" : "s"} from last week.`,
  };
}

export async function updateReportStatus(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const reportId = String(formData.get("report_id") ?? "");
  const status = String(formData.get("status") ?? "");

  if (!(status in REPORT_STATUS_LABEL)) return;

  await transaction(async (tx) => {
    const report = (await tx.get(
      "SELECT id, user_id, category, status FROM reports WHERE id = ? AND mess_id = ?",
      reportId,
      admin.mess_id,
    )) as
      | {
          id: string;
          user_id: string;
          category: keyof typeof REPORT_CATEGORY_LABEL;
          status: ReportStatus;
        }
      | undefined;

    if (!report || report.status === status) return;

    await tx.run(
      "UPDATE reports SET status = ?, updated_at = ? WHERE id = ?",
      status,
      new Date().toISOString(),
      reportId,
    );

    if (status !== "resolved") {
      await notify(
        tx,
        report.user_id,
        "Your report was updated",
        `Your ${REPORT_CATEGORY_LABEL[report.category].toLowerCase()} report is now ${REPORT_STATUS_LABEL[
          status as ReportStatus
        ].toLowerCase()}.`,
        "/my-reports",
      );
    } else {
      await notify(
        tx,
        report.user_id,
        "Report resolved",
        `Your ${REPORT_CATEGORY_LABEL[report.category].toLowerCase()} report was marked resolved. Thanks for flagging it.`,
        "/my-reports",
      );
    }

    await recordAudit(tx, {
      actorId: admin.id,
      actorName: admin.name,
      action: "report.status",
      summary: `Marked a ${REPORT_CATEGORY_LABEL[report.category].toLowerCase()} report as ${
        REPORT_STATUS_LABEL[status as ReportStatus]
      }`,
    });
  });

  revalidateAdminSurfaces();
  revalidatePath("/my-reports");
  revalidatePath("/notifications");
}

/** Hide a comment from the public pages without deleting the student's words. */
export async function setFeedbackVisibility(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const feedbackId = String(formData.get("feedback_id") ?? "");
  const hidden = String(formData.get("hidden") ?? "") === "1";

  await transaction(async (tx) => {
    const row = (await tx.get(
      `SELECT f.id AS id, f.comment AS comment, m.mess_id AS mess_id
       FROM feedback f JOIN menus m ON m.id = f.menu_id
       WHERE f.id = ? AND m.mess_id = ?`,
      feedbackId,
      admin.mess_id,
    )) as { id: string; comment: string; mess_id: string } | undefined;

    if (!row) return;

    await tx.run(
      "UPDATE feedback SET hidden = ? WHERE id = ?",
      hidden ? 1 : 0,
      feedbackId,
    );
    await recordAudit(tx, {
      actorId: admin.id,
      actorName: admin.name,
      action: hidden ? "feedback.hide" : "feedback.unhide",
      summary: `${hidden ? "Hid" : "Restored"} a comment: “${row.comment.slice(0, 60)}${
        row.comment.length > 60 ? "…" : ""
      }”`,
    });
  });

  revalidateAdminSurfaces();
  revalidatePath("/my-feedback");
}

export async function saveMessPrice(
  _previous: AdminState,
  formData: FormData,
): Promise<AdminState> {
  const admin = await requireAdmin();
  const raw = String(formData.get("price") ?? "").trim();
  const price = Number(raw);

  if (!Number.isFinite(price) || price <= 0 || price > 5000) {
    return { error: "Enter a price per meal between ₹1 and ₹5,000." };
  }

  const rounded = Math.round(price * 100) / 100;

  await transaction(async (tx) => {
    const before = (await tx.get(
      "SELECT price_per_meal FROM messes WHERE id = ?",
      admin.mess_id,
    )) as { price_per_meal: number } | undefined;

    await tx.run(
      "UPDATE messes SET price_per_meal = ? WHERE id = ?",
      rounded,
      admin.mess_id,
    );
    await recordAudit(tx, {
      actorId: admin.id,
      actorName: admin.name,
      action: "price.update",
      summary: `Price per meal ₹${before?.price_per_meal ?? "?"} → ₹${rounded}`,
    });
  });

  revalidateAdminSurfaces();
  return { ok: true, message: "Price per meal updated." };
}

/** A secretary resets a locked-out student's password; every session dies. */
export async function resetStudentPassword(
  _previous: AdminState,
  formData: FormData,
): Promise<AdminState> {
  const admin = await requireAdmin();
  const userId = String(formData.get("user_id") ?? "");
  const password = String(formData.get("password") ?? "");

  if (password.length < LIMITS.password) {
    return {
      error: `Use at least ${LIMITS.password} characters for the new password.`,
    };
  }

  const student = (await get(
    "SELECT id, name FROM users WHERE id = ? AND mess_id = ? AND role = 'student'",
    userId,
    admin.mess_id,
  )) as { id: string; name: string } | undefined;

  if (!student) {
    return { error: "Pick a student from your mess." };
  }

  await transaction(async (tx) => {
    await tx.run(
      "UPDATE users SET password_hash = ? WHERE id = ?",
      hashPassword(password),
      student.id,
    );
    await tx.run(
      "DELETE FROM login_failures WHERE email = (SELECT email FROM users WHERE id = ?)",
      student.id,
    );
    await recordAudit(tx, {
      actorId: admin.id,
      actorName: admin.name,
      action: "user.password",
      summary: `Reset the password for ${student.name}`,
    });
  });

  await revokeSessions(student.id);
  revalidatePath("/admin");

  return {
    ok: true,
    message: `Password reset for ${student.name}. They need to sign in again.`,
  };
}

/** Give a locked-out account its next attempt back. */
export async function unlockAccount(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const userId = String(formData.get("user_id") ?? "");

  await transaction(async (tx) => {
    const account = (await tx.get(
      "SELECT id, name, email FROM users WHERE id = ? AND mess_id = ?",
      userId,
      admin.mess_id,
    )) as { id: string; name: string; email: string } | undefined;

    if (!account) return;

    // The counter is keyed by lower-cased email, like the sign-in check.
    await tx.run(
      "DELETE FROM login_failures WHERE email = ?",
      account.email.trim().toLowerCase(),
    );
    await recordAudit(tx, {
      actorId: admin.id,
      actorName: admin.name,
      action: "user.unlock",
      summary: `Cleared the sign-in lockout for ${account.name}`,
    });
  });

  revalidateAdminSurfaces();
}

/** A secretary can hand a student access instead of waiting for them to sign up. */
export async function createStudentAccount(
  _previous: AdminState,
  formData: FormData,
): Promise<AdminState> {
  const admin = await requireAdmin();
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (name.length < 2) {
    return { error: "Enter the student's name." };
  }

  if (!isValidEmail(email)) {
    return { error: "Enter a valid email address." };
  }

  if (password.length < LIMITS.password) {
    return { error: `Use at least ${LIMITS.password} characters.` };
  }

  if (await userByEmail(email)) {
    return { error: "An account with this email already exists — use a reset instead." };
  }

  const id = newId("user");

  await transaction(async (tx) => {
    await tx.run(
      `INSERT INTO users (id, email, name, role, mess_id, password_hash, created_at)
       VALUES (?, ?, ?, 'student', ?, ?, ?)`,
      id,
      email,
      name,
      admin.mess_id,
      hashPassword(password),
      new Date().toISOString(),
    );

    await recordAudit(tx, {
      actorId: admin.id,
      actorName: admin.name,
      action: "user.create",
      summary: `Added ${name} as a student`,
    });
  });

  revalidateAdminSurfaces();
  return {
    ok: true,
    message: `Access created for ${name}. Share the password with them directly.`,
  };
}
