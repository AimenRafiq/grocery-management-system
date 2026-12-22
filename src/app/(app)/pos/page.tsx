import { connection } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { publicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import PosCheckout from "@/components/pos/pos-checkout";

const saleSchema = z.object({
  branchId: z.string().uuid(),
  terminalId: z.string().uuid().optional(),
  shiftId: z.string().uuid().optional(),
  items: z.string(),
  payments: z.string(),
  idempotencyKey: z.string().min(1).max(100),
});

export default async function PosPage() {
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

  const [{ data: branches }, { data: products }, { data: units }, { data: shift }, { data: prices }] = await Promise.all([
    supabase.from("branches").select("id,name").eq("business_id", membership.business_id).eq("active", true).order("name"),
    supabase.from("products").select("id,name,sku").eq("business_id", membership.business_id).eq("active", true).order("name"),
    supabase.from("product_units").select("id,product_id,name,code,conversion_factor").eq("business_id", membership.business_id).eq("active", true),
    supabase.from("cashier_shifts").select("id,branch_id").eq("cashier_id", user.id).eq("status", "open").maybeSingle(),
    supabase.from("price_history").select("product_id,unit_id,selling_price,effective_from").eq("business_id", membership.business_id).order("effective_from", { ascending: false }).limit(500),
  ]);

  async function postSale(formData: FormData) {
    "use server";
    const parsed = saleSchema.safeParse({
      branchId: formData.get("branchId"),
      terminalId: formData.get("terminalId") || undefined,
      shiftId: formData.get("shiftId") || undefined,
      items: formData.get("items"),
      payments: formData.get("payments"),
      idempotencyKey: formData.get("idempotencyKey"),
    });
    if (!parsed.success) redirect("/pos?error=validation");
    const items = z.array(z.object({
      product_id: z.string().uuid(),
      unit_id: z.string().uuid(),
      quantity: z.number().positive(),
      unit_price: z.string(),
      discount: z.string(),
      tax: z.string(),
      cost_basis: z.string(),
    })).safeParse(JSON.parse(parsed.data.items));
    const payments = z.array(z.object({
      method_code: z.string(),
      amount: z.string(),
      reference: z.string().nullable(),
    })).safeParse(JSON.parse(parsed.data.payments));
    if (!items.success || !payments.success) redirect("/pos?error=validation");
    const server = await createSupabaseServerClient();
    const { error } = await server.rpc("post_sale", {
      p_business_id: membership!.business_id,
      p_branch_id: parsed.data.branchId,
      p_terminal_id: parsed.data.terminalId ?? null,
      p_shift_id: parsed.data.shiftId ?? null,
      p_items: items.data,
      p_payments: payments.data,
      p_idempotency_key: parsed.data.idempotencyKey,
    });
    if (error) redirect("/pos?error=sale");
    redirect("/pos?complete=1");
  }

  const branchId = branches?.[0]?.id ?? shift?.branch_id ?? "";
  const productsWithPrices = (products ?? []).map((product) => ({
    ...product,
    selling_price: String(prices?.find((price) => price.product_id === product.id)?.selling_price ?? "0"),
  }));
  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-brand">Point of Sale</p>
          <h2 className="text-2xl font-bold">Cash register</h2>
        </div>
        <a className="button-secondary" href="/shifts">Shifts</a>
      </div>
      {branchId ? (
        <PosCheckout
          products={productsWithPrices}
          units={(units ?? []).map((unit) => ({ ...unit, conversion_factor: String(unit.conversion_factor) }))}
          branchId={branchId}
          terminalId={null}
          shiftId={shift?.id ?? null}
          businessId={membership.business_id}
          postSale={postSale}
        />
      ) : <p className="surface p-5 text-muted">Create a branch before using POS.</p>}
    </div>
  );
}
