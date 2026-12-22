import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function AuditLogPage() {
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
  const { data: events } = await supabase
    .from("audit_logs")
    .select("id,action,entity,entity_id,reason,created_at,actor_id")
    .eq("business_id", membership.business_id)
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <section className="surface min-h-72 p-5 sm:p-6">
      <p className="text-sm font-medium text-brand">Audit log</p>
      <h2 className="mt-2 text-2xl font-bold">Sensitive action history</h2>
      {events?.length ? (
        <ul className="mt-5 grid gap-2">
          {events.map((event) => (
            <li className="rounded-lg border border-border p-3" key={event.id}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-medium">{event.action} · {event.entity}</p>
                <time className="text-xs text-muted" dateTime={event.created_at}>
                  {new Date(event.created_at).toLocaleString("en-PK", { timeZone: "Asia/Karachi" })}
                </time>
              </div>
              {event.reason ? <p className="mt-1 text-sm text-muted">{event.reason}</p> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-5 text-muted">No audit events found.</p>
      )}
    </section>
  );
}
