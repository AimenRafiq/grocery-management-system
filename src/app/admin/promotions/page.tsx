import { connection } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { publicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function PromotionsPage() {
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
  const [{ data: categories }, { data: promotions }] = await Promise.all([
    supabase.from("categories").select("id,name").eq("business_id", membership.business_id).eq("active", true),
    supabase.from("promotion_rules").select("id,name,rule_type,discount_percent,buy_quantity,get_quantity,active").eq("business_id", membership.business_id).order("name"),
  ]);

  async function createPromotion(formData: FormData) {
    "use server";
    const parsed = z.object({
      name: z.string().trim().min(3).max(120),
      categoryId: z.string().uuid(),
      discountPercent: z.string().regex(/^(?:100|[0-9]{1,2})(?:\.\d{1,2})?$/),
    }).safeParse({
      name: formData.get("name"),
      categoryId: formData.get("categoryId"),
      discountPercent: formData.get("discountPercent"),
    });
    if (!parsed.success) redirect("/admin/promotions?error=validation");
    const server = await createSupabaseServerClient();
    const { error } = await server.from("promotion_rules").insert({
      business_id: membership!.business_id,
      name: parsed.data.name,
      rule_type: "category_percent",
      category_id: parsed.data.categoryId,
      discount_percent: parsed.data.discountPercent,
      active: true,
    });
    if (error) redirect("/admin/promotions?error=database");
    redirect("/admin/promotions");
  }

  return (
    <section className="surface p-5 sm:p-6">
      <p className="text-sm font-medium text-brand">Promotions</p>
      <h2 className="mt-2 text-2xl font-bold">Deterministic category discounts</h2>
      <form action={createPromotion} className="mt-5 max-w-xl">
        <label className="block text-sm font-medium" htmlFor="name">Rule name</label>
        <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="name" name="name" required />
        <label className="mt-4 block text-sm font-medium" htmlFor="categoryId">Category</label>
        <select className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="categoryId" name="categoryId" required>
          <option value="">Select category</option>
          {categories?.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
        </select>
        <label className="mt-4 block text-sm font-medium" htmlFor="discountPercent">Discount percent</label>
        <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="discountPercent" name="discountPercent" inputMode="decimal" defaultValue="10" required />
        <button className="button-primary mt-6" type="submit">Create rule</button>
      </form>
      <div className="mt-6">
        <h3 className="font-bold">Active rules</h3>
        {promotions?.length ? (
          <ul className="mt-3 grid gap-2">
            {promotions.map((promotion) => (
              <li className="rounded-lg border border-border p-3" key={promotion.id}>
                <p className="font-medium">{promotion.name}</p>
                <p className="text-sm text-muted">{promotion.rule_type} · {promotion.discount_percent ?? 0}% · {promotion.active ? "Active" : "Inactive"}</p>
              </li>
            ))}
          </ul>
        ) : <p className="mt-3 text-muted">No promotions found.</p>}
      </div>
    </section>
  );
}
