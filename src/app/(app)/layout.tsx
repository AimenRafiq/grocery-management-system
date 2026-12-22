import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import OfflineStatus from "@/components/offline/offline-status";

export default async function AppLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  await connection();
  if (
    !publicEnv.NEXT_PUBLIC_SUPABASE_URL ||
    !publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return (
      <main className="grid min-h-dvh place-items-center bg-app px-4">
        <div className="surface max-w-md p-6" role="alert">
          <p className="text-sm font-medium text-warning">Configuration required</p>
          <h1 className="mt-2 text-2xl font-bold">Supabase credentials are missing</h1>
          <p className="mt-3 text-muted">Add the values from .env.example to .env.local before signing in.</p>
          <Link className="button-secondary mt-6" href="/health">Check system health</Link>
        </div>
      </main>
    );
  }
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: membership } = await supabase
    .from("business_members")
    .select("business_id, role")
    .eq("user_id", user.id)
    .eq("active", true)
    .maybeSingle();

  if (!membership) redirect("/onboarding");

  return (
    <main className="min-h-dvh bg-app">
      <div className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex items-center justify-between border-b border-border pb-4">
          <div>
            <p className="text-sm font-medium text-muted">Grocery POS</p>
            <h1 className="text-xl font-bold">Dashboard</h1>
          </div>
          <form action="/auth/signout" method="post">
            <button className="button-secondary" type="submit">Sign out</button>
          </form>
        </header>
        <section className="grid flex-1 gap-4 py-6 md:grid-cols-[240px_1fr]">
          <aside className="surface hidden h-fit p-3 md:block" aria-label="Primary navigation">
            <nav className="grid gap-1 text-sm">
              <Link className="nav-item-active" href="/app" aria-current="page">Dashboard</Link>
              <Link className="nav-item" href="/pos">POS</Link>
              <Link className="nav-item" href="/shifts">Shifts</Link>
              {membership.role === "business_owner" || membership.role === "branch_manager" ? (
                <Link className="nav-item" href="/admin/overview">Admin</Link>
              ) : null}
            </nav>
          </aside>
          <div className="min-w-0 flex-1">{children}</div>
        </section>
        <OfflineStatus />
      </div>
    </main>
  );
}
