import { connection } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { publicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function ReturnsPage() {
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
  const { data: returns } = await supabase
    .from("sale_returns")
    .select("id,status,restock,reason,refund_total,original_sale_id,created_at")
    .eq("business_id", membership.business_id)
    .order("created_at", { ascending: false })
    .limit(100);

  async function postReturn(formData: FormData) {
    "use server";
    const parsed = z.object({
      saleId: z.string().uuid(),
      saleItemId: z.string().uuid(),
      quantity: z.string().regex(/^\d+(?:\.\d{1,6})?$/),
      refundAmount: z.string().regex(/^\d+(?:\.\d{1,4})?$/),
      restock: z.enum(["yes", "no"]),
      reason: z.string().trim().min(3).max(300),
    }).safeParse({
      saleId: formData.get("saleId"),
      saleItemId: formData.get("saleItemId"),
      quantity: formData.get("quantity"),
      refundAmount: formData.get("refundAmount"),
      restock: formData.get("restock"),
      reason: formData.get("reason"),
    });
    if (!parsed.success) redirect("/admin/returns?error=validation");
    const server = await createSupabaseServerClient();
    const { error } = await server.rpc("post_sale_return", {
      p_original_sale_id: parsed.data.saleId,
      p_items: [{ sale_item_id: parsed.data.saleItemId, quantity: parsed.data.quantity, refund_amount: parsed.data.refundAmount }],
      p_restock: parsed.data.restock === "yes",
      p_reason: parsed.data.reason,
      p_idempotency_key: crypto.randomUUID(),
    });
    if (error) redirect("/admin/returns?error=database");
    redirect("/admin/returns");
  }

  return (
    <section className="surface p-5 sm:p-6">
      <p className="text-sm font-medium text-brand">Sales &amp; Returns</p>
      <h2 className="mt-2 text-2xl font-bold">Approved sale return</h2>
      <form action={postReturn} className="mt-5 max-w-xl">
        <label className="block text-sm font-medium" htmlFor="saleId">Original sale UUID</label>
        <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="saleId" name="saleId" required />
        <label className="mt-4 block text-sm font-medium" htmlFor="saleItemId">Sale item UUID</label>
        <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="saleItemId" name="saleItemId" required />
        <label className="mt-4 block text-sm font-medium" htmlFor="quantity">Quantity</label>
        <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="quantity" name="quantity" inputMode="decimal" defaultValue="1" required />
        <label className="mt-4 block text-sm font-medium" htmlFor="refundAmount">Refund amount</label>
        <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="refundAmount" name="refundAmount" inputMode="decimal" defaultValue="0" required />
        <label className="mt-4 block text-sm font-medium" htmlFor="restock">Stock handling</label>
        <select className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="restock" name="restock" defaultValue="yes">
          <option value="yes">Restock saleable stock</option>
          <option value="no">Do not restock damaged stock</option>
        </select>
        <label className="mt-4 block text-sm font-medium" htmlFor="reason">Reason</label>
        <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="reason" name="reason" required />
        <button className="button-primary mt-6" type="submit">Post return</button>
      </form>
      <div className="mt-6">
        <h3 className="font-bold">Recent returns</h3>
        {returns?.length ? (
          <ul className="mt-3 grid gap-2">
            {returns.map((saleReturn) => (
              <li className="rounded-lg border border-border p-3" key={saleReturn.id}>
                <p className="font-medium">{saleReturn.status} · PKR {saleReturn.refund_total}</p>
                <p className="text-sm text-muted">{saleReturn.restock ? "Restocked" : "Damaged / not restocked"} · {saleReturn.reason}</p>
              </li>
            ))}
          </ul>
        ) : <p className="mt-3 text-muted">No returns found.</p>}
      </div>
    </section>
  );
}
