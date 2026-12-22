import { redirect } from "next/navigation";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const resetSchema = z.object({ email: z.string().email() });

export default function ResetPasswordPage() {
  async function reset(formData: FormData) {
    "use server";

    const parsed = resetSchema.safeParse({ email: formData.get("email") });
    if (!parsed.success) redirect("/reset-password?sent=0");

    const supabase = await createSupabaseServerClient();
    await supabase.auth.resetPasswordForEmail(parsed.data.email, {
      redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"}/auth/callback`,
    });
    redirect("/reset-password?sent=1");
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-app px-4 py-8">
      <form action={reset} className="surface w-full max-w-md p-6">
        <h1 className="text-2xl font-bold">Reset password</h1>
        <label className="mt-6 block text-sm font-medium" htmlFor="email">Email</label>
        <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="email" name="email" type="email" required autoComplete="email" />
        <button className="button-primary mt-6 w-full" type="submit">Send reset link</button>
      </form>
    </main>
  );
}
