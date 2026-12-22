import { connection } from "next/server";
import { redirect } from "next/navigation";
import { publicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function AdminSalesPage() {
  await connection();
  if (!publicEnv.NEXT_PUBLIC_SUPABASE_URL || !publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return <section className="surface p-6">Supabase credentials are missing</section>;
  }
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: membership } = await supabase
    .from("business_members")
    .select("business_id")
    .eq("user_id", user.id)
    .eq("active", true)
    .maybeSingle();
  if (!membership) redirect("/onboarding");
  const { data: sales } = await supabase
    .from("sales")
    .select("id,invoice_number,status,grand_total,paid_total,change_total,created_at")
    .eq("business_id", membership.business_id)
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <section className="surface p-5 sm:p-6">
      <p className="text-sm font-medium text-brand">Sales</p>
      <h2 className="mt-2 text-2xl font-bold">Recent receipts</h2>
      {sales?.length ? (
        <ul className="mt-5 grid gap-2">
          {sales.map((sale) => (
            <li className="rounded-lg border border-border p-3" key={sale.id}>
              <div className="flex flex-wrap justify-between gap-2">
                <p className="font-bold">{sale.invoice_number}</p>
                <p className="font-bold">PKR {sale.grand_total}</p>
              </div>
              <p className="mt-1 text-sm text-muted">
                {sale.status} · Paid PKR {sale.paid_total} · Change PKR {sale.change_total}
              </p>
            </li>
          ))}
        </ul>
      ) : <p className="mt-5 text-muted">No sales found.</p>}
    </section>
  );
}
