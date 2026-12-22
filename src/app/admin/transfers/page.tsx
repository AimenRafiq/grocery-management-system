import { connection } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { publicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function TransfersPage() {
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
  const [{ data: branches }, { data: products }, { data: units }, { data: transfers }] = await Promise.all([
    supabase.from("branches").select("id,name").eq("business_id", membership.business_id).eq("active", true),
    supabase.from("products").select("id,name,sku").eq("business_id", membership.business_id).eq("active", true),
    supabase.from("product_units").select("id,product_id,name,code").eq("business_id", membership.business_id).eq("active", true),
    supabase.from("stock_transfers").select("id,transfer_number,status,source_branch_id,destination_branch_id,created_at").eq("business_id", membership.business_id).order("created_at", { ascending: false }).limit(100),
  ]);

  async function createTransfer(formData: FormData) {
    "use server";
    const parsed = z.object({
      source: z.string().uuid(),
      destination: z.string().uuid(),
      productId: z.string().uuid(),
      unitId: z.string().uuid(),
      quantity: z.string().regex(/^\d+(?:\.\d{1,6})?$/),
      reason: z.string().trim().min(3).max(300),
    }).safeParse({
      source: formData.get("source"),
      destination: formData.get("destination"),
      productId: formData.get("productId"),
      unitId: formData.get("unitId"),
      quantity: formData.get("quantity"),
      reason: formData.get("reason"),
    });
    if (!parsed.success || parsed.data.source === parsed.data.destination) {
      redirect("/admin/transfers?error=validation");
    }
    const server = await createSupabaseServerClient();
    const transferNumber = `TR-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const { data: transfer, error } = await server
      .from("stock_transfers")
      .insert({
        business_id: membership!.business_id,
        source_branch_id: parsed.data.source,
        destination_branch_id: parsed.data.destination,
        transfer_number: transferNumber,
        reason: parsed.data.reason,
      })
      .select("id")
      .single();
    if (error || !transfer) redirect("/admin/transfers?error=database");
    const { error: itemError } = await server
      .from("stock_transfer_items")
      .insert({
        business_id: membership!.business_id,
        transfer_id: transfer.id,
        product_id: parsed.data.productId,
        unit_id: parsed.data.unitId,
        quantity: parsed.data.quantity,
      });
    if (itemError) redirect("/admin/transfers?error=database");
    redirect("/admin/transfers");
  }

  async function dispatchTransfer(formData: FormData) {
    "use server";
    const transferId = formData.get("transferId");
    const reason = formData.get("reason");
    if (typeof transferId !== "string" || typeof reason !== "string") redirect("/admin/transfers?error=validation");
    const server = await createSupabaseServerClient();
    const { error } = await server.rpc("dispatch_stock_transfer", { p_transfer_id: transferId, p_reason: reason });
    if (error) redirect("/admin/transfers?error=database");
    redirect("/admin/transfers");
  }

  async function receiveTransfer(formData: FormData) {
    "use server";
    const transferId = formData.get("transferId");
    const reason = formData.get("reason");
    if (typeof transferId !== "string" || typeof reason !== "string") redirect("/admin/transfers?error=validation");
    const server = await createSupabaseServerClient();
    const { error } = await server.rpc("receive_stock_transfer", { p_transfer_id: transferId, p_reason: reason });
    if (error) redirect("/admin/transfers?error=database");
    redirect("/admin/transfers");
  }

  return (
    <section className="surface p-5 sm:p-6">
      <p className="text-sm font-medium text-brand">Branch transfers</p>
      <h2 className="mt-2 text-2xl font-bold">Dispatch and receive stock</h2>
      <form action={createTransfer} className="mt-5 max-w-xl">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium">Source branch
            <select className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" name="source" required>
              <option value="">Select source</option>
              {branches?.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
            </select>
          </label>
          <label className="text-sm font-medium">Destination branch
            <select className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" name="destination" required>
              <option value="">Select destination</option>
              {branches?.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
            </select>
          </label>
        </div>
        <label className="mt-4 block text-sm font-medium" htmlFor="productId">Product</label>
        <select className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="productId" name="productId" required>
          <option value="">Select product</option>
          {products?.map((product) => <option key={product.id} value={product.id}>{product.name} ({product.sku})</option>)}
        </select>
        <label className="mt-4 block text-sm font-medium" htmlFor="unitId">Unit</label>
        <select className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="unitId" name="unitId" required>
          <option value="">Select unit</option>
          {units?.map((unit) => <option key={unit.id} value={unit.id}>{unit.name} ({unit.code})</option>)}
        </select>
        <label className="mt-4 block text-sm font-medium" htmlFor="quantity">Quantity</label>
        <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="quantity" name="quantity" defaultValue="1" required />
        <label className="mt-4 block text-sm font-medium" htmlFor="reason">Reason</label>
        <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="reason" name="reason" required />
        <button className="button-primary mt-6" type="submit">Create transfer</button>
      </form>
      <div className="mt-6">
        <h3 className="font-bold">Transfer records</h3>
        {transfers?.length ? (
          <ul className="mt-3 grid gap-2">
            {transfers.map((transfer) => (
              <li className="rounded-lg border border-border p-3" key={transfer.id}>
                <p className="font-medium">{transfer.transfer_number} · {transfer.status}</p>
                {transfer.status === "draft" ? (
                  <form action={dispatchTransfer} className="mt-3 flex gap-2">
                    <input type="hidden" name="transferId" value={transfer.id} />
                    <input className="min-h-11 flex-1 rounded-lg border border-border px-3" name="reason" placeholder="Dispatch reason" required />
                    <button className="button-primary" type="submit">Dispatch</button>
                  </form>
                ) : null}
                {transfer.status === "dispatched" ? (
                  <form action={receiveTransfer} className="mt-3 flex gap-2">
                    <input type="hidden" name="transferId" value={transfer.id} />
                    <input className="min-h-11 flex-1 rounded-lg border border-border px-3" name="reason" placeholder="Receipt reason" required />
                    <button className="button-primary" type="submit">Receive</button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        ) : <p className="mt-3 text-muted">No transfers found.</p>}
      </div>
    </section>
  );
}
