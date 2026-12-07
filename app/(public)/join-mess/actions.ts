"use server";

import { redirect } from "next/navigation";
import { homeForRole, requireUser } from "@/lib/auth";
import { newId, recordAudit, run, transaction } from "@/lib/db";
import { messById } from "@/lib/queries";

export type JoinState = { error?: string } | null;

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
  const name = String(formData.get("mess_name") ?? "").trim();
  const location = String(formData.get("location") ?? "").trim();
  const price = Number(formData.get("price") ?? 0);

  if (name.length < 2) {
    return { error: "Give your mess a name." };
  }

  if (location.length < 2) {
    return { error: "Add the area your mess is in." };
  }

  if (!Number.isFinite(price) || price <= 0 || price > 5000) {
    return { error: "Price per meal must be between ₹1 and ₹5000." };
  }

  const id = newId("mess");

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

  redirect("/admin");
}
