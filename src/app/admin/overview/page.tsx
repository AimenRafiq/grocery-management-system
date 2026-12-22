import { connection } from "next/server";
import { redirect } from "next/navigation";
import { publicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function AdminOverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ start?: string; end?: string }>;
}) {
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
  const params = await searchParams;
  const start = params.start ? new Date(`${params.start}T00:00:00+05:00`).toISOString() : null;
  const end = params.end ? new Date(`${params.end}T23:59:59+05:00`).toISOString() : null;
  const { data: metrics } = await supabase.rpc("owner_dashboard", {
    p_business_id: membership.business_id,
    p_branch_id: null,
    p_start: start,
    p_end: end,
  });
  const value = (metrics ?? {}) as Record<string, number>;

  return (
    <section className="surface min-h-72 p-5 sm:p-6">
      <p className="text-sm font-medium text-brand">Admin overview</p>
      <h2 className="mt-2 text-2xl font-bold">Business health</h2>
      <form className="mt-4 flex flex-wrap gap-3" action="/admin/overview" method="get">
        <label className="text-sm font-medium">Start
          <input className="mt-1 block min-h-11 rounded-lg border border-border px-3" type="date" name="start" defaultValue={params.start ?? ""} />
        </label>
        <label className="text-sm font-medium">End
          <input className="mt-1 block min-h-11 rounded-lg border border-border px-3" type="date" name="end" defaultValue={params.end ?? ""} />
        </label>
        <button className="button-primary mt-auto" type="submit">Apply</button>
      </form>
      <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {[
          ["Sales", `PKR ${value.sales ?? 0}`, "Stored completed sales in the selected UTC range"],
          ["Cash received", `PKR ${value.cash ?? 0}`, "Recorded cash payment amounts"],
          ["Digital payments", `PKR ${value.digital ?? 0}`, "Recorded non-cash payment amounts"],
          ["Outstanding khata", `PKR ${value.khata ?? 0}`, "Sum of customer debit minus credit entries"],
          ["Gross margin", `PKR ${value.gross_margin ?? 0}`, "Sale line total minus quantity times cost snapshot"],
          ["Low stock", String(value.low_stock ?? 0), "Products at or below reorder point"],
          ["Expired quantity", String(value.expired_quantity ?? 0), "Batch quantity with expiry before today"],
          ["Near-expiry quantity", String(value.near_expiry_quantity ?? 0), "Batch quantity expiring in 30 days"],
          ["Cash variance", `PKR ${value.cash_variance ?? 0}`, "Counted cash minus expected cash for closed shifts"],
          ["Pending sync", String(value.pending_sync ?? 0), "Operations not yet confirmed as synced"],
        ].map(([title, metric, definition]) => (
          <article className="rounded-lg border border-border p-4" key={title}>
            <p className="text-sm text-muted">{title}</p>
            <p className="mt-1 text-xl font-bold">{metric}</p>
            <p className="mt-2 text-xs text-muted">{definition}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
