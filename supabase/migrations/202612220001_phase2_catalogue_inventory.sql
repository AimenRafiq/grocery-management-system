create table public.categories (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, name)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  category_id uuid references public.categories(id) on delete set null,
  name text not null,
  sku text not null,
  description text,
  brand text,
  tax_profile_id uuid,
  active boolean not null default true,
  reorder_point numeric(18,4) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, sku)
);

create table public.product_barcodes (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  barcode text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (business_id, barcode)
);

create table public.product_units (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  name text not null,
  code text not null,
  conversion_factor numeric(18,6) not null,
  is_base_unit boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (product_id, code),
  constraint product_units_positive_factor check (conversion_factor > 0)
);

create table public.price_history (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  unit_id uuid not null references public.product_units(id) on delete restrict,
  purchase_cost numeric(18,4) not null,
  selling_price numeric(18,4) not null,
  effective_from timestamptz not null default now(),
  effective_to timestamptz,
  reason text,
  actor_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint price_history_nonnegative_cost check (purchase_cost >= 0),
  constraint price_history_nonnegative_price check (selling_price >= 0)
);

create table public.inventory_balances (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete restrict,
  product_id uuid not null references public.products(id) on delete restrict,
  quantity numeric(18,6) not null default 0,
  updated_at timestamptz not null default now(),
  unique (branch_id, product_id)
);

create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete restrict,
  product_id uuid not null references public.products(id) on delete restrict,
  unit_id uuid references public.product_units(id) on delete restrict,
  quantity_delta numeric(18,6) not null,
  base_quantity_delta numeric(18,6) not null,
  movement_type text not null,
  reference_type text,
  reference_id text,
  reason text,
  actor_id uuid references public.profiles(id) on delete set null,
  idempotency_key text,
  created_at timestamptz not null default now()
);

create table public.inventory_batches (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete restrict,
  product_id uuid not null references public.products(id) on delete restrict,
  batch_number text not null,
  expiry_date date,
  quantity numeric(18,6) not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (branch_id, product_id, batch_number)
);

create index categories_business_idx on public.categories(business_id);
create index products_business_active_idx on public.products(business_id, active);
create index product_barcodes_lookup_idx on public.product_barcodes(business_id, barcode);
create index product_units_product_idx on public.product_units(product_id);
create index inventory_balances_branch_idx on public.inventory_balances(branch_id);
create index inventory_movements_ledger_idx on public.inventory_movements(business_id, branch_id, product_id, created_at);
create index inventory_batches_expiry_idx on public.inventory_batches(business_id, expiry_date);
create unique index inventory_movements_idempotency_idx
  on public.inventory_movements(business_id, idempotency_key)
  where idempotency_key is not null;

create or replace function public.ensure_base_unit(p_product_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if (select count(*) from public.product_units where product_id = p_product_id and is_base_unit and active) <> 1 then
    raise exception 'Product must have exactly one active base unit';
  end if;
end;
$$;

create or replace function public.create_category(
  p_business_id uuid,
  p_name text
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare v_id uuid;
begin
  if public.business_role(p_business_id) not in ('business_owner', 'branch_manager', 'inventory_staff') then
    raise exception 'Permission denied';
  end if;
  if nullif(trim(p_name), '') is null then raise exception 'Category name is required'; end if;
  insert into public.categories (business_id, name)
  values (p_business_id, trim(p_name))
  returning id into v_id;
  perform public.add_audit_event(p_business_id, 'create', 'category', v_id::text, 'Category created', '{}'::jsonb);
  return v_id;
end;
$$;
grant execute on function public.create_category(uuid, text) to authenticated;

create or replace function public.create_product(
  p_business_id uuid,
  p_category_id uuid,
  p_name text,
  p_sku text,
  p_brand text default null,
  p_description text default null,
  p_reorder_point numeric default 0
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare v_id uuid;
begin
  if public.business_role(p_business_id) not in ('business_owner', 'branch_manager', 'inventory_staff') then
    raise exception 'Permission denied';
  end if;
  if nullif(trim(p_name), '') is null then raise exception 'Product name is required'; end if;
  if nullif(trim(p_sku), '') is null then raise exception 'SKU is required'; end if;
  if p_category_id is not null and not exists (
    select 1 from public.categories where id = p_category_id and business_id = p_business_id
  ) then raise exception 'Category does not belong to this business'; end if;
  if p_reorder_point < 0 then raise exception 'Reorder point cannot be negative'; end if;

  insert into public.products (business_id, category_id, name, sku, brand, description, reorder_point)
  values (p_business_id, p_category_id, trim(p_name), trim(p_sku), nullif(trim(p_brand), ''), nullif(trim(p_description), ''), p_reorder_point)
  returning id into v_id;
  perform public.add_audit_event(p_business_id, 'create', 'product', v_id::text, 'Product created', '{}'::jsonb);
  return v_id;
end;
$$;
grant execute on function public.create_product(uuid, uuid, text, text, text, text, numeric) to authenticated;

create or replace function public.add_product_unit(
  p_business_id uuid,
  p_product_id uuid,
  p_name text,
  p_code text,
  p_conversion_factor numeric,
  p_is_base_unit boolean default false
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare v_id uuid;
begin
  if public.business_role(p_business_id) not in ('business_owner', 'branch_manager', 'inventory_staff') then
    raise exception 'Permission denied';
  end if;
  if not exists (select 1 from public.products where id = p_product_id and business_id = p_business_id) then
    raise exception 'Product does not belong to this business';
  end if;
  if nullif(trim(p_name), '') is null or nullif(trim(p_code), '') is null then
    raise exception 'Unit name and code are required';
  end if;
  if p_conversion_factor <= 0 then raise exception 'Conversion factor must be positive'; end if;

  if p_is_base_unit then
    update public.product_units set is_base_unit = false
    where product_id = p_product_id and is_base_unit;
  end if;
  insert into public.product_units (
    business_id, product_id, name, code, conversion_factor, is_base_unit
  ) values (
    p_business_id, p_product_id, trim(p_name), upper(trim(p_code)), p_conversion_factor, p_is_base_unit
  ) returning id into v_id;
  perform public.ensure_base_unit(p_product_id);
  return v_id;
end;
$$;
grant execute on function public.add_product_unit(uuid, uuid, text, text, numeric, boolean) to authenticated;

create or replace function public.add_product_barcode(
  p_business_id uuid,
  p_product_id uuid,
  p_barcode text
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare v_id uuid;
begin
  if public.business_role(p_business_id) not in ('business_owner', 'branch_manager', 'inventory_staff') then
    raise exception 'Permission denied';
  end if;
  if not exists (
    select 1 from public.products
    where id = p_product_id and business_id = p_business_id
  ) then
    raise exception 'Product does not belong to this business';
  end if;
  if nullif(trim(p_barcode), '') is null then
    raise exception 'Barcode is required';
  end if;
  insert into public.product_barcodes (business_id, product_id, barcode)
  values (p_business_id, p_product_id, trim(p_barcode))
  returning id into v_id;
  perform public.add_audit_event(
    p_business_id, 'create', 'product_barcode', v_id::text,
    'Barcode added', jsonb_build_object('barcode', trim(p_barcode))
  );
  return v_id;
end;
$$;
grant execute on function public.add_product_barcode(uuid, uuid, text) to authenticated;

create or replace function public.post_inventory_movement(
  p_business_id uuid,
  p_branch_id uuid,
  p_product_id uuid,
  p_unit_id uuid,
  p_quantity_delta numeric,
  p_movement_type text,
  p_reason text,
  p_reference_type text default null,
  p_reference_id text default null,
  p_idempotency_key text default null
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_movement_id uuid;
  v_conversion numeric;
  v_base_delta numeric;
  v_existing uuid;
begin
  if public.can_access_branch(p_branch_id) is false then
    raise exception 'Permission denied';
  end if;
  if public.business_role(p_business_id) not in ('business_owner', 'branch_manager', 'inventory_staff') then
    raise exception 'Permission denied';
  end if;
  if nullif(trim(p_reason), '') is null then
    raise exception 'Reason is required';
  end if;
  if p_movement_type not in ('receipt', 'adjustment', 'stocktake', 'damage', 'wastage', 'correction', 'sale', 'sale_return', 'purchase_return') then
    raise exception 'Unsupported movement type';
  end if;
  if not exists (
    select 1
    from public.branches
    where id = p_branch_id and business_id = p_business_id
  ) then
    raise exception 'Branch does not belong to this business';
  end if;
  if not exists (
    select 1
    from public.products
    where id = p_product_id and business_id = p_business_id
  ) then
    raise exception 'Product does not belong to this business';
  end if;
  if not exists (
    select 1
    from public.product_units
    where id = p_unit_id
      and product_id = p_product_id
      and business_id = p_business_id
      and active
  ) then
    raise exception 'Unit does not belong to this product';
  end if;
  if p_quantity_delta = 0 then
    raise exception 'Quantity delta cannot be zero';
  end if;

  if nullif(trim(p_idempotency_key), '') is not null then
    select id into v_existing
    from public.inventory_movements
    where business_id = p_business_id
      and idempotency_key = p_idempotency_key;
    if v_existing is not null then
      return v_existing;
    end if;
  end if;

  select conversion_factor into v_conversion
  from public.product_units
  where id = p_unit_id;
  v_base_delta := p_quantity_delta * v_conversion;

  insert into public.inventory_balances (
    business_id, branch_id, product_id, quantity
  )
  values (p_business_id, p_branch_id, p_product_id, 0)
  on conflict (branch_id, product_id) do nothing;

  if (
    select quantity
    from public.inventory_balances
    where branch_id = p_branch_id and product_id = p_product_id
  ) + v_base_delta < 0 then
    raise exception 'Stock balance cannot become negative';
  end if;

  insert into public.inventory_movements (
    business_id,
    branch_id,
    product_id,
    unit_id,
    quantity_delta,
    base_quantity_delta,
    movement_type,
    reference_type,
    reference_id,
    reason,
    actor_id,
    idempotency_key
  ) values (
    p_business_id,
    p_branch_id,
    p_product_id,
    p_unit_id,
    p_quantity_delta,
    v_base_delta,
    p_movement_type,
    nullif(trim(p_reference_type), ''),
    nullif(trim(p_reference_id), ''),
    trim(p_reason),
    auth.uid(),
    nullif(trim(p_idempotency_key), '')
  ) returning id into v_movement_id;

  update public.inventory_balances
  set quantity = quantity + v_base_delta,
      updated_at = now()
  where branch_id = p_branch_id
    and product_id = p_product_id;

  perform public.add_audit_event(
    p_business_id,
    'post',
    'inventory_movement',
    v_movement_id::text,
    p_reason,
    jsonb_build_object(
      'branch_id', p_branch_id,
      'product_id', p_product_id,
      'movement_type', p_movement_type,
      'base_quantity_delta', v_base_delta
    )
  );
  return v_movement_id;
end;
$$;

grant execute on function public.post_inventory_movement(
  uuid, uuid, uuid, uuid, numeric, text, text, text, text, text
) to authenticated;

create or replace function public.reconcile_inventory_balance(
  p_branch_id uuid,
  p_product_id uuid
) returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  v_business_id uuid;
  v_quantity numeric;
begin
  select business_id into v_business_id
  from public.inventory_balances
  where branch_id = p_branch_id and product_id = p_product_id;
  if v_business_id is null then
    raise exception 'Inventory balance not found';
  end if;
  if public.can_access_branch(p_branch_id) is false then
    raise exception 'Permission denied';
  end if;

  select coalesce(sum(base_quantity_delta), 0)
  into v_quantity
  from public.inventory_movements
  where branch_id = p_branch_id and product_id = p_product_id;

  update public.inventory_balances
  set quantity = v_quantity, updated_at = now()
  where branch_id = p_branch_id and product_id = p_product_id;
  return v_quantity;
end;
$$;

grant execute on function public.reconcile_inventory_balance(uuid, uuid) to authenticated;

alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_barcodes enable row level security;
alter table public.product_units enable row level security;
alter table public.price_history enable row level security;
alter table public.inventory_balances enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.inventory_batches enable row level security;

create policy categories_member_select on public.categories
  for select using (public.is_business_member(business_id));
create policy categories_manage on public.categories
  for all using (
    public.business_role(business_id) in ('business_owner', 'branch_manager', 'inventory_staff')
  ) with check (
    public.business_role(business_id) in ('business_owner', 'branch_manager', 'inventory_staff')
  );

create policy products_member_select on public.products
  for select using (public.is_business_member(business_id));
create policy products_manage on public.products
  for all using (
    public.business_role(business_id) in ('business_owner', 'branch_manager', 'inventory_staff')
  ) with check (
    public.business_role(business_id) in ('business_owner', 'branch_manager', 'inventory_staff')
  );

create policy barcodes_member_select on public.product_barcodes
  for select using (public.is_business_member(business_id));
create policy units_member_select on public.product_units
  for select using (public.is_business_member(business_id));
create policy price_history_member_select on public.price_history
  for select using (public.is_business_member(business_id));

create policy barcodes_manage on public.product_barcodes
  for all using (
    public.business_role(business_id) in ('business_owner', 'branch_manager', 'inventory_staff')
  ) with check (
    public.business_role(business_id) in ('business_owner', 'branch_manager', 'inventory_staff')
  );
create policy units_manage on public.product_units
  for all using (
    public.business_role(business_id) in ('business_owner', 'branch_manager', 'inventory_staff')
  ) with check (
    public.business_role(business_id) in ('business_owner', 'branch_manager', 'inventory_staff')
  );
create policy price_history_manage on public.price_history
  for all using (
    public.business_role(business_id) in ('business_owner', 'branch_manager')
  ) with check (
    public.business_role(business_id) in ('business_owner', 'branch_manager')
  );

create policy inventory_balances_assigned on public.inventory_balances
  for select using (public.can_access_branch(branch_id));
create policy inventory_movements_assigned on public.inventory_movements
  for select using (public.can_access_branch(branch_id));
create policy inventory_batches_assigned on public.inventory_batches
  for select using (public.can_access_branch(branch_id));
