import { redirect } from "next/navigation";
import { BottomNav } from "@/components/bottom-nav";
import { SiteHeader } from "@/components/site-header";
import { requireUser } from "@/lib/auth";

// Signed-in pages are per-user and live: never prerendered, never cached.
export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  // Accounts that have not picked a mess yet live on the picker page.
  if (!user.mess_id) redirect("/join-mess");

  return (
    <div className="min-h-screen">
      <SiteHeader user={user} />
      <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-6 sm:px-6 md:pb-14">
        {children}
      </main>
      <BottomNav role={user.role} />
    </div>
  );
}
