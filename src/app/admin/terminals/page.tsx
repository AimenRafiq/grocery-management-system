import { connection } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { publicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function TerminalsPage() {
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
  const [{ data: branches }, { data: terminals }] = await Promise.all([
    supabase.from("branches").select("id,name").eq("business_id", membership.business_id).eq("active", true),
    supabase.from("terminals").select("id,name,branch_id,active").eq("business_id", membership.business_id).order("name"),
  ]);

  async function createTerminal(formData: FormData) {
    "use server";
    const parsed = z.object({ branchId: z.string().uuid(), name: z.string().trim().min(2).max(80) }).safeParse({
      branchId: formData.get("branchId"),
      name: formData.get("name"),
    });
    if (!parsed.success) redirect("/admin/terminals?error=validation");
    const server = await createSupabaseServerClient();
    const { error } = await server.from("terminals").insert({
      business_id: membership!.business_id,
      branch_id: parsed.data.branchId,
      name: parsed.data.name,
      active: true,
    });
    if (error) redirect("/admin/terminals?error=database");
    redirect("/admin/terminals");
  }

  return (
    <section className="surface p-5 sm:p-6">
      <p className="text-sm font-medium text-brand">Terminals</p>
      <h2 className="mt-2 text-2xl font-bold">POS terminal records</h2>
      <form action={createTerminal} className="mt-5 max-w-xl">
        <label className="block text-sm font-medium" htmlFor="branchId">Branch</label>
        <select className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="branchId" name="branchId" required>
          <option value="">Select branch</option>
          {branches?.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
        </select>
        <label className="mt-4 block text-sm font-medium" htmlFor="name">Terminal name</label>
        <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="name" name="name" required />
        <button className="button-primary mt-6" type="submit">Create terminal</button>
      </form>
      <div className="mt-6">
        <h3 className="font-bold">Registered terminals</h3>
        {terminals?.length ? (
          <ul className="mt-3 grid gap-2">
            {terminals.map((terminal) => (
              <li className="rounded-lg border border-border p-3" key={terminal.id}>
                <p className="font-medium">{terminal.name}</p>
                <p className="text-sm text-muted">{terminal.active ? "Active" : "Inactive"}</p>
              </li>
            ))}
          </ul>
        ) : <p className="mt-3 text-muted">No terminals found.</p>}
      </div>
    </section>
  );
}
