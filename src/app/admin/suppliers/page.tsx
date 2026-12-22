import { connection } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { publicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function SuppliersPage() {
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
  const { data: suppliers } = await supabase
    .from("suppliers")
    .select("id,name,phone,address,active")
    .eq("business_id", membership.business_id)
    .order("name");

  async function createSupplier(formData: FormData) {
    "use server";
    const parsed = z.object({
      name: z.string().trim().min(2).max(120),
      phone: z.string().trim().max(30).optional(),
      address: z.string().trim().max(300).optional(),
    }).safeParse({
      name: formData.get("name"),
      phone: formData.get("phone") || undefined,
      address: formData.get("address") || undefined,
    });
    if (!parsed.success) redirect("/admin/suppliers?error=validation");
    const server = await createSupabaseServerClient();
    const { error } = await server.rpc("create_supplier", {
      p_business_id: membership!.business_id,
      p_name: parsed.data.name,
      p_phone: parsed.data.phone ?? null,
      p_address: parsed.data.address ?? null,
    });
    if (error) redirect("/admin/suppliers?error=database");
    redirect("/admin/suppliers");
  }

  return (
    <section className="surface p-5 sm:p-6">
      <p className="text-sm font-medium text-brand">Purchases &amp; Suppliers</p>
      <h2 className="mt-2 text-2xl font-bold">Supplier directory</h2>
      <form action={createSupplier} className="mt-5 max-w-xl rounded-lg border border-border p-4">
        <label className="block text-sm font-medium" htmlFor="name">Supplier name</label>
        <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="name" name="name" required />
        <label className="mt-4 block text-sm font-medium" htmlFor="phone">Phone</label>
        <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="phone" name="phone" inputMode="tel" />
        <label className="mt-4 block text-sm font-medium" htmlFor="address">Address</label>
        <textarea className="mt-2 min-h-20 w-full rounded-lg border border-border px-3 py-2" id="address" name="address" />
        <button className="button-primary mt-4" type="submit">Create supplier</button>
      </form>
      <div className="mt-6">
        <h3 className="font-bold">Existing suppliers</h3>
        {suppliers?.length ? (
          <ul className="mt-3 grid gap-2 md:grid-cols-2">
            {suppliers.map((supplier) => (
              <li className="rounded-lg border border-border p-3" key={supplier.id}>
                <p className="font-medium">{supplier.name}</p>
                <p className="text-sm text-muted">{supplier.phone || "No phone"} · {supplier.active ? "Active" : "Inactive"}</p>
              </li>
            ))}
          </ul>
        ) : <p className="mt-3 text-muted">No suppliers found.</p>}
      </div>
    </section>
  );
}
