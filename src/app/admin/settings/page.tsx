import { redirect } from "next/navigation";
import { connection } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const settingsSchema = z.object({
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(30).optional(),
  address: z.string().trim().max(300).optional(),
  locale: z.enum(["en", "ur"]),
});

export default async function AdminSettingsPage() {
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
  const { data: business } = await supabase
    .from("businesses")
    .select("name,phone,address,locale")
    .eq("id", membership.business_id)
    .maybeSingle();

  async function updateSettings(formData: FormData) {
    "use server";
    const parsed = settingsSchema.safeParse({
      name: formData.get("name"),
      phone: formData.get("phone") || undefined,
      address: formData.get("address") || undefined,
      locale: formData.get("locale"),
    });
    if (!parsed.success) redirect("/admin/settings?error=validation");
    const server = await createSupabaseServerClient();
    const { error } = await server.rpc("update_business_settings", {
      p_business_id: membership!.business_id,
      p_name: parsed.data.name,
      p_phone: parsed.data.phone ?? null,
      p_address: parsed.data.address ?? null,
      p_locale: parsed.data.locale,
    });
    if (error) redirect("/admin/settings?error=permission");
    redirect("/admin/settings");
  }

  return (
    <section className="surface min-h-72 p-5 sm:p-6">
      <p className="text-sm font-medium text-brand">Settings</p>
      <h2 className="mt-2 text-2xl font-bold">Business settings</h2>
      <form action={updateSettings} className="mt-5 max-w-xl">
        <label className="block text-sm font-medium" htmlFor="name">Business name</label>
        <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="name" name="name" defaultValue={business?.name ?? ""} required />
        <label className="mt-4 block text-sm font-medium" htmlFor="phone">Phone</label>
        <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="phone" name="phone" defaultValue={business?.phone ?? ""} />
        <label className="mt-4 block text-sm font-medium" htmlFor="address">Address</label>
        <textarea className="mt-2 min-h-24 w-full rounded-lg border border-border px-3 py-2" id="address" name="address" defaultValue={business?.address ?? ""} />
        <label className="mt-4 block text-sm font-medium" htmlFor="locale">Language</label>
        <select className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="locale" name="locale" defaultValue={business?.locale ?? "en"}>
          <option value="en">English</option>
          <option value="ur">Urdu / اردو</option>
        </select>
        <button className="button-primary mt-6" type="submit">Save settings</button>
      </form>
    </section>
  );
}
