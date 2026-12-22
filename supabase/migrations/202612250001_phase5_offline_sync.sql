create table public.offline_sync_operations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete restrict,
  operation_id text not null,
  operation_type text not null,
  payload jsonb not null,
  status text not null default 'pending',
  attempt_count integer not null default 0,
  server_entity_id text,
  conflict_reason text,
  last_error text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint offline_sync_status check (
    status in ('pending', 'processing', 'synced', 'conflict', 'failed')
  ),
  unique (business_id, operation_id)
);

create index offline_sync_pending_idx
  on public.offline_sync_operations(business_id, status, created_at);

alter table public.offline_sync_operations enable row level security;

create policy offline_sync_assigned on public.offline_sync_operations
  for select using (
    public.is_business_member(business_id)
    and (
      created_by = auth.uid()
      or public.business_role(business_id) in ('business_owner', 'branch_manager')
    )
  );

create or replace function public.enqueue_offline_operation(
  p_business_id uuid,
  p_branch_id uuid,
  p_operation_id text,
  p_operation_type text,
  p_payload jsonb
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if public.is_business_member(p_business_id) is false then
    raise exception 'Permission denied';
  end if;
  if p_operation_type not in ('post_sale') then
    raise exception 'Unsupported offline operation';
  end if;
  if nullif(trim(p_operation_id), '') is null then
    raise exception 'Operation id is required';
  end if;

  insert into public.offline_sync_operations (
    business_id, branch_id, operation_id, operation_type, payload, created_by
  ) values (
    p_business_id, p_branch_id, p_operation_id, p_operation_type, p_payload, auth.uid()
  )
  on conflict (business_id, operation_id)
  do update set
    payload = excluded.payload,
    updated_at = now()
  returning id into v_id;
  return v_id;
end;
$$;
grant execute on function public.enqueue_offline_operation(uuid, uuid, text, text, jsonb) to authenticated;

create or replace function public.complete_offline_operation(
  p_business_id uuid,
  p_operation_id text,
  p_status text,
  p_server_entity_id text default null,
  p_error text default null
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_status not in ('synced', 'conflict', 'failed', 'processing', 'pending') then
    raise exception 'Invalid sync status';
  end if;
  if public.is_business_member(p_business_id) is false then
    raise exception 'Permission denied';
  end if;
  update public.offline_sync_operations
  set status = p_status,
      server_entity_id = nullif(p_server_entity_id, ''),
      conflict_reason = case when p_status = 'conflict' then nullif(p_error, '') else null end,
      last_error = case when p_status in ('failed', 'conflict') then nullif(p_error, '') else null end,
      attempt_count = attempt_count + case when p_status in ('processing', 'failed') then 1 else 0 end,
      updated_at = now()
  where business_id = p_business_id
    and operation_id = p_operation_id;
end;
$$;
grant execute on function public.complete_offline_operation(uuid, text, text, text, text) to authenticated;
