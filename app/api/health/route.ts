import { get } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Liveness + database check for the platform's health probe. Deliberately
 * does not touch a table with app data, and never returns error details.
 */
export async function GET() {
  try {
    const row = await get("SELECT 1 AS ok");
    return Response.json(
      { ok: Number(row?.ok) === 1 },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json(
      { ok: false },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
