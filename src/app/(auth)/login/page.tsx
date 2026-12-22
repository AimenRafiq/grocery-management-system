import { redirect } from "next/navigation";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  async function login(formData: FormData) {
    "use server";

    const parsed = loginSchema.safeParse({
      email: formData.get("email"),
      password: formData.get("password"),
    });
    if (!parsed.success) {
      redirect("/login?error=invalid");
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signInWithPassword(parsed.data);
    if (error) {
      redirect("/login?error=credentials");
    }
    redirect("/app");
  }

  return (
    <LoginForm login={login} searchParams={searchParams} />
  );
}

async function LoginForm({
  login,
  searchParams,
}: {
  login: (formData: FormData) => Promise<void>;
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  return (
    <main className="grid min-h-dvh place-items-center bg-app px-4 py-8">
      <form action={login} className="surface w-full max-w-md p-6">
        <p className="text-sm font-medium text-brand">Grocery POS</p>
        <h1 className="mt-2 text-2xl font-bold">Sign in</h1>
        {params.error ? (
          <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-error" role="alert">
            {params.error === "credentials"
              ? "Email or password is incorrect."
              : "Enter a valid email and password."}
          </p>
        ) : null}
        <label className="mt-6 block text-sm font-medium" htmlFor="email">Email</label>
        <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="email" name="email" type="email" required autoComplete="email" />
        <label className="mt-4 block text-sm font-medium" htmlFor="password">Password</label>
        <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="password" name="password" type="password" required autoComplete="current-password" />
        <button className="button-primary mt-6 w-full" type="submit">Sign in</button>
        <a className="mt-4 block text-center text-sm font-medium text-brand" href="/reset-password">Forgot password?</a>
      </form>
    </main>
  );
}
