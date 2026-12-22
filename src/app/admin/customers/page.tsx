import { connection } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { publicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function CustomersPage() {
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
  const { data: customers } = await supabase
    .from("customers")
    .select("id,name,phone,address,credit_limit,active")
    .eq("business_id", membership.business_id)
    .order("name");
  const { data: ledger } = await supabase
    .from("customer_ledger_entries")
    .select("id,customer_id,entry_type,debit,credit,balance_after,due_date,reason,created_at")
    .eq("business_id", membership.business_id)
    .order("created_at", { ascending: false })
    .limit(100);

  async function createCustomer(formData: FormData) {
    "use server";
    const parsed = z.object({
      name: z.string().trim().min(2).max(120),
      phone: z.string().trim().max(30).optional(),
      address: z.string().trim().max(300).optional(),
      creditLimit: z.string().regex(/^\d+(?:\.\d{1,4})?$/),
    }).safeParse({
      name: formData.get("name"),
      phone: formData.get("phone") || undefined,
      address: formData.get("address") || undefined,
      creditLimit: formData.get("creditLimit"),
    });
    if (!parsed.success) redirect("/admin/customers?error=validation");
    const server = await createSupabaseServerClient();
    const { error } = await server.rpc("create_customer", {
      p_business_id: membership!.business_id,
      p_name: parsed.data.name,
      p_phone: parsed.data.phone ?? null,
      p_address: parsed.data.address ?? null,
      p_credit_limit: parsed.data.creditLimit,
    });
    if (error) redirect("/admin/customers?error=database");
    redirect("/admin/customers");
  }

  async function postPayment(formData: FormData) {
    "use server";
    const parsed = z.object({
      customerId: z.string().uuid(),
      amount: z.string().regex(/^\d+(?:\.\d{1,4})?$/),
      reason: z.string().trim().min(3).max(300),
    }).safeParse({
      customerId: formData.get("customerId"),
      amount: formData.get("amount"),
      reason: formData.get("reason"),
    });
    if (!parsed.success) redirect("/admin/customers?error=validation");
    const server = await createSupabaseServerClient();
    const { error } = await server.rpc("post_customer_entry", {
      p_customer_id: parsed.data.customerId,
      p_entry_type: "payment",
      p_debit: "0",
      p_credit: parsed.data.amount,
      p_due_date: null,
      p_reference_type: "payment",
      p_reference_id: null,
      p_reason: parsed.data.reason,
    });
    if (error) redirect("/admin/customers?error=database");
    redirect("/admin/customers");
  }

  return (
    <section className="surface p-5 sm:p-6">
      <p className="text-sm font-medium text-brand">Customers &amp; Khata</p>
      <h2 className="mt-2 text-2xl font-bold">Customer accounts</h2>
      <div className="mt-5 grid gap-6 lg:grid-cols-2">
        <form action={createCustomer} className="rounded-lg border border-border p-4">
          <h3 className="font-bold">Create customer</h3>
          <label className="mt-4 block text-sm font-medium" htmlFor="name">Name</label>
          <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="name" name="name" required />
          <label className="mt-4 block text-sm font-medium" htmlFor="phone">Phone</label>
          <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="phone" name="phone" inputMode="tel" />
          <label className="mt-4 block text-sm font-medium" htmlFor="address">Address</label>
          <textarea className="mt-2 min-h-20 w-full rounded-lg border border-border px-3 py-2" id="address" name="address" />
          <label className="mt-4 block text-sm font-medium" htmlFor="creditLimit">Credit limit</label>
          <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="creditLimit" name="creditLimit" defaultValue="0" required />
          <button className="button-primary mt-4" type="submit">Create customer</button>
        </form>
        <form action={postPayment} className="rounded-lg border border-border p-4">
          <h3 className="font-bold">Record customer payment</h3>
          <label className="mt-4 block text-sm font-medium" htmlFor="customerId">Customer</label>
          <select className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="customerId" name="customerId" required>
            <option value="">Select customer</option>
            {customers?.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}
          </select>
          <label className="mt-4 block text-sm font-medium" htmlFor="amount">Amount</label>
          <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="amount" name="amount" inputMode="decimal" required />
          <label className="mt-4 block text-sm font-medium" htmlFor="reason">Reason</label>
          <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="reason" name="reason" required />
          <button className="button-primary mt-4" type="submit">Record payment</button>
        </form>
      </div>
      <div className="mt-6">
        <h3 className="font-bold">Customer directory</h3>
        {customers?.length ? (
          <ul className="mt-3 grid gap-2 md:grid-cols-2">
            {customers.map((customer) => (
              <li className="rounded-lg border border-border p-3" key={customer.id}>
                <p className="font-medium">{customer.name}</p>
                <p className="text-sm text-muted">{customer.phone || "No phone"} · Credit limit PKR {customer.credit_limit}</p>
              </li>
            ))}
          </ul>
        ) : <p className="mt-3 text-muted">No customers found.</p>}
      </div>
      <div className="mt-6">
        <h3 className="font-bold">Recent ledger entries</h3>
        {ledger?.length ? (
          <ul className="mt-3 grid gap-2">
            {ledger.map((entry) => (
              <li className="rounded-lg border border-border p-3" key={entry.id}>
                <div className="flex justify-between gap-2">
                  <p className="font-medium">{entry.entry_type}</p>
                  <p>Debit PKR {entry.debit} · Credit PKR {entry.credit}</p>
                </div>
                <p className="mt-1 text-sm text-muted">Balance PKR {entry.balance_after} · {entry.reason || "No reason"}</p>
              </li>
            ))}
          </ul>
        ) : <p className="mt-3 text-muted">No ledger entries found.</p>}
      </div>
    </section>
  );
}
