import { redirect } from "next/navigation";
import { connection } from "next/server";
import { z } from "zod";
import Link from "next/link";
import { publicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const onboardingSchema = z.object({
  businessName: z.string().trim().min(2).max(120),
  branchName: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(30).optional(),
  address: z.string().trim().max(300).optional(),
});

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await connection();
  if (
    !publicEnv.NEXT_PUBLIC_SUPABASE_URL ||
    !publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return (
      <main className="grid min-h-dvh place-items-center bg-app px-4">
        <div className="surface max-w-md p-6" role="alert">
          <p className="text-sm font-medium text-warning">Configuration required</p>
          <h1 className="mt-2 text-2xl font-bold">Supabase credentials are missing</h1>
          <Link className="button-secondary mt-6" href="/health">Check system health</Link>
        </div>
      </main>
    );
  }
  async function createBusiness(formData: FormData) {
    "use server";

    const parsed = onboardingSchema.safeParse({
      businessName: formData.get("businessName"),
      branchName: formData.get("branchName"),
      phone: formData.get("phone") || undefined,
      address: formData.get("address") || undefined,
    });
    if (!parsed.success) redirect("/onboarding?error=validation");

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) redirect("/login");

    const { error } = await supabase.rpc("create_business_with_owner", {
      p_business_name: parsed.data.businessName,
      p_branch_name: parsed.data.branchName,
      p_phone: parsed.data.phone ?? null,
      p_address: parsed.data.address ?? null,
    });
    if (error) redirect("/onboarding?error=database");

    redirect("/app");
  }

  return <OnboardingForm action={createBusiness} searchParams={searchParams} />;
}

async function OnboardingForm({
  action,
  searchParams,
}: {
  action: (formData: FormData) => Promise<void>;
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  return (
    <main className="grid min-h-dvh place-items-center bg-app px-4 py-8">
      <form action={action} className="surface w-full max-w-xl p-6">
        <p className="text-sm font-medium text-brand">Business setup</p>
        <h1 className="mt-2 text-2xl font-bold">Create your business</h1>
        {params.error ? (
          <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-error" role="alert">
            {params.error === "database"
              ? "The business could not be created. Check the database setup."
              : "Complete the required fields."}
          </p>
        ) : null}
        <label className="mt-6 block text-sm font-medium" htmlFor="businessName">Business name</label>
        <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="businessName" name="businessName" required />
        <label className="mt-4 block text-sm font-medium" htmlFor="branchName">First branch name</label>
        <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="branchName" name="branchName" required />
        <label className="mt-4 block text-sm font-medium" htmlFor="phone">Phone</label>
        <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="phone" name="phone" inputMode="tel" />
        <label className="mt-4 block text-sm font-medium" htmlFor="address">Address</label>
        <textarea className="mt-2 min-h-24 w-full rounded-lg border border-border px-3 py-2" id="address" name="address" />
        <button className="button-primary mt-6 w-full" type="submit">Create business</button>
      </form>
    </main>
  );
}
