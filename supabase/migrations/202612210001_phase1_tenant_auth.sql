create type public.app_role as enum (
  'platform_admin',
  'business_owner',
  'branch_manager',
  'cashier',
  'inventory_staff',
  'accountant'
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text,
  locale text not null default 'en',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  address text,
  currency text not null default 'PKR',
  timezone text not null default 'Asia/Karachi',
  locale text not null default 'en',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.branches (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  name text not null,
  code text,
  address text,
  phone text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, code)
);

create table public.business_members (
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role public.app_role not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (business_id, user_id)
);

create table public.branch_members (
  branch_id uuid not null references public.branches(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (branch_id, user_id)
);

create table public.terminals (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  branch_id uuid not null references public.branches(id) on delete restrict,
  name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (branch_id, name)
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid references public.businesses(id) on delete restrict,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity text not null,
  entity_id text,
  reason text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index branches_business_id_idx on public.branches(business_id);
create index business_members_user_id_idx on public.business_members(user_id);
create index branch_members_user_id_idx on public.branch_members(user_id);
create index terminals_business_branch_idx on public.terminals(business_id, branch_id);
create index audit_logs_business_created_idx on public.audit_logs(business_id, created_at desc);
create index audit_logs_actor_idx on public.audit_logs(actor_id);

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_auth_user();

create or replace function public.is_business_member(
  p_business_id uuid,
  p_user_id uuid default auth.uid()
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.business_members
    where business_id = p_business_id
      and user_id = p_user_id
      and active = true
  );
$$;

create or replace function public.business_role(
  p_business_id uuid,
  p_user_id uuid default auth.uid()
)
returns public.app_role
language sql
stable
security definer
set search_path = public
as $$
  select role
  from public.business_members
  where business_id = p_business_id
    and user_id = p_user_id
    and active = true
  limit 1;
$$;

create or replace function public.can_manage_business(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.business_role(p_business_id) in ('business_owner', 'branch_manager');
$$;

create or replace function public.can_access_branch(p_branch_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case
    when exists (
      select 1
      from public.branches b
      join public.business_members bm on bm.business_id = b.business_id
      where b.id = p_branch_id
        and bm.user_id = auth.uid()
        and bm.active = true
        and bm.role in ('business_owner', 'branch_manager')
    ) then true
    else exists (
      select 1
      from public.branch_members bm
      where bm.branch_id = p_branch_id
        and bm.user_id = auth.uid()
        and bm.active = true
    )
  end;
$$;

alter table public.profiles enable row level security;
alter table public.businesses enable row level security;
alter table public.branches enable row level security;
alter table public.business_members enable row level security;
alter table public.branch_members enable row level security;
alter table public.terminals enable row level security;
alter table public.audit_logs enable row level security;

create policy profiles_select_self on public.profiles
  for select using (id = auth.uid());
create policy profiles_update_self on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

create policy businesses_select_member on public.businesses
  for select using (public.is_business_member(id));
create policy businesses_insert_authenticated on public.businesses
  for insert with check (auth.uid() is not null);
create policy businesses_update_owner on public.businesses
  for update using (public.business_role(id) = 'business_owner')
  with check (public.business_role(id) = 'business_owner');

create policy branches_select_assigned on public.branches
  for select using (public.can_access_branch(id));
create policy branches_manage_owner on public.branches
  for all using (public.business_role(business_id) = 'business_owner')
  with check (public.business_role(business_id) = 'business_owner');

create policy business_members_select on public.business_members
  for select using (
    user_id = auth.uid()
    or public.business_role(business_id) in ('business_owner', 'branch_manager')
  );
create policy business_members_manage_owner on public.business_members
  for all using (public.business_role(business_id) = 'business_owner')
  with check (public.business_role(business_id) = 'business_owner');

create policy branch_members_select on public.branch_members
  for select using (
    user_id = auth.uid()
    or exists (
      select 1
      from public.branches b
      where b.id = branch_id
        and public.business_role(b.business_id) in ('business_owner', 'branch_manager')
    )
  );
create policy branch_members_manage_owner_manager on public.branch_members
  for all using (
    exists (
      select 1
      from public.branches b
      where b.id = branch_id
        and public.business_role(b.business_id) in ('business_owner', 'branch_manager')
    )
  )
  with check (
    exists (
      select 1
      from public.branches b
      where b.id = branch_id
        and public.business_role(b.business_id) in ('business_owner', 'branch_manager')
    )
  );

create policy terminals_select_assigned on public.terminals
  for select using (public.can_access_branch(branch_id));
create policy terminals_manage_owner_manager on public.terminals
  for all using (
    public.business_role(business_id) in ('business_owner', 'branch_manager')
  )
  with check (
    public.business_role(business_id) in ('business_owner', 'branch_manager')
  );

create policy audit_logs_select_authorized on public.audit_logs
  for select using (
    public.business_role(business_id) in ('business_owner', 'branch_manager', 'accountant')
  );

create or replace function public.create_business_with_owner(
  p_business_name text,
  p_branch_name text,
  p_phone text default null,
  p_address text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_business_id uuid;
  v_branch_id uuid;
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if nullif(trim(p_business_name), '') is null then
    raise exception 'Business name is required';
  end if;

  if nullif(trim(p_branch_name), '') is null then
    raise exception 'Branch name is required';
  end if;

  insert into public.businesses (name, phone, address)
  values (trim(p_business_name), nullif(trim(p_phone), ''), nullif(trim(p_address), ''))
  returning id into v_business_id;

  insert into public.branches (business_id, name)
  values (v_business_id, trim(p_branch_name))
  returning id into v_branch_id;

  insert into public.business_members (business_id, user_id, role)
  values (v_business_id, v_user_id, 'business_owner');

  insert into public.branch_members (branch_id, user_id)
  values (v_branch_id, v_user_id);

  insert into public.audit_logs (
    business_id,
    actor_id,
    action,
    entity,
    entity_id,
    reason
  )
  values (
    v_business_id,
    v_user_id,
    'create',
    'business',
    v_business_id::text,
    'Initial business onboarding'
  );

  return v_business_id;
end;
$$;

revoke all on function public.create_business_with_owner(text, text, text, text) from public;
grant execute on function public.create_business_with_owner(text, text, text, text) to authenticated;

create or replace function public.add_audit_event(
  p_business_id uuid,
  p_action text,
  p_entity text,
  p_entity_id text default null,
  p_reason text default null,
  p_metadata jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if not public.can_manage_business(p_business_id) then
    raise exception 'Permission denied';
  end if;

  insert into public.audit_logs (
    business_id,
    actor_id,
    action,
    entity,
    entity_id,
    reason,
    metadata
  )
  values (
    p_business_id,
    auth.uid(),
    p_action,
    p_entity,
    p_entity_id,
    p_reason,
    p_metadata
  )
  returning id into v_id;

  return v_id;
end;
$$;

grant execute on function public.add_audit_event(uuid, text, text, text, text, jsonb) to authenticated;

create or replace function public.create_branch(
  p_business_id uuid,
  p_name text,
  p_code text default null,
  p_address text default null,
  p_phone text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if public.business_role(p_business_id) <> 'business_owner'
     and public.business_role(p_business_id) <> 'branch_manager' then
    raise exception 'Permission denied';
  end if;
  if nullif(trim(p_name), '') is null then
    raise exception 'Branch name is required';
  end if;

  insert into public.branches (
    business_id,
    name,
    code,
    address,
    phone
  )
  values (
    p_business_id,
    trim(p_name),
    nullif(trim(p_code), ''),
    nullif(trim(p_address), ''),
    nullif(trim(p_phone), '')
  )
  returning id into v_id;

  perform public.add_audit_event(
    p_business_id,
    'create',
    'branch',
    v_id::text,
    'Branch created',
    '{}'::jsonb
  );
  return v_id;
end;
$$;

grant execute on function public.create_branch(uuid, text, text, text, text) to authenticated;

create or replace function public.update_business_settings(
  p_business_id uuid,
  p_name text,
  p_phone text default null,
  p_address text default null,
  p_locale text default 'en'
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.business_role(p_business_id) <> 'business_owner' then
    raise exception 'Permission denied';
  end if;
  if nullif(trim(p_name), '') is null then
    raise exception 'Business name is required';
  end if;
  if p_locale not in ('en', 'ur') then
    raise exception 'Unsupported locale';
  end if;

  update public.businesses
  set
    name = trim(p_name),
    phone = nullif(trim(p_phone), ''),
    address = nullif(trim(p_address), ''),
    locale = p_locale,
    updated_at = now()
  where id = p_business_id;

  perform public.add_audit_event(
    p_business_id,
    'update',
    'business_settings',
    p_business_id::text,
    'Business settings changed',
    jsonb_build_object('locale', p_locale)
  );
end;
$$;

grant execute on function public.update_business_settings(uuid, text, text, text, text) to authenticated;

create or replace function public.assign_business_member(
  p_business_id uuid,
  p_user_id uuid,
  p_role public.app_role,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.business_role(p_business_id) <> 'business_owner' then
    raise exception 'Permission denied';
  end if;
  if nullif(trim(p_reason), '') is null then
    raise exception 'Reason is required';
  end if;
  if p_role = 'platform_admin' then
    raise exception 'Platform admin role cannot be assigned to a business';
  end if;

  insert into public.business_members (business_id, user_id, role)
  values (p_business_id, p_user_id, p_role)
  on conflict (business_id, user_id)
  do update set role = excluded.role, active = true, updated_at = now();

  perform public.add_audit_event(
    p_business_id,
    'assign_role',
    'business_member',
    p_user_id::text,
    p_reason,
    jsonb_build_object('role', p_role::text)
  );
end;
$$;

grant execute on function public.assign_business_member(uuid, uuid, public.app_role, text) to authenticated;
