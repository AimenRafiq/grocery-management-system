create table public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete restrict,
  supplier_id uuid not null references public.suppliers(id) on delete restrict,
  status text not null default 'draft',
  order_number text not null,
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint purchase_orders_status check (status in ('draft', 'approved', 'partial', 'received', 'cancelled')),
  unique (business_id, order_number)
);

create table public.purchase_order_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  purchase_order_id uuid not null references public.purchase_orders(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  unit_id uuid not null references public.product_units(id) on delete restrict,
  ordered_quantity numeric(18,6) not null,
  received_quantity numeric(18,6) not null default 0,
  unit_cost numeric(18,4) not null,
  constraint purchase_order_item_positive check (ordered_quantity > 0 and received_quantity >= 0)
);

create table public.stock_transfers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  source_branch_id uuid not null references public.branches(id) on delete restrict,
  destination_branch_id uuid not null references public.branches(id) on delete restrict,
  status text not null default 'draft',
  transfer_number text not null,
  reason text,
  dispatched_by uuid references public.profiles(id) on delete set null,
  dispatched_at timestamptz,
  received_by uuid references public.profiles(id) on delete set null,
  received_at timestamptz,
  created_at timestamptz not null default now(),
  constraint stock_transfers_status check (status in ('draft', 'dispatched', 'received', 'cancelled')),
  constraint stock_transfers_distinct_branches check (source_branch_id <> destination_branch_id),
  unique (business_id, transfer_number)
);

create table public.stock_transfer_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  transfer_id uuid not null references public.stock_transfers(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  unit_id uuid not null references public.product_units(id) on delete restrict,
  quantity numeric(18,6) not null,
  constraint stock_transfer_item_positive check (quantity > 0)
);

create table public.promotion_rules (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  rule_type text not null,
  category_id uuid references public.categories(id) on delete restrict,
  product_id uuid references public.products(id) on delete restrict,
  buy_quantity numeric(18,6),
  get_quantity numeric(18,6),
  discount_percent numeric(5,2),
  active boolean not null default true,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  constraint promotion_rule_type check (rule_type in ('category_percent', 'buy_x_get_y')),
  constraint promotion_discount_percent check (
    discount_percent is null or (discount_percent >= 0 and discount_percent <= 100)
  )
);

create index purchase_orders_business_status_idx on public.purchase_orders(business_id, status);
create index stock_transfers_business_status_idx on public.stock_transfers(business_id, status);
create index promotion_rules_business_active_idx on public.promotion_rules(business_id, active);

create or replace function public.dispatch_stock_transfer(
  p_transfer_id uuid,
  p_reason text
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_transfer public.stock_transfers%rowtype;
  v_item record;
begin
  select * into v_transfer
  from public.stock_transfers
  where id = p_transfer_id;
  if v_transfer.id is null then raise exception 'Transfer not found'; end if;
  if v_transfer.status <> 'draft' then raise exception 'Transfer is not dispatchable'; end if;
  if not public.can_access_branch(v_transfer.source_branch_id) then raise exception 'Permission denied'; end if;
  if nullif(trim(p_reason), '') is null then raise exception 'Dispatch reason is required'; end if;

  for v_item in
    select * from public.stock_transfer_items where transfer_id = p_transfer_id
  loop
    perform public.post_inventory_movement(
      v_transfer.business_id, v_transfer.source_branch_id,
      v_item.product_id, v_item.unit_id, -v_item.quantity,
      'correction', 'Branch transfer dispatched',
      'stock_transfer', p_transfer_id::text,
      p_transfer_id::text || ':dispatch:' || v_item.id::text
    );
  end loop;

  update public.stock_transfers
  set status = 'dispatched',
      reason = trim(p_reason),
      dispatched_by = auth.uid(),
      dispatched_at = now()
  where id = p_transfer_id;
  perform public.add_audit_event(
    v_transfer.business_id, 'dispatch', 'stock_transfer', p_transfer_id::text,
    p_reason, '{}'::jsonb
  );
end;
$$;
grant execute on function public.dispatch_stock_transfer(uuid, text) to authenticated;

create or replace function public.receive_stock_transfer(
  p_transfer_id uuid,
  p_reason text
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_transfer public.stock_transfers%rowtype;
  v_item record;
begin
  select * into v_transfer
  from public.stock_transfers
  where id = p_transfer_id;
  if v_transfer.id is null then raise exception 'Transfer not found'; end if;
  if v_transfer.status <> 'dispatched' then raise exception 'Transfer is not awaiting receipt'; end if;
  if not public.can_access_branch(v_transfer.destination_branch_id) then raise exception 'Permission denied'; end if;
  if nullif(trim(p_reason), '') is null then raise exception 'Receipt reason is required'; end if;

  for v_item in
    select * from public.stock_transfer_items where transfer_id = p_transfer_id
  loop
    perform public.post_inventory_movement(
      v_transfer.business_id, v_transfer.destination_branch_id,
      v_item.product_id, v_item.unit_id, v_item.quantity,
      'correction', 'Branch transfer received',
      'stock_transfer', p_transfer_id::text,
      p_transfer_id::text || ':receipt:' || v_item.id::text
    );
  end loop;

  update public.stock_transfers
  set status = 'received',
      received_by = auth.uid(),
      received_at = now()
  where id = p_transfer_id;
  perform public.add_audit_event(
    v_transfer.business_id, 'receive', 'stock_transfer', p_transfer_id::text,
    p_reason, '{}'::jsonb
  );
end;
$$;
grant execute on function public.receive_stock_transfer(uuid, text) to authenticated;

create or replace function public.calculate_category_discount(
  p_business_id uuid,
  p_category_id uuid,
  p_subtotal numeric
) returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    round(p_subtotal * max(discount_percent) / 100, 4),
    0
  )
  from public.promotion_rules
  where business_id = p_business_id
    and active
    and rule_type = 'category_percent'
    and category_id = p_category_id
    and (starts_at is null or starts_at <= now())
    and (ends_at is null or ends_at >= now());
$$;
grant execute on function public.calculate_category_discount(uuid, uuid, numeric) to authenticated;

alter table public.purchase_orders enable row level security;
alter table public.purchase_order_items enable row level security;
alter table public.stock_transfers enable row level security;
alter table public.stock_transfer_items enable row level security;
alter table public.promotion_rules enable row level security;

create policy purchase_orders_authorized on public.purchase_orders
  for select using (public.can_access_branch(branch_id));
create policy purchase_order_items_authorized on public.purchase_order_items
  for select using (
    exists (
      select 1 from public.purchase_orders po
      where po.id = purchase_order_id and public.can_access_branch(po.branch_id)
    )
  );
create policy stock_transfers_authorized on public.stock_transfers
  for select using (
    public.can_access_branch(source_branch_id)
    or public.can_access_branch(destination_branch_id)
  );
create policy stock_transfer_items_authorized on public.stock_transfer_items
  for select using (
    exists (
      select 1 from public.stock_transfers st
      where st.id = transfer_id
        and (public.can_access_branch(st.source_branch_id) or public.can_access_branch(st.destination_branch_id))
    )
  );
create policy promotion_rules_authorized on public.promotion_rules
  for select using (public.is_business_member(business_id));

create policy purchase_orders_manage on public.purchase_orders
  for all using (
    public.business_role(business_id) in ('business_owner', 'branch_manager', 'inventory_staff')
  ) with check (
    public.business_role(business_id) in ('business_owner', 'branch_manager', 'inventory_staff')
  );
create policy purchase_order_items_manage on public.purchase_order_items
  for all using (
    public.business_role(business_id) in ('business_owner', 'branch_manager', 'inventory_staff')
  ) with check (
    public.business_role(business_id) in ('business_owner', 'branch_manager', 'inventory_staff')
  );
create policy stock_transfers_manage on public.stock_transfers
  for all using (
    public.business_role(business_id) in ('business_owner', 'branch_manager')
  ) with check (
    public.business_role(business_id) in ('business_owner', 'branch_manager')
  );
create policy stock_transfer_items_manage on public.stock_transfer_items
  for all using (
    public.business_role(business_id) in ('business_owner', 'branch_manager')
  ) with check (
    public.business_role(business_id) in ('business_owner', 'branch_manager')
  );
create policy promotion_rules_manage on public.promotion_rules
  for all using (
    public.business_role(business_id) in ('business_owner', 'branch_manager')
  ) with check (
    public.business_role(business_id) in ('business_owner', 'branch_manager')
  );
