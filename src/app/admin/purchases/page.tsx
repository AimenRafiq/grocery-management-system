import { connection } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { publicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function PurchasesPage() {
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
  const [{ data: branches }, { data: suppliers }, { data: products }, { data: units }, { data: receipts }] = await Promise.all([
    supabase.from("branches").select("id,name").eq("business_id", membership.business_id).eq("active", true),
    supabase.from("suppliers").select("id,name").eq("business_id", membership.business_id).eq("active", true),
    supabase.from("products").select("id,name,sku").eq("business_id", membership.business_id).eq("active", true),
    supabase.from("product_units").select("id,product_id,name,code").eq("business_id", membership.business_id).eq("active", true),
    supabase.from("purchase_receipts").select("id,receipt_number,status,subtotal,created_at").eq("business_id", membership.business_id).order("created_at", { ascending: false }).limit(100),
  ]);

  async function postReceipt(formData: FormData) {
    "use server";
    const parsed = z.object({
      branchId: z.string().uuid(),
      supplierId: z.string().uuid(),
      productId: z.string().uuid(),
      unitId: z.string().uuid(),
      quantity: z.string().regex(/^\d+(?:\.\d{1,6})?$/),
      unitCost: z.string().regex(/^\d+(?:\.\d{1,4})?$/),
      receiptNumber: z.string().trim().max(80).optional(),
    }).safeParse({
      branchId: formData.get("branchId"),
      supplierId: formData.get("supplierId"),
      productId: formData.get("productId"),
      unitId: formData.get("unitId"),
      quantity: formData.get("quantity"),
      unitCost: formData.get("unitCost"),
      receiptNumber: formData.get("receiptNumber") || undefined,
    });
    if (!parsed.success) redirect("/admin/purchases?error=validation");
    const server = await createSupabaseServerClient();
    const { error } = await server.rpc("post_purchase_receipt", {
      p_business_id: membership!.business_id,
      p_branch_id: parsed.data.branchId,
      p_supplier_id: parsed.data.supplierId,
      p_items: [{ product_id: parsed.data.productId, unit_id: parsed.data.unitId, quantity: parsed.data.quantity, unit_cost: parsed.data.unitCost }],
      p_idempotency_key: crypto.randomUUID(),
      p_receipt_number: parsed.data.receiptNumber ?? null,
    });
    if (error) redirect("/admin/purchases?error=database");
    redirect("/admin/purchases");
  }

  return (
    <section className="surface p-5 sm:p-6">
      <p className="text-sm font-medium text-brand">Purchases</p>
      <h2 className="mt-2 text-2xl font-bold">Goods received</h2>
      <form action={postReceipt} className="mt-5 max-w-xl">
        <label className="block text-sm font-medium" htmlFor="branchId">Branch</label>
        <select className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="branchId" name="branchId" required>
          <option value="">Select branch</option>
          {branches?.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
        </select>
        <label className="mt-4 block text-sm font-medium" htmlFor="supplierId">Supplier</label>
        <select className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="supplierId" name="supplierId" required>
          <option value="">Select supplier</option>
          {suppliers?.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}
        </select>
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
        <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="quantity" name="quantity" inputMode="decimal" defaultValue="1" required />
        <label className="mt-4 block text-sm font-medium" htmlFor="unitCost">Unit cost</label>
        <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="unitCost" name="unitCost" inputMode="decimal" defaultValue="0" required />
        <label className="mt-4 block text-sm font-medium" htmlFor="receiptNumber">Supplier receipt number</label>
        <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="receiptNumber" name="receiptNumber" />
        <button className="button-primary mt-6" type="submit">Post goods receipt</button>
      </form>
      <div className="mt-6">
        <h3 className="font-bold">Recent receipts</h3>
        {receipts?.length ? (
          <ul className="mt-3 grid gap-2">
            {receipts.map((receipt) => (
              <li className="rounded-lg border border-border p-3" key={receipt.id}>
                <p className="font-medium">{receipt.receipt_number || "No supplier reference"} · PKR {receipt.subtotal}</p>
                <p className="text-sm text-muted">{receipt.status}</p>
              </li>
            ))}
          </ul>
        ) : <p className="mt-3 text-muted">No goods receipts found.</p>}
      </div>
    </section>
  );
}
