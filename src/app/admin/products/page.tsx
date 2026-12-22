import { connection } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { publicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const productSchema = z.object({
  name: z.string().trim().min(2).max(160),
  sku: z.string().trim().min(1).max(80),
  brand: z.string().trim().max(120).optional(),
  reorderPoint: z.string().regex(/^\d+(?:\.\d{1,6})?$/),
});

const baseUnitSchema = z.object({
  productId: z.string().uuid(),
  name: z.string().trim().min(1).max(40),
  code: z.string().trim().min(1).max(20),
  conversionFactor: z.string().regex(/^\d+(?:\.\d{1,6})?$/).refine((v) => Number(v) > 0),
});

export default async function AdminProductsPage() {
  await connection();
  if (!publicEnv.NEXT_PUBLIC_SUPABASE_URL || !publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return <ConfigurationNotice />;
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

  const [{ data: products }, { data: categories }] = await Promise.all([
    supabase.from("products").select("id,name,sku,brand,active,reorder_point").eq("business_id", membership.business_id).order("name").limit(200),
    supabase.from("categories").select("id,name").eq("business_id", membership.business_id).eq("active", true).order("name"),
  ]);

  async function createProduct(formData: FormData) {
    "use server";
    const parsed = productSchema.safeParse({
      name: formData.get("name"),
      sku: formData.get("sku"),
      brand: formData.get("brand") || undefined,
      reorderPoint: formData.get("reorderPoint"),
    });
    if (!parsed.success) redirect("/admin/products?error=validation");
    const server = await createSupabaseServerClient();
    const { data: { user } } = await server.auth.getUser();
    if (!user) redirect("/login");
    const { data: membershipData } = await server
      .from("business_members")
      .select("business_id")
      .eq("user_id", user.id)
      .eq("active", true)
      .maybeSingle();
    if (!membershipData) redirect("/onboarding");
    const categoryId = formData.get("categoryId");
    const { error } = await server.rpc("create_product", {
      p_business_id: membershipData.business_id,
      p_category_id: typeof categoryId === "string" && categoryId ? categoryId : null,
      p_name: parsed.data.name,
      p_sku: parsed.data.sku,
      p_brand: parsed.data.brand ?? null,
      p_description: null,
      p_reorder_point: parsed.data.reorderPoint,
    });
    if (error) redirect("/admin/products?error=database");
    redirect("/admin/products");
  }

  async function addBaseUnit(formData: FormData) {
    "use server";
    const parsed = baseUnitSchema.safeParse({
      productId: formData.get("productId"),
      name: formData.get("unitName"),
      code: formData.get("unitCode"),
      conversionFactor: formData.get("conversionFactor"),
    });
    if (!parsed.success) redirect("/admin/products?error=validation");
    const server = await createSupabaseServerClient();
    const { data: { user } } = await server.auth.getUser();
    if (!user) redirect("/login");
    const { data: membershipData } = await server
      .from("business_members")
      .select("business_id")
      .eq("user_id", user.id)
      .eq("active", true)
      .maybeSingle();
    if (!membershipData) redirect("/onboarding");
    const { error } = await server.rpc("add_product_unit", {
      p_business_id: membershipData.business_id,
      p_product_id: parsed.data.productId,
      p_name: parsed.data.name,
      p_code: parsed.data.code,
      p_conversion_factor: parsed.data.conversionFactor,
      p_is_base_unit: true,
    });
    if (error) redirect("/admin/products?error=database");
    redirect("/admin/products");
  }

  return (
    <section className="surface min-h-72 p-5 sm:p-6">
      <p className="text-sm font-medium text-brand">Products</p>
      <h2 className="mt-2 text-2xl font-bold">Product catalogue</h2>
      <div className="mt-5 grid gap-6 lg:grid-cols-2">
        <form action={createProduct} className="rounded-lg border border-border p-4">
          <h3 className="font-bold">Create product</h3>
          <label className="mt-4 block text-sm font-medium" htmlFor="name">Name</label>
          <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="name" name="name" required />
          <label className="mt-4 block text-sm font-medium" htmlFor="sku">SKU</label>
          <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="sku" name="sku" required />
          <label className="mt-4 block text-sm font-medium" htmlFor="brand">Brand</label>
          <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="brand" name="brand" />
          <label className="mt-4 block text-sm font-medium" htmlFor="categoryId">Category</label>
          <select className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="categoryId" name="categoryId" defaultValue="">
            <option value="">Uncategorized</option>
            {categories?.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
          <label className="mt-4 block text-sm font-medium" htmlFor="reorderPoint">Reorder point</label>
          <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="reorderPoint" name="reorderPoint" inputMode="decimal" defaultValue="0" required />
          <button className="button-primary mt-4" type="submit">Create product</button>
        </form>
        <form action={addBaseUnit} className="rounded-lg border border-border p-4">
          <h3 className="font-bold">Set base unit</h3>
          <label className="mt-4 block text-sm font-medium" htmlFor="productId">Product</label>
          <select className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="productId" name="productId" required>
            <option value="">Select product</option>
            {products?.map((product) => <option key={product.id} value={product.id}>{product.name} ({product.sku})</option>)}
          </select>
          <label className="mt-4 block text-sm font-medium" htmlFor="unitName">Unit name</label>
          <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="unitName" name="unitName" defaultValue="Piece" required />
          <label className="mt-4 block text-sm font-medium" htmlFor="unitCode">Unit code</label>
          <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="unitCode" name="unitCode" defaultValue="PCS" required />
          <label className="mt-4 block text-sm font-medium" htmlFor="conversionFactor">Base conversion factor</label>
          <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="conversionFactor" name="conversionFactor" inputMode="decimal" defaultValue="1" required />
          <button className="button-primary mt-4" type="submit">Set base unit</button>
        </form>
      </div>
      <div className="mt-6">
        <h3 className="font-bold">Existing products</h3>
        {products?.length ? (
          <ul className="mt-3 grid gap-2 md:grid-cols-2">
            {products.map((product) => (
              <li className="rounded-lg border border-border p-3" key={product.id}>
                <p className="font-medium">{product.name}</p>
                <p className="text-sm text-muted">{product.sku} · {product.brand || "No brand"} · {product.active ? "Active" : "Inactive"}</p>
              </li>
            ))}
          </ul>
        ) : <p className="mt-3 text-muted">No products found.</p>}
      </div>
    </section>
  );
}

function ConfigurationNotice() {
  return (
    <section className="surface p-6" role="alert">
      <p className="font-medium text-warning">Supabase credentials are missing</p>
    </section>
  );
}
