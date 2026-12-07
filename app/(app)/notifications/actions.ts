"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { database } from "@/lib/db";

export async function markAllRead(): Promise<void> {
  const user = await requireUser();

  database()
    .prepare(
      "UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL",
    )
    .run(new Date().toISOString(), user.id);

  revalidatePath("/notifications");
}
