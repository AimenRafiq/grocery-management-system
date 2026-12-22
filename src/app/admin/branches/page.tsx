import { redirect } from "next/navigation";
import { connection } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const branchSchema = z.object({
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().max(30).optional(),
  address: z.string().trim().max(300).optional(),
  phone: z.string().trim().max(30).optional(),
});

export default async function AdminBranchesPage() {
  await connection();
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

  const { data: branches } = await supabase
    .from("branches")
    .select("id,name,code,address,phone,active")
    .eq("business_id", membership.business_id)
    .order("name");

  async function createBranch(formData: FormData) {
    "use server";
    const parsed = branchSchema.safeParse({
      name: formData.get("name"),
      code: formData.get("code") || undefined,
      address: formData.get("address") || undefined,
      phone: formData.get("phone") || undefined,
    });
    if (!parsed.success) redirect("/admin/branches?error=validation");

    const server = await createSupabaseServerClient();
    const { error } = await server.rpc("create_branch", {
      p_business_id: membership!.business_id,
      p_name: parsed.data.name,
      p_code: parsed.data.code ?? null,
      p_address: parsed.data.address ?? null,
      p_phone: parsed.data.phone ?? null,
    });
    if (error) redirect("/admin/branches?error=permission");
    redirect("/admin/branches");
  }

  return (
    <section className="surface min-h-72 p-5 sm:p-6">
      <p className="text-sm font-medium text-brand">Branches</p>
      <h2 className="mt-2 text-2xl font-bold">Branch directory</h2>
      <div className="mt-5 grid gap-6 lg:grid-cols-2">
        <form action={createBranch} className="rounded-lg border border-border p-4">
          <h3 className="font-bold">Add branch</h3>
          <label className="mt-4 block text-sm font-medium" htmlFor="name">Name</label>
          <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="name" name="name" required />
          <label className="mt-4 block text-sm font-medium" htmlFor="code">Code</label>
          <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="code" name="code" />
          <label className="mt-4 block text-sm font-medium" htmlFor="phone">Phone</label>
          <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="phone" name="phone" />
          <label className="mt-4 block text-sm font-medium" htmlFor="address">Address</label>
          <textarea className="mt-2 min-h-20 w-full rounded-lg border border-border px-3 py-2" id="address" name="address" />
          <button className="button-primary mt-4" type="submit">Create branch</button>
        </form>
        <div>
          <h3 className="font-bold">Existing branches</h3>
          {branches?.length ? (
            <ul className="mt-3 grid gap-2">
              {branches.map((branch) => (
                <li className="rounded-lg border border-border p-3" key={branch.id}>
                  <p className="font-medium">{branch.name}</p>
                  <p className="text-sm text-muted">{branch.code || "No code"} · {branch.active ? "Active" : "Inactive"}</p>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-muted">No branches found.</p>}
        </div>
      </div>
    </section>
  );
}
