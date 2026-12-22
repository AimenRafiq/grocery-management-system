import { connection } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { publicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const movementSchema = z.object({
  branchId: z.string().uuid(),
  productId: z.string().uuid(),
  unitId: z.string().uuid(),
  quantityDelta: z.string().regex(/^-?\d+(?:\.\d{1,6})?$/).refine((v) => Number(v) !== 0),
  movementType: z.enum(["receipt", "adjustment", "stocktake", "damage", "wastage", "correction"]),
  reason: z.string().trim().min(3).max(300),
  idempotencyKey: z.string().trim().max(100).optional(),
});

export default async function AdminInventoryPage() {
  await connection();
  if (!publicEnv.NEXT_PUBLIC_SUPABASE_URL || !publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return (
      <section className="surface p-6" role="alert">
        <p className="font-medium text-warning">Supabase credentials are missing</p>
      </section>
    );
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

  const [{ data: branches }, { data: products }, { data: balances }] = await Promise.all([
    supabase.from("branches").select("id,name").eq("business_id", membership.business_id).eq("active", true).order("name"),
    supabase.from("products").select("id,name,sku").eq("business_id", membership.business_id).eq("active", true).order("name"),
    supabase.from("inventory_balances").select("branch_id,product_id,quantity,updated_at").eq("business_id", membership.business_id).order("updated_at", { ascending: false }).limit(200),
  ]);

  const { data: units } = await supabase
    .from("product_units")
    .select("id,product_id,name,code,conversion_factor")
    .eq("business_id", membership.business_id)
    .eq("active", true)
    .order("name");

  async function postMovement(formData: FormData) {
    "use server";
    const parsed = movementSchema.safeParse({
      branchId: formData.get("branchId"),
      productId: formData.get("productId"),
      unitId: formData.get("unitId"),
      quantityDelta: formData.get("quantityDelta"),
      movementType: formData.get("movementType"),
      reason: formData.get("reason"),
      idempotencyKey: formData.get("idempotencyKey") || undefined,
    });
    if (!parsed.success) redirect("/admin/inventory?error=validation");
    const server = await createSupabaseServerClient();
    const { data: { user: serverUser } } = await server.auth.getUser();
    if (!serverUser) redirect("/login");
    const { data: serverMembership } = await server
      .from("business_members")
      .select("business_id")
      .eq("user_id", serverUser.id)
      .eq("active", true)
      .maybeSingle();
    if (!serverMembership) redirect("/onboarding");
    const { error } = await server.rpc("post_inventory_movement", {
      p_business_id: serverMembership.business_id,
      p_branch_id: parsed.data.branchId,
      p_product_id: parsed.data.productId,
      p_unit_id: parsed.data.unitId,
      p_quantity_delta: parsed.data.quantityDelta,
      p_movement_type: parsed.data.movementType,
      p_reason: parsed.data.reason,
      p_reference_type: null,
      p_reference_id: null,
      p_idempotency_key: parsed.data.idempotencyKey ?? crypto.randomUUID(),
    });
    if (error) redirect("/admin/inventory?error=database");
    redirect("/admin/inventory");
  }

  return (
    <section className="surface min-h-72 p-5 sm:p-6">
      <p className="text-sm font-medium text-brand">Inventory</p>
      <h2 className="mt-2 text-2xl font-bold">Stock movements</h2>
      <div className="mt-5 grid gap-6 lg:grid-cols-2">
        <form action={postMovement} className="rounded-lg border border-border p-4">
          <h3 className="font-bold">Post stock movement</h3>
          <label className="mt-4 block text-sm font-medium" htmlFor="branchId">Branch</label>
          <select className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="branchId" name="branchId" required>
            <option value="">Select branch</option>
            {branches?.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
          </select>
          <label className="mt-4 block text-sm font-medium" htmlFor="productId">Product</label>
          <select className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="productId" name="productId" required>
            <option value="">Select product</option>
            {products?.map((product) => <option key={product.id} value={product.id}>{product.name} ({product.sku})</option>)}
          </select>
          <label className="mt-4 block text-sm font-medium" htmlFor="unitId">Unit</label>
          <select className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="unitId" name="unitId" required>
            <option value="">Select unit</option>
            {units?.map((unit) => <option key={unit.id} value={unit.id} data-product={unit.product_id}>{unit.name} ({unit.code})</option>)}
          </select>
          <label className="mt-4 block text-sm font-medium" htmlFor="quantityDelta">Quantity delta</label>
          <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="quantityDelta" name="quantityDelta" inputMode="decimal" defaultValue="1" required />
          <label className="mt-4 block text-sm font-medium" htmlFor="movementType">Movement type</label>
          <select className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="movementType" name="movementType" defaultValue="adjustment">
            <option value="adjustment">Adjustment</option>
            <option value="receipt">Goods receipt</option>
            <option value="stocktake">Stocktake</option>
            <option value="damage">Damage</option>
            <option value="wastage">Wastage</option>
            <option value="correction">Correction</option>
          </select>
          <label className="mt-4 block text-sm font-medium" htmlFor="reason">Reason</label>
          <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="reason" name="reason" required />
          <label className="mt-4 block text-sm font-medium" htmlFor="idempotencyKey">Idempotency key (optional)</label>
          <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="idempotencyKey" name="idempotencyKey" />
          <button className="button-primary mt-4" type="submit">Post movement</button>
        </form>
        <div>
          <h3 className="font-bold">Branch balances</h3>
          {balances?.length ? (
            <ul className="mt-3 grid gap-2">
              {balances.map((balance) => (
                <li className="rounded-lg border border-border p-3" key={`${balance.branch_id}-${balance.product_id}`}>
                  <p className="font-medium">{balance.quantity} base units</p>
                  <p className="text-xs break-all text-muted">{balance.product_id} · {balance.branch_id}</p>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-muted">No balances found.</p>}
        </div>
      </div>
    </section>
  );
}
