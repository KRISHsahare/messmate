"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { run } from "@/lib/db";

export async function markAllRead(): Promise<void> {
  const user = await requireUser();

  await run(
    "UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL",
    new Date().toISOString(),
    user.id,
  );

  revalidatePath("/notifications");
}
