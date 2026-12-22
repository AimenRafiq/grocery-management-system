# Demo Setup

## Local application

1. Copy `.env.example` to `.env.local`.
2. Configure a Supabase project URL and anon key.
3. Apply migrations in filename order.
4. Create a test auth user in Supabase.
5. Open `/login` and sign in.
6. Use `/onboarding` to create a demo business and first branch.

## Demo limitations

- `supabase/seed.sql` intentionally does not create real auth users or credentials.
- Provider events remain in sandbox/mock mode.
- Offline operations require a browser with IndexedDB and service-worker support.
- Free-tier Supabase uptime and backup limitations must be disclosed to owners.
