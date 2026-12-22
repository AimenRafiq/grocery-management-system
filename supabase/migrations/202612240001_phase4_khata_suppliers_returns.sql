create table public.customers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  phone text,
  address text,
  credit_limit numeric(18,4) not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customers_credit_limit check (credit_limit >= 0)
);

create table public.customer_ledger_entries (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete restrict,
  entry_type text not null,
  debit numeric(18,4) not null default 0,
  credit numeric(18,4) not null default 0,
  balance_after numeric(18,4) not null,
  due_date date,
  reference_type text,
  reference_id text,
  reason text,
  reverses_entry_id uuid references public.customer_ledger_entries(id) on delete restrict,
  actor_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint customer_ledger_entry_type check (
    entry_type in ('sale', 'payment', 'credit_note', 'correction', 'reversal')
  ),
  constraint customer_ledger_debit_credit check (debit >= 0 and credit >= 0)
);

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  phone text,
  address text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.purchase_receipts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete restrict,
  supplier_id uuid references public.suppliers(id) on delete restrict,
  receipt_number text,
  status text not null default 'posted',
  subtotal numeric(18,4) not null default 0,
  idempotency_key text not null,
  posted_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint purchase_receipts_status check (status in ('draft', 'posted', 'voided')),
  unique (business_id, idempotency_key)
);

create table public.purchase_receipt_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  receipt_id uuid not null references public.purchase_receipts(id) on delete restrict,
  product_id uuid not null references public.products(id) on delete restrict,
  unit_id uuid not null references public.product_units(id) on delete restrict,
  quantity numeric(18,6) not null,
  unit_cost numeric(18,4) not null,
  line_total numeric(18,4) not null
);

create table public.sale_returns (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete restrict,
  original_sale_id uuid not null references public.sales(id) on delete restrict,
  status text not null default 'pending',
  restock boolean not null default false,
  reason text not null,
  refund_total numeric(18,4) not null default 0,
  approved_by uuid references public.profiles(id) on delete set null,
  idempotency_key text not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint sale_returns_status check (status in ('pending', 'approved', 'rejected', 'posted')),
  unique (business_id, idempotency_key)
);

create table public.sale_return_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  return_id uuid not null references public.sale_returns(id) on delete restrict,
  sale_item_id uuid not null references public.sale_items(id) on delete restrict,
  quantity numeric(18,6) not null,
  refund_amount numeric(18,4) not null
);

create index customers_business_active_idx on public.customers(business_id, active);
create index ledger_customer_created_idx on public.customer_ledger_entries(customer_id, created_at desc);
create index suppliers_business_active_idx on public.suppliers(business_id, active);
create index purchase_receipts_business_created_idx on public.purchase_receipts(business_id, created_at desc);
create index returns_sale_idx on public.sale_returns(original_sale_id);

create or replace function public.create_customer(
  p_business_id uuid,
  p_name text,
  p_phone text default null,
  p_address text default null,
  p_credit_limit numeric default 0
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare v_id uuid;
begin
  if public.business_role(p_business_id) not in ('business_owner', 'branch_manager', 'accountant') then
    raise exception 'Permission denied';
  end if;
  if nullif(trim(p_name), '') is null then raise exception 'Customer name is required'; end if;
  if p_credit_limit < 0 then raise exception 'Credit limit cannot be negative'; end if;
  insert into public.customers (business_id, name, phone, address, credit_limit)
  values (p_business_id, trim(p_name), nullif(trim(p_phone), ''), nullif(trim(p_address), ''), p_credit_limit)
  returning id into v_id;
  perform public.add_audit_event(p_business_id, 'create', 'customer', v_id::text, 'Customer created', '{}'::jsonb);
  return v_id;
end;
$$;
grant execute on function public.create_customer(uuid, text, text, text, numeric) to authenticated;

create or replace function public.customer_balance(p_customer_id uuid)
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(debit - credit), 0)
  from public.customer_ledger_entries
  where customer_id = p_customer_id;
$$;
grant execute on function public.customer_balance(uuid) to authenticated;

create or replace function public.post_customer_entry(
  p_customer_id uuid,
  p_entry_type text,
  p_debit numeric,
  p_credit numeric,
  p_due_date date,
  p_reference_type text,
  p_reference_id text,
  p_reason text
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_customer public.customers%rowtype;
  v_balance numeric;
  v_entry_id uuid;
begin
  select * into v_customer
  from public.customers
  where id = p_customer_id;
  if v_customer.id is null then raise exception 'Customer not found'; end if;
  if public.business_role(v_customer.business_id) not in ('business_owner', 'branch_manager', 'accountant') then
    raise exception 'Permission denied';
  end if;
  if p_entry_type not in ('sale', 'payment', 'credit_note', 'correction') then
    raise exception 'Unsupported ledger entry type';
  end if;
  if p_debit < 0 or p_credit < 0 or (p_debit > 0 and p_credit > 0) then
    raise exception 'Invalid debit or credit';
  end if;
  if p_debit = 0 and p_credit = 0 then raise exception 'Ledger entry cannot be zero'; end if;
  if nullif(trim(p_reason), '') is null then raise exception 'Reason is required'; end if;

  v_balance := public.customer_balance(p_customer_id) + p_debit - p_credit;
  if p_entry_type = 'sale' and v_balance > v_customer.credit_limit then
    raise exception 'Credit limit exceeded';
  end if;

  insert into public.customer_ledger_entries (
    business_id, customer_id, entry_type, debit, credit, balance_after,
    due_date, reference_type, reference_id, reason, actor_id
  ) values (
    v_customer.business_id, p_customer_id, p_entry_type, p_debit, p_credit, v_balance,
    p_due_date, nullif(trim(p_reference_type), ''), nullif(trim(p_reference_id), ''),
    trim(p_reason), auth.uid()
  ) returning id into v_entry_id;

  perform public.add_audit_event(
    v_customer.business_id, 'post', 'customer_ledger_entry', v_entry_id::text,
    p_reason, jsonb_build_object('debit', p_debit, 'credit', p_credit, 'balance_after', v_balance)
  );
  return v_entry_id;
end;
$$;
grant execute on function public.post_customer_entry(uuid, text, numeric, numeric, date, text, text, text) to authenticated;

create or replace function public.reverse_customer_entry(
  p_entry_id uuid,
  p_reason text
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_entry public.customer_ledger_entries%rowtype;
  v_balance numeric;
  v_reversal_id uuid;
begin
  select * into v_entry
  from public.customer_ledger_entries
  where id = p_entry_id;
  if v_entry.id is null then raise exception 'Ledger entry not found'; end if;
  if nullif(trim(p_reason), '') is null then raise exception 'Reason is required'; end if;
  if public.business_role(v_entry.business_id) not in ('business_owner', 'branch_manager', 'accountant') then
    raise exception 'Permission denied';
  end if;
  v_balance := public.customer_balance(v_entry.customer_id) - v_entry.debit + v_entry.credit;

  insert into public.customer_ledger_entries (
    business_id, customer_id, entry_type, debit, credit, balance_after,
    reference_type, reference_id, reason, reverses_entry_id, actor_id
  ) values (
    v_entry.business_id, v_entry.customer_id, 'reversal',
    v_entry.credit, v_entry.debit, v_balance,
    'ledger_entry', v_entry.id::text, trim(p_reason), v_entry.id, auth.uid()
  ) returning id into v_reversal_id;

  perform public.add_audit_event(
    v_entry.business_id, 'reverse', 'customer_ledger_entry', v_entry.id::text,
    p_reason, jsonb_build_object('reversal_entry_id', v_reversal_id)
  );
  return v_reversal_id;
end;
$$;
grant execute on function public.reverse_customer_entry(uuid, text) to authenticated;

create or replace function public.create_supplier(
  p_business_id uuid,
  p_name text,
  p_phone text default null,
  p_address text default null
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare v_id uuid;
begin
  if public.business_role(p_business_id) not in ('business_owner', 'branch_manager', 'inventory_staff', 'accountant') then
    raise exception 'Permission denied';
  end if;
  if nullif(trim(p_name), '') is null then raise exception 'Supplier name is required'; end if;
  insert into public.suppliers (business_id, name, phone, address)
  values (p_business_id, trim(p_name), nullif(trim(p_phone), ''), nullif(trim(p_address), ''))
  returning id into v_id;
  perform public.add_audit_event(p_business_id, 'create', 'supplier', v_id::text, 'Supplier created', '{}'::jsonb);
  return v_id;
end;
$$;
grant execute on function public.create_supplier(uuid, text, text, text) to authenticated;

create or replace function public.post_purchase_receipt(
  p_business_id uuid,
  p_branch_id uuid,
  p_supplier_id uuid,
  p_items jsonb,
  p_idempotency_key text,
  p_receipt_number text default null
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_receipt_id uuid;
  v_existing uuid;
  v_item jsonb;
  v_product public.products%rowtype;
  v_unit public.product_units%rowtype;
  v_quantity numeric(18,6);
  v_cost numeric(18,4);
  v_line_total numeric(18,4);
  v_subtotal numeric(18,4) := 0;
  v_item_count integer;
begin
  if public.business_role(p_business_id) not in ('business_owner', 'branch_manager', 'inventory_staff') then
    raise exception 'Permission denied';
  end if;
  if not public.can_access_branch(p_branch_id) then raise exception 'Permission denied'; end if;
  if nullif(trim(p_idempotency_key), '') is null then raise exception 'Idempotency key is required'; end if;

  select id into v_existing
  from public.purchase_receipts
  where business_id = p_business_id and idempotency_key = p_idempotency_key;
  if v_existing is not null then return v_existing; end if;

  select count(*) into v_item_count from jsonb_array_elements(coalesce(p_items, '[]'::jsonb));
  if v_item_count = 0 then raise exception 'Receipt must contain at least one item'; end if;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_quantity := (v_item->>'quantity')::numeric;
    v_cost := (v_item->>'unit_cost')::numeric;
    if v_quantity <= 0 or v_cost < 0 then raise exception 'Invalid receipt quantity or cost'; end if;
    v_subtotal := v_subtotal + v_quantity * v_cost;
  end loop;

  insert into public.purchase_receipts (
    business_id, branch_id, supplier_id, receipt_number, subtotal, idempotency_key, posted_by
  ) values (
    p_business_id, p_branch_id, p_supplier_id, nullif(trim(p_receipt_number), ''),
    v_subtotal, p_idempotency_key, auth.uid()
  ) returning id into v_receipt_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    select * into v_product
    from public.products
    where id = (v_item->>'product_id')::uuid
      and business_id = p_business_id
      and active;
    if v_product.id is null then raise exception 'Product not found'; end if;
    select * into v_unit
    from public.product_units
    where id = (v_item->>'unit_id')::uuid
      and product_id = v_product.id
      and business_id = p_business_id
      and active;
    if v_unit.id is null then raise exception 'Invalid product unit'; end if;
    v_quantity := (v_item->>'quantity')::numeric;
    v_cost := (v_item->>'unit_cost')::numeric;
    v_line_total := v_quantity * v_cost;

    insert into public.purchase_receipt_items (
      business_id, receipt_id, product_id, unit_id, quantity, unit_cost, line_total
    ) values (
      p_business_id, v_receipt_id, v_product.id, v_unit.id, v_quantity, v_cost, v_line_total
    );
    perform public.post_inventory_movement(
      p_business_id, p_branch_id, v_product.id, v_unit.id,
      v_quantity, 'receipt', 'Goods received', 'purchase_receipt',
      v_receipt_id::text, p_idempotency_key || ':' || v_product.id::text
    );
  end loop;

  perform public.add_audit_event(
    p_business_id, 'post', 'purchase_receipt', v_receipt_id::text,
    'Goods receipt posted', jsonb_build_object('subtotal', v_subtotal)
  );
  return v_receipt_id;
end;
$$;
grant execute on function public.post_purchase_receipt(uuid, uuid, uuid, jsonb, text, text) to authenticated;

create or replace function public.post_sale_return(
  p_original_sale_id uuid,
  p_items jsonb,
  p_restock boolean,
  p_reason text,
  p_idempotency_key text
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sale public.sales%rowtype;
  v_existing uuid;
  v_return_id uuid;
  v_item jsonb;
  v_sale_item public.sale_items%rowtype;
  v_quantity numeric(18,6);
  v_refund numeric(18,4);
  v_total numeric(18,4) := 0;
  v_item_count integer;
begin
  select * into v_sale
  from public.sales
  where id = p_original_sale_id;
  if v_sale.id is null then raise exception 'Original sale not found'; end if;
  if public.business_role(v_sale.business_id) not in ('business_owner', 'branch_manager') then
    raise exception 'Manager approval is required';
  end if;
  if nullif(trim(p_reason), '') is null then raise exception 'Return reason is required'; end if;
  if nullif(trim(p_idempotency_key), '') is null then raise exception 'Idempotency key is required'; end if;

  select id into v_existing
  from public.sale_returns
  where business_id = v_sale.business_id and idempotency_key = p_idempotency_key;
  if v_existing is not null then return v_existing; end if;

  select count(*) into v_item_count from jsonb_array_elements(coalesce(p_items, '[]'::jsonb));
  if v_item_count = 0 then raise exception 'Return must contain at least one item'; end if;

  insert into public.sale_returns (
    business_id, branch_id, original_sale_id, status, restock, reason,
    approved_by, idempotency_key, created_by
  ) values (
    v_sale.business_id, v_sale.branch_id, p_original_sale_id, 'posted', p_restock,
    trim(p_reason), auth.uid(), p_idempotency_key, auth.uid()
  ) returning id into v_return_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    select * into v_sale_item
    from public.sale_items
    where id = (v_item->>'sale_item_id')::uuid
      and sale_id = p_original_sale_id;
    if v_sale_item.id is null then raise exception 'Sale item not found'; end if;
    v_quantity := (v_item->>'quantity')::numeric;
    v_refund := (v_item->>'refund_amount')::numeric;
    if v_quantity <= 0 or v_quantity > v_sale_item.quantity then
      raise exception 'Invalid return quantity';
    end if;
    if v_refund < 0 then raise exception 'Refund cannot be negative'; end if;
    v_total := v_total + v_refund;

    insert into public.sale_return_items (
      business_id, return_id, sale_item_id, quantity, refund_amount
    ) values (
      v_sale.business_id, v_return_id, v_sale_item.id, v_quantity, v_refund
    );

    if p_restock then
      perform public.post_inventory_movement(
        v_sale.business_id, v_sale.branch_id, v_sale_item.product_id,
        v_sale_item.unit_id, v_quantity, 'sale_return',
        'Approved sale return', 'sale_return', v_return_id::text,
        p_idempotency_key || ':' || v_sale_item.id::text
      );
    end if;
  end loop;

  update public.sale_returns
  set refund_total = v_total
  where id = v_return_id;

  perform public.add_audit_event(
    v_sale.business_id, 'post', 'sale_return', v_return_id::text,
    p_reason, jsonb_build_object('restock', p_restock, 'refund_total', v_total)
  );
  return v_return_id;
end;
$$;
grant execute on function public.post_sale_return(uuid, jsonb, boolean, text, text) to authenticated;

alter table public.customers enable row level security;
alter table public.customer_ledger_entries enable row level security;
alter table public.suppliers enable row level security;
alter table public.purchase_receipts enable row level security;
alter table public.purchase_receipt_items enable row level security;
alter table public.sale_returns enable row level security;
alter table public.sale_return_items enable row level security;

create policy customers_authorized on public.customers
  for select using (
    public.business_role(business_id) in ('business_owner', 'branch_manager', 'accountant')
  );
create policy customers_manage on public.customers
  for all using (
    public.business_role(business_id) in ('business_owner', 'branch_manager', 'accountant')
  ) with check (
    public.business_role(business_id) in ('business_owner', 'branch_manager', 'accountant')
  );

create policy ledger_authorized on public.customer_ledger_entries
  for select using (
    public.business_role(business_id) in ('business_owner', 'branch_manager', 'accountant')
  );
create policy suppliers_authorized on public.suppliers
  for select using (public.is_business_member(business_id));
create policy purchase_authorized on public.purchase_receipts
  for select using (
    public.can_access_branch(branch_id)
  );
create policy purchase_items_authorized on public.purchase_receipt_items
  for select using (
    exists (
      select 1 from public.purchase_receipts r
      where r.id = receipt_id and public.can_access_branch(r.branch_id)
    )
  );
create policy returns_authorized on public.sale_returns
  for select using (
    public.business_role(business_id) in ('business_owner', 'branch_manager', 'accountant')
  );
create policy return_items_authorized on public.sale_return_items
  for select using (
    exists (
      select 1 from public.sale_returns r
      where r.id = return_id
        and public.business_role(r.business_id) in ('business_owner', 'branch_manager', 'accountant')
    )
  );
