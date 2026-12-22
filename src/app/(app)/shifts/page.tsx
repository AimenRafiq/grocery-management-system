import { connection } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { publicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function ShiftsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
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
  const [{ data: branches }, { data: activeShift }] = await Promise.all([
    supabase.from("branches").select("id,name").eq("business_id", membership.business_id).eq("active", true).order("name"),
    supabase.from("cashier_shifts").select("id,branch_id,opening_cash,opened_at").eq("cashier_id", user.id).eq("status", "open").maybeSingle(),
  ]);

  async function openShift(formData: FormData) {
    "use server";
    const parsed = z.object({
      branchId: z.string().uuid(),
      openingCash: z.string().regex(/^\d+(?:\.\d{1,4})?$/),
    }).safeParse({ branchId: formData.get("branchId"), openingCash: formData.get("openingCash") });
    if (!parsed.success) redirect("/shifts?error=validation");
    const server = await createSupabaseServerClient();
    const { error } = await server.rpc("open_cashier_shift", {
      p_business_id: membership!.business_id,
      p_branch_id: parsed.data.branchId,
      p_terminal_id: null,
      p_opening_cash: parsed.data.openingCash,
    });
    if (error) redirect("/shifts?error=shift");
    redirect("/shifts");
  }

  async function closeShift(formData: FormData) {
    "use server";
    const parsed = z.object({
      shiftId: z.string().uuid(),
      countedCash: z.string().regex(/^\d+(?:\.\d{1,4})?$/),
      reason: z.string().trim().min(3).max(300),
    }).safeParse({
      shiftId: formData.get("shiftId"),
      countedCash: formData.get("countedCash"),
      reason: formData.get("reason"),
    });
    if (!parsed.success) redirect("/shifts?error=validation");
    const server = await createSupabaseServerClient();
    const { error } = await server.rpc("close_cashier_shift", {
      p_shift_id: parsed.data.shiftId,
      p_counted_cash: parsed.data.countedCash,
      p_reason: parsed.data.reason,
    });
    if (error) redirect("/shifts?error=shift");
    redirect("/shifts");
  }

  const params = await searchParams;
  return (
    <section className="surface p-5 sm:p-6">
      <p className="text-sm font-medium text-brand">Cashier shift</p>
      <h2 className="mt-2 text-2xl font-bold">Open or close shift</h2>
      {params.error ? (
        <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-error" role="alert">The shift action could not be completed.</p>
      ) : null}
      {activeShift ? (
        <form action={closeShift} className="mt-5 max-w-xl">
          <input type="hidden" name="shiftId" value={activeShift.id} />
          <p className="rounded-lg border border-border p-3">
            Shift open since {new Date(activeShift.opened_at).toLocaleString("en-PK", { timeZone: "Asia/Karachi" })}
            · Opening cash PKR {activeShift.opening_cash}
          </p>
          <label className="mt-4 block text-sm font-medium" htmlFor="countedCash">Counted cash</label>
          <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="countedCash" name="countedCash" inputMode="decimal" defaultValue="0" required />
          <label className="mt-4 block text-sm font-medium" htmlFor="reason">Close reason</label>
          <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="reason" name="reason" required />
          <button className="button-primary mt-6" type="submit">Close shift</button>
        </form>
      ) : (
        <form action={openShift} className="mt-5 max-w-xl">
          <label className="block text-sm font-medium" htmlFor="branchId">Branch</label>
          <select className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="branchId" name="branchId" required>
            <option value="">Select branch</option>
            {branches?.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
          </select>
          <label className="mt-4 block text-sm font-medium" htmlFor="openingCash">Opening cash</label>
          <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="openingCash" name="openingCash" inputMode="decimal" defaultValue="0" required />
          <button className="button-primary mt-6" type="submit">Open shift</button>
        </form>
      )}
    </section>
  );
}
