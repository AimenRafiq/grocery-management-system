create table public.payment_provider_events (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  sale_id uuid references public.sales(id) on delete restrict,
  provider text not null,
  environment text not null default 'sandbox',
  event_key text not null,
  status text not null default 'queued',
  request_payload jsonb not null default '{}'::jsonb,
  response_payload jsonb,
  error_message text,
  attempt_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint payment_provider_environment check (environment in ('sandbox', 'production')),
  constraint payment_provider_status check (status in ('queued', 'processing', 'confirmed', 'failed')),
  unique (business_id, provider, event_key)
);

create table public.tax_provider_events (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  sale_id uuid references public.sales(id) on delete restrict,
  provider text not null,
  environment text not null default 'sandbox',
  event_key text not null,
  status text not null default 'queued',
  request_payload jsonb not null default '{}'::jsonb,
  response_payload jsonb,
  error_message text,
  attempt_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tax_provider_environment check (environment in ('sandbox', 'production')),
  constraint tax_provider_status check (status in ('queued', 'processing', 'confirmed', 'failed'))
);

create unique index tax_provider_event_idempotency_idx
  on public.tax_provider_events(business_id, provider, event_key);

create index payment_provider_events_status_idx
  on public.payment_provider_events(business_id, status, created_at);
create index tax_provider_events_status_idx
  on public.tax_provider_events(business_id, status, created_at);

alter table public.payment_provider_events enable row level security;
alter table public.tax_provider_events enable row level security;

create policy payment_provider_events_authorized on public.payment_provider_events
  for select using (
    public.business_role(business_id) in ('business_owner', 'branch_manager', 'accountant')
  );
create policy tax_provider_events_authorized on public.tax_provider_events
  for select using (
    public.business_role(business_id) in ('business_owner', 'branch_manager', 'accountant')
  );
