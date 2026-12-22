import { connection } from "next/server";
import { redirect } from "next/navigation";
import { publicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function IntegrationsPage() {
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
  const [{ data: paymentEvents }, { data: taxEvents }] = await Promise.all([
    supabase.from("payment_provider_events").select("id,provider,environment,status,event_key,error_message,attempt_count,created_at").eq("business_id", membership.business_id).order("created_at", { ascending: false }).limit(100),
    supabase.from("tax_provider_events").select("id,provider,environment,status,event_key,error_message,attempt_count,created_at").eq("business_id", membership.business_id).order("created_at", { ascending: false }).limit(100),
  ]);

  return (
    <section className="surface p-5 sm:p-6">
      <p className="text-sm font-medium text-brand">Integrations</p>
      <h2 className="mt-2 text-2xl font-bold">Payment and tax provider status</h2>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <article className="rounded-lg border border-border p-4">
          <p className="font-bold">Payment providers</p>
          <p className="mt-2 text-sm text-muted">Mock sandbox adapter only. No real settlement or credentials are enabled.</p>
        </article>
        <article className="rounded-lg border border-border p-4">
          <p className="font-bold">Tax providers</p>
          <p className="mt-2 text-sm text-muted">Mock sandbox adapter only. This does not claim tax certification or compliance.</p>
        </article>
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div>
          <h3 className="font-bold">Payment events</h3>
          {paymentEvents?.length ? (
            <ul className="mt-3 grid gap-2">
              {paymentEvents.map((event) => (
                <li className="rounded-lg border border-border p-3" key={event.id}>
                  <p className="font-medium">{event.provider} · {event.environment} · {event.status}</p>
                  <p className="text-sm text-muted">{event.event_key} · Attempts {event.attempt_count}</p>
                  {event.error_message ? <p className="mt-1 text-sm text-error">{event.error_message}</p> : null}
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-muted">No payment events found.</p>}
        </div>
        <div>
          <h3 className="font-bold">Tax events</h3>
          {taxEvents?.length ? (
            <ul className="mt-3 grid gap-2">
              {taxEvents.map((event) => (
                <li className="rounded-lg border border-border p-3" key={event.id}>
                  <p className="font-medium">{event.provider} · {event.environment} · {event.status}</p>
                  <p className="text-sm text-muted">{event.event_key} · Attempts {event.attempt_count}</p>
                  {event.error_message ? <p className="mt-1 text-sm text-error">{event.error_message}</p> : null}
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-muted">No tax events found.</p>}
        </div>
      </div>
    </section>
  );
}
