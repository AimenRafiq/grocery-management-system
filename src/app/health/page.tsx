import Link from "next/link";
import { publicEnv } from "@/lib/env";

export default function HealthPage() {
  const supabaseConfigured = Boolean(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL &&
      publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );

  return (
    <main className="min-h-dvh bg-app px-4 py-8">
      <div className="surface mx-auto max-w-xl p-6">
        <p className="text-sm font-medium text-brand">System status</p>
        <h1 className="mt-2 text-2xl font-bold">Application health</h1>
        <dl className="mt-6 grid gap-3">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <dt className="text-muted">Application</dt>
            <dd className="font-bold text-success">Ready</dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-muted">Supabase configuration</dt>
            <dd className={supabaseConfigured ? "font-bold text-success" : "font-bold text-warning"}>
              {supabaseConfigured ? "Configured" : "Not configured"}
            </dd>
          </div>
        </dl>
        <Link className="button-secondary mt-6" href="/">Return to dashboard</Link>
      </div>
    </main>
  );
}
