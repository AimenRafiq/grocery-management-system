import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";

export default async function AdminLayout({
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
    .select("role")
    .eq("user_id", user.id)
    .eq("active", true)
    .maybeSingle();

  if (
    !membership ||
    !["business_owner", "branch_manager", "accountant"].includes(membership.role)
  ) {
    redirect("/app");
  }

  return (
    <main className="min-h-dvh bg-app">
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex items-center justify-between border-b border-border pb-4">
          <div>
            <p className="text-sm font-medium text-muted">Administration</p>
            <h1 className="text-xl font-bold">Grocery POS</h1>
          </div>
          <Link className="button-secondary" href="/app">Open app</Link>
        </header>
        <section className="grid gap-4 py-6 md:grid-cols-[220px_1fr]">
          <aside className="surface h-fit p-3" aria-label="Admin navigation">
            <nav className="grid gap-1 text-sm">
              <Link className="nav-item" href="/admin/overview">Overview</Link>
              <Link className="nav-item" href="/admin/users">Users &amp; Roles</Link>
              <Link className="nav-item" href="/admin/branches">Branches</Link>
              <Link className="nav-item" href="/admin/products">Products</Link>
              <Link className="nav-item" href="/admin/inventory">Inventory</Link>
              <Link className="nav-item" href="/admin/sales">Sales</Link>
              <Link className="nav-item" href="/admin/customers">Customers &amp; Khata</Link>
              <Link className="nav-item" href="/admin/suppliers">Suppliers</Link>
              <Link className="nav-item" href="/admin/purchases">Purchases</Link>
              <Link className="nav-item" href="/admin/returns">Returns</Link>
              <Link className="nav-item" href="/admin/reports">Reports</Link>
              <Link className="nav-item" href="/admin/expiry">Expiry</Link>
              <Link className="nav-item" href="/admin/transfers">Transfers</Link>
              <Link className="nav-item" href="/admin/promotions">Promotions</Link>
              <Link className="nav-item" href="/admin/terminals">Terminals</Link>
              <Link className="nav-item" href="/admin/integrations">Integrations</Link>
              <Link className="nav-item" href="/admin/settings">Settings</Link>
              <Link className="nav-item" href="/admin/audit-log">Audit Log</Link>
            </nav>
          </aside>
          <div className="min-w-0">{children}</div>
        </section>
      </div>
    </main>
  );
}
