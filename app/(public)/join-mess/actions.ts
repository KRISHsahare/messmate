"use server";

import { redirect } from "next/navigation";
import { homeForRole, requireUser } from "@/lib/auth";
import { get, newId, recordAudit, run, transaction } from "@/lib/db";
import { messById } from "@/lib/queries";

export type JoinState = { error?: string } | null;

const DUPLICATE_MESS_NAME =
  "A mess with that name is already listed. Join it from the list instead.";

/** The unique index on `messes(lower(name))`, whichever engine raised it. */
function isDuplicateMessName(error: unknown): boolean {
  const { code, message } = (error ?? {}) as {
    code?: string;
    message?: string;
  };

  if (code === "23505") return true; // Postgres unique_violation

  return (
    /unique constraint failed/i.test(message ?? "") &&
    /messes_name_unique|messes\.name/i.test(message ?? "")
  );
}

/** Attaches the signed-in account to a mess from the picker. */
export async function joinMessAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const mess = await messById(String(formData.get("mess_id") ?? ""));

  if (!mess) redirect("/join-mess");

  await run("UPDATE users SET mess_id = ? WHERE id = ?", mess.id, user.id);
  redirect(homeForRole(user.role));
}

/**
 * A board with no messes would leave every new account stranded, so the picker
 * can also create one: whoever sets a mess up runs it, and becomes its secretary.
 */
export async function createMessAction(
  _previous: JoinState,
  formData: FormData,
): Promise<JoinState> {
  const user = await requireUser();

  // One mess per account: an account that has already joined or set one up can
  // never add another, so a single signup cannot fill the directory.
  if (user.mess_id) redirect(homeForRole(user.role));

  const name = String(formData.get("mess_name") ?? "")
    .replace(/\s+/g, " ")
    .trim();
  const location = String(formData.get("location") ?? "")
    .replace(/\s+/g, " ")
    .trim();
  const price = Number(formData.get("price") ?? 0);

  if (name.length < 2 || name.length > 80) {
    return { error: "The mess name must be 2 to 80 characters." };
  }

  if (location.length < 2 || location.length > 80) {
    return { error: "Add the area your mess is in (2 to 80 characters)." };
  }

  if (!Number.isFinite(price) || price <= 0 || price > 5000) {
    return { error: "Price per meal must be between ₹1 and ₹5000." };
  }

  // A name is how a mess is recognised in the public directory, so it has to be
  // unique ignoring case and spacing: no second "Sunrise  Hostel Mess".
  const clash = await get(
    "SELECT id FROM messes WHERE lower(name) = lower(?)",
    name,
  );
  if (clash) {
    return { error: DUPLICATE_MESS_NAME };
  }

  const id = newId("mess");

  try {
    await transaction(async (tx) => {
      await tx.run(
        `INSERT INTO messes (id, name, location, address, price_per_meal, tagline, accent)
         VALUES (?, ?, ?, ?, ?, ?, 'orange')`,
        id,
        name,
        location,
        location,
        Math.round(price * 100) / 100,
        "Rated by the people who eat here",
      );
      await tx.run(
        "UPDATE users SET role = 'admin', mess_id = ? WHERE id = ?",
        id,
        user.id,
      );
      await recordAudit(tx, {
        actorId: user.id,
        actorName: user.name,
        action: "mess.create",
        summary: `Set up ${name}`,
      });
    });
  } catch (error) {
    // The check above leaves a gap: two people can submit the same name at the
    // same moment. The unique index on `lower(name)` rejects the loser here.
    if (isDuplicateMessName(error)) return { error: DUPLICATE_MESS_NAME };
    throw error;
  }

  redirect("/admin");
}
