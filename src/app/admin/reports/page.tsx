import { connection } from "next/server";
import { redirect } from "next/navigation";
import { publicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function ReportsPage() {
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
  const [{ data: sales }, { data: shifts }] = await Promise.all([
    supabase.from("sales").select("invoice_number,grand_total,paid_total,change_total,status,created_at").eq("business_id", membership.business_id).order("created_at", { ascending: false }).limit(100),
    supabase.from("cashier_shifts").select("id,status,opening_cash,counted_cash,expected_cash,opened_at,closed_at").eq("business_id", membership.business_id).order("opened_at", { ascending: false }).limit(100),
  ]);

  return (
    <section className="surface p-5 sm:p-6">
      <p className="text-sm font-medium text-brand">Reports</p>
      <h2 className="mt-2 text-2xl font-bold">Sales and shift exceptions</h2>
      <div className="mt-5 grid gap-6 lg:grid-cols-2">
        <div>
          <h3 className="font-bold">Recent sales</h3>
          {sales?.length ? (
            <ul className="mt-3 grid gap-2">
              {sales.map((sale) => (
                <li className="rounded-lg border border-border p-3" key={sale.invoice_number}>
                  <p className="font-medium">{sale.invoice_number} · PKR {sale.grand_total}</p>
                  <p className="text-sm text-muted">{sale.status} · Paid PKR {sale.paid_total} · Change PKR {sale.change_total}</p>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-muted">No sales found.</p>}
        </div>
        <div>
          <h3 className="font-bold">Shift reconciliation</h3>
          {shifts?.length ? (
            <ul className="mt-3 grid gap-2">
              {shifts.map((shift) => {
                const variance = shift.counted_cash == null || shift.expected_cash == null
                  ? null
                  : Number(shift.counted_cash) - Number(shift.expected_cash);
                return (
                  <li className="rounded-lg border border-border p-3" key={shift.id}>
                    <p className="font-medium">{shift.status}</p>
                    <p className="text-sm text-muted">
                      Opening PKR {shift.opening_cash}
                      {shift.expected_cash != null ? ` · Expected PKR ${shift.expected_cash}` : ""}
                      {shift.counted_cash != null ? ` · Counted PKR ${shift.counted_cash}` : ""}
                      {variance != null ? ` · Variance PKR ${variance}` : ""}
                    </p>
                  </li>
                );
              })}
            </ul>
          ) : <p className="mt-3 text-muted">No shifts found.</p>}
        </div>
      </div>
    </section>
  );
}
