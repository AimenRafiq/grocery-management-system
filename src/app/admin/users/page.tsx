import { redirect } from "next/navigation";
import { connection } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const roleSchema = z.object({
  userId: z.string().uuid(),
  role: z.enum(["business_owner", "branch_manager", "cashier", "inventory_staff", "accountant"]),
  reason: z.string().trim().min(3).max(300),
});

export default async function AdminUsersPage() {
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

  const { data: members } = await supabase
    .from("business_members")
    .select("user_id,role,active")
    .eq("business_id", membership.business_id)
    .order("role");

  async function assignRole(formData: FormData) {
    "use server";
    const parsed = roleSchema.safeParse({
      userId: formData.get("userId"),
      role: formData.get("role"),
      reason: formData.get("reason"),
    });
    if (!parsed.success) redirect("/admin/users?error=validation");
    const server = await createSupabaseServerClient();
    const { error } = await server.rpc("assign_business_member", {
      p_business_id: membership!.business_id,
      p_user_id: parsed.data.userId,
      p_role: parsed.data.role,
      p_reason: parsed.data.reason,
    });
    if (error) redirect("/admin/users?error=permission");
    redirect("/admin/users");
  }

  return (
    <section className="surface min-h-72 p-5 sm:p-6">
      <p className="text-sm font-medium text-brand">Users &amp; Roles</p>
      <h2 className="mt-2 text-2xl font-bold">Staff access</h2>
      <div className="mt-5 grid gap-6 lg:grid-cols-2">
        <form action={assignRole} className="rounded-lg border border-border p-4">
          <h3 className="font-bold">Assign role to existing profile</h3>
          <label className="mt-4 block text-sm font-medium" htmlFor="userId">User UUID</label>
          <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="userId" name="userId" required />
          <label className="mt-4 block text-sm font-medium" htmlFor="role">Role</label>
          <select className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="role" name="role" defaultValue="cashier">
            <option value="cashier">Cashier</option>
            <option value="branch_manager">Branch Manager</option>
            <option value="inventory_staff">Inventory / Purchase Staff</option>
            <option value="accountant">Accountant</option>
            <option value="business_owner">Business Owner</option>
          </select>
          <label className="mt-4 block text-sm font-medium" htmlFor="reason">Reason</label>
          <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="reason" name="reason" required />
          <button className="button-primary mt-4" type="submit">Assign role</button>
        </form>
        <div>
          <h3 className="font-bold">Current members</h3>
          {members?.length ? (
            <ul className="mt-3 grid gap-2">
              {members.map((member) => (
                <li className="rounded-lg border border-border p-3" key={member.user_id}>
                  <p className="font-medium">{member.role}</p>
                  <p className="text-xs break-all text-muted">{member.user_id}</p>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-muted">No members found.</p>}
        </div>
      </div>
      <p className="mt-5 text-sm text-muted">
        New-account invitations require a Supabase service-role server endpoint and are not enabled until credentials are configured.
      </p>
    </section>
  );
}
