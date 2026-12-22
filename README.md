# Pakistan Grocery and Supermarket Management System

This project is being built phase-by-phase from
`antigravity_grocery_system_blueprint.md` (the source blueprint).

## Phase 0

The current foundation is a Next.js App Router, TypeScript and Tailwind CSS
application with a responsive shell, reusable color tokens, loading/error
states, environment validation and Supabase browser/server helpers.

No business workflow or authentication is implemented in this phase.

## Requirements

- Node.js 20 or newer
- npm
- Optional: Supabase project credentials for later phases

## Local setup

1. Copy the environment template:

   ```powers
   Copy-Item .env.example .env.local
   ```

2. Add Supabase project values to `.env.local` when available.
   Set `NEXT_PUBLIC_SITE_URL` to the local or deployed application URL.
3. Install and run:

   ```powers
   npm install
   npm run dev
   ```

4. Open `http://localhost:3000`.

The status page is available at `http://localhost:3000/health`.

## Available checks

```powers
npm run lint
npm run typecheck
npm run build
npm test
```

## Demo and operations

- Demo setup: `docs/demo.md`
- Backup and restore: `docs/restore-runbook.md`
- Go-live gates: `docs/go-live-checklist.md`

## Environment rules

- `.env.local` is ignored by Git.
- `.env.example` contains variable names only.
- Public `NEXT_PUBLIC_*` values are browser-safe.
- Never place a Supabase service-role key in browser code or this repository.
- Supabase credentials are only required when a feature invokes Supabase.
