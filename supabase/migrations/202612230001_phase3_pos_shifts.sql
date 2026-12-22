create table public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  code text not null,
  name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (business_id, code)
);

create table public.cashier_shifts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete restrict,
  terminal_id uuid references public.terminals(id) on delete restrict,
  cashier_id uuid not null references public.profiles(id) on delete restrict,
  opening_cash numeric(18,4) not null default 0,
  counted_cash numeric(18,4),
  expected_cash numeric(18,4),
  status text not null default 'open',
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  close_reason text,
  constraint cashier_shifts_status check (status in ('open', 'closed')),
  constraint cashier_shifts_opening_cash check (opening_cash >= 0)
);

create table public.cash_movements (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete restrict,
  shift_id uuid not null references public.cashier_shifts(id) on delete restrict,
  movement_type text not null,
  amount numeric(18,4) not null,
  reason text,
  reference_type text,
  reference_id text,
  actor_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.sales (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete restrict,
  terminal_id uuid references public.terminals(id) on delete restrict,
  shift_id uuid references public.cashier_shifts(id) on delete restrict,
  cashier_id uuid not null references public.profiles(id) on delete restrict,
  invoice_number text not null,
  status text not null default 'completed',
  subtotal numeric(18,4) not null,
  discount_total numeric(18,4) not null default 0,
  tax_total numeric(18,4) not null default 0,
  grand_total numeric(18,4) not null,
  paid_total numeric(18,4) not null,
  change_total numeric(18,4) not null default 0,
  idempotency_key text not null,
  created_at timestamptz not null default now(),
  constraint sales_status check (status in ('completed', 'void_pending', 'voided')),
  constraint sales_nonnegative_totals check (
    subtotal >= 0 and discount_total >= 0 and tax_total >= 0
    and grand_total >= 0 and paid_total >= 0 and change_total >= 0
  ),
  unique (business_id, branch_id, invoice_number),
  unique (business_id, idempotency_key)
);

create table public.sale_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  sale_id uuid not null references public.sales(id) on delete restrict,
  product_id uuid references public.products(id) on delete restrict,
  unit_id uuid references public.product_units(id) on delete restrict,
  product_name text not null,
  sku text not null,
  unit_name text not null,
  quantity numeric(18,6) not null,
  unit_price numeric(18,4) not null,
  discount numeric(18,4) not null default 0,
  tax numeric(18,4) not null default 0,
  cost_basis numeric(18,4) not null default 0,
  line_total numeric(18,4) not null
);

create table public.sale_payments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  sale_id uuid not null references public.sales(id) on delete restrict,
  payment_method_id uuid references public.payment_methods(id) on delete restrict,
  method_code text not null,
  amount numeric(18,4) not null,
  reference text,
  created_at timestamptz not null default now(),
  constraint sale_payments_positive check (amount >= 0)
);

create table public.sale_number_sequences (
  business_id uuid not null references public.businesses(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete restrict,
  last_number integer not null default 0,
  primary key (business_id, branch_id)
);

create index sales_business_created_idx on public.sales(business_id, created_at desc);
create index sales_branch_created_idx on public.sales(branch_id, created_at desc);
create index sales_cashier_created_idx on public.sales(cashier_id, created_at desc);
create index shifts_cashier_status_idx on public.cashier_shifts(cashier_id, status);
create index sale_items_sale_idx on public.sale_items(sale_id);
create index sale_payments_sale_idx on public.sale_payments(sale_id);

create or replace function public.open_cashier_shift(
  p_business_id uuid,
  p_branch_id uuid,
  p_terminal_id uuid,
  p_opening_cash numeric
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if not public.can_access_branch(p_branch_id) then raise exception 'Permission denied'; end if;
  if not exists (
    select 1 from public.branches where id = p_branch_id and business_id = p_business_id
  ) then raise exception 'Branch does not belong to this business'; end if;
  if p_opening_cash < 0 then raise exception 'Opening cash cannot be negative'; end if;
  if exists (
    select 1 from public.cashier_shifts
    where cashier_id = v_user_id and branch_id = p_branch_id and status = 'open'
  ) then raise exception 'An open shift already exists'; end if;

  insert into public.cashier_shifts (
    business_id, branch_id, terminal_id, cashier_id, opening_cash
  ) values (
    p_business_id, p_branch_id, p_terminal_id, v_user_id, p_opening_cash
  ) returning id into v_id;

  perform public.add_audit_event(
    p_business_id, 'open', 'cashier_shift', v_id::text,
    'Cashier shift opened', jsonb_build_object('opening_cash', p_opening_cash)
  );
  return v_id;
end;
$$;
grant execute on function public.open_cashier_shift(uuid, uuid, uuid, numeric) to authenticated;

create or replace function public.close_cashier_shift(
  p_shift_id uuid,
  p_counted_cash numeric,
  p_reason text
) returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shift public.cashier_shifts%rowtype;
  v_cash_sales numeric;
  v_cash_refunds numeric;
  v_expected numeric;
begin
  select * into v_shift
  from public.cashier_shifts
  where id = p_shift_id;
  if v_shift.id is null then raise exception 'Shift not found'; end if;
  if v_shift.cashier_id <> auth.uid()
     and public.business_role(v_shift.business_id) not in ('business_owner', 'branch_manager') then
    raise exception 'Permission denied';
  end if;
  if v_shift.status <> 'open' then raise exception 'Shift is already closed'; end if;
  if p_counted_cash < 0 then raise exception 'Counted cash cannot be negative'; end if;
  if nullif(trim(p_reason), '') is null then raise exception 'Close reason is required'; end if;

  select coalesce(sum(sp.amount), 0)
  into v_cash_sales
  from public.sale_payments sp
  join public.sales s on s.id = sp.sale_id
  where s.shift_id = p_shift_id
    and sp.method_code = 'cash'
    and s.status = 'completed';

  select v_cash_sales - coalesce(sum(s.change_total), 0)
  into v_cash_sales
  from public.sales s
  where s.shift_id = p_shift_id
    and s.status = 'completed'
    and exists (
      select 1
      from public.sale_payments sp
      where sp.sale_id = s.id
        and sp.method_code = 'cash'
    );

  select coalesce(sum(case when cm.movement_type = 'refund' then cm.amount else 0 end), 0)
  into v_cash_refunds
  from public.cash_movements cm
  where cm.shift_id = p_shift_id;

  v_expected := v_shift.opening_cash + v_cash_sales - v_cash_refunds;

  update public.cashier_shifts
  set status = 'closed',
      counted_cash = p_counted_cash,
      expected_cash = v_expected,
      closed_at = now(),
      close_reason = trim(p_reason)
  where id = p_shift_id;

  perform public.add_audit_event(
    v_shift.business_id, 'close', 'cashier_shift', p_shift_id::text,
    p_reason,
    jsonb_build_object(
      'counted_cash', p_counted_cash,
      'expected_cash', v_expected,
      'variance', p_counted_cash - v_expected
    )
  );
  return p_counted_cash - v_expected;
end;
$$;
grant execute on function public.close_cashier_shift(uuid, numeric, text) to authenticated;

create or replace function public.post_sale(
  p_business_id uuid,
  p_branch_id uuid,
  p_terminal_id uuid,
  p_shift_id uuid,
  p_items jsonb,
  p_payments jsonb,
  p_idempotency_key text
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sale_id uuid;
  v_existing_sale_id uuid;
  v_user_id uuid := auth.uid();
  v_invoice_number text;
  v_sequence integer;
  v_subtotal numeric(18,4) := 0;
  v_discount_total numeric(18,4) := 0;
  v_tax_total numeric(18,4) := 0;
  v_grand_total numeric(18,4) := 0;
  v_paid_total numeric(18,4) := 0;
  v_change_total numeric(18,4) := 0;
  v_item jsonb;
  v_payment jsonb;
  v_product public.products%rowtype;
  v_unit public.product_units%rowtype;
  v_base_price numeric(18,4);
  v_line_subtotal numeric(18,4);
  v_line_discount numeric(18,4);
  v_line_tax numeric(18,4);
  v_line_total numeric(18,4);
  v_quantity numeric(18,6);
  v_cost numeric(18,4);
  v_item_count integer;
  v_payment_count integer;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if not public.can_access_branch(p_branch_id) then raise exception 'Permission denied'; end if;
  if public.business_role(p_business_id) not in (
    'business_owner', 'branch_manager', 'cashier'
  ) then raise exception 'Permission denied'; end if;
  if nullif(trim(p_idempotency_key), '') is null then
    raise exception 'Idempotency key is required';
  end if;

  select id into v_existing_sale_id
  from public.sales
  where business_id = p_business_id
    and idempotency_key = p_idempotency_key;
  if v_existing_sale_id is not null then
    return v_existing_sale_id;
  end if;

  select count(*) into v_item_count
  from jsonb_array_elements(coalesce(p_items, '[]'::jsonb));
  select count(*) into v_payment_count
  from jsonb_array_elements(coalesce(p_payments, '[]'::jsonb));
  if v_item_count = 0 then raise exception 'Sale must contain at least one item'; end if;
  if v_payment_count = 0 then raise exception 'Sale must contain at least one payment'; end if;

  if p_shift_id is not null then
    if not exists (
      select 1
      from public.cashier_shifts
      where id = p_shift_id
        and business_id = p_business_id
        and branch_id = p_branch_id
        and cashier_id = v_user_id
        and status = 'open'
    ) then raise exception 'A valid open shift is required'; end if;
  end if;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    select * into v_product
    from public.products
    where id = (v_item->>'product_id')::uuid
      and business_id = p_business_id
      and active;
    if v_product.id is null then raise exception 'Product is inactive or not found'; end if;

    select * into v_unit
    from public.product_units
    where id = (v_item->>'unit_id')::uuid
      and product_id = v_product.id
      and business_id = p_business_id
      and active;
    if v_unit.id is null then raise exception 'Invalid product unit'; end if;

    v_quantity := (v_item->>'quantity')::numeric;
    v_base_price := (v_item->>'unit_price')::numeric;
    v_line_discount := coalesce((v_item->>'discount')::numeric, 0);
    v_line_tax := coalesce((v_item->>'tax')::numeric, 0);
    v_cost := coalesce((v_item->>'cost_basis')::numeric, 0);
    if v_quantity <= 0 then raise exception 'Item quantity must be positive'; end if;
    if v_base_price < 0 or v_line_discount < 0 or v_line_tax < 0 or v_cost < 0 then
      raise exception 'Prices and adjustments cannot be negative';
    end if;

    v_line_subtotal := v_quantity * v_base_price;
    v_line_total := v_line_subtotal - v_line_discount + v_line_tax;
    if v_line_total < 0 then raise exception 'Line total cannot be negative'; end if;

    v_subtotal := v_subtotal + v_line_subtotal;
    v_discount_total := v_discount_total + v_line_discount;
    v_tax_total := v_tax_total + v_line_tax;
  end loop;

  v_grand_total := v_subtotal - v_discount_total + v_tax_total;
  if v_grand_total < 0 then raise exception 'Sale total cannot be negative'; end if;

  for v_payment in select * from jsonb_array_elements(p_payments)
  loop
    if nullif(trim(v_payment->>'method_code'), '') is null then
      raise exception 'Payment method is required';
    end if;
    if (v_payment->>'amount')::numeric < 0 then
      raise exception 'Payment amount cannot be negative';
    end if;
    v_paid_total := v_paid_total + (v_payment->>'amount')::numeric;
  end loop;

  if v_paid_total < v_grand_total then
    raise exception 'Paid amount is less than grand total';
  end if;
  v_change_total := v_paid_total - v_grand_total;

  insert into public.sale_number_sequences (business_id, branch_id, last_number)
  values (p_business_id, p_branch_id, 0)
  on conflict (business_id, branch_id)
  do update set last_number = public.sale_number_sequences.last_number + 1
  returning last_number into v_sequence;

  v_invoice_number := 'INV-' || lpad(v_sequence::text, 8, '0');

  insert into public.sales (
    business_id, branch_id, terminal_id, shift_id, cashier_id,
    invoice_number, subtotal, discount_total, tax_total,
    grand_total, paid_total, change_total, idempotency_key
  ) values (
    p_business_id, p_branch_id, p_terminal_id, p_shift_id, v_user_id,
    v_invoice_number, v_subtotal, v_discount_total, v_tax_total,
    v_grand_total, v_paid_total, v_change_total, p_idempotency_key
  ) returning id into v_sale_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    select * into v_product
    from public.products
    where id = (v_item->>'product_id')::uuid;
    select * into v_unit
    from public.product_units
    where id = (v_item->>'unit_id')::uuid;

    v_quantity := (v_item->>'quantity')::numeric;
    v_base_price := (v_item->>'unit_price')::numeric;
    v_line_discount := coalesce((v_item->>'discount')::numeric, 0);
    v_line_tax := coalesce((v_item->>'tax')::numeric, 0);
    v_cost := coalesce((v_item->>'cost_basis')::numeric, 0);
    v_line_subtotal := v_quantity * v_base_price;
    v_line_total := v_line_subtotal - v_line_discount + v_line_tax;

    insert into public.sale_items (
      business_id, sale_id, product_id, unit_id,
      product_name, sku, unit_name, quantity, unit_price,
      discount, tax, cost_basis, line_total
    ) values (
      p_business_id, v_sale_id, v_product.id, v_unit.id,
      v_product.name, v_product.sku, v_unit.name, v_quantity, v_base_price,
      v_line_discount, v_line_tax, v_cost, v_line_total
    );

    perform public.post_inventory_movement(
      p_business_id,
      p_branch_id,
      v_product.id,
      v_unit.id,
      -v_quantity,
      'sale',
      'Sale ' || v_invoice_number,
      'sale',
      v_sale_id::text,
      p_idempotency_key || ':' || v_product.id::text
    );
  end loop;

  for v_payment in select * from jsonb_array_elements(p_payments)
  loop
    insert into public.sale_payments (
      business_id, sale_id, method_code, amount, reference
    ) values (
      p_business_id,
      v_sale_id,
      lower(trim(v_payment->>'method_code')),
      (v_payment->>'amount')::numeric,
      nullif(trim(v_payment->>'reference'), '')
    );
  end loop;

  perform public.add_audit_event(
    p_business_id, 'complete', 'sale', v_sale_id::text,
    'Sale completed',
    jsonb_build_object(
      'invoice_number', v_invoice_number,
      'grand_total', v_grand_total,
      'paid_total', v_paid_total,
      'change_total', v_change_total
    )
  );
  return v_sale_id;
end;
$$;
grant execute on function public.post_sale(uuid, uuid, uuid, uuid, jsonb, jsonb, text) to authenticated;

alter table public.payment_methods enable row level security;
alter table public.cashier_shifts enable row level security;
alter table public.cash_movements enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.sale_payments enable row level security;
alter table public.sale_number_sequences enable row level security;

create policy payment_methods_member on public.payment_methods
  for select using (public.is_business_member(business_id));
create policy payment_methods_manage on public.payment_methods
  for all using (
    public.business_role(business_id) in ('business_owner', 'branch_manager')
  ) with check (
    public.business_role(business_id) in ('business_owner', 'branch_manager')
  );

create policy shifts_assigned on public.cashier_shifts
  for select using (
    cashier_id = auth.uid()
    or public.business_role(business_id) in ('business_owner', 'branch_manager')
  );
create policy cash_movements_assigned on public.cash_movements
  for select using (public.can_access_branch(branch_id));
create policy sales_assigned on public.sales
  for select using (
    cashier_id = auth.uid()
    or public.business_role(business_id) in ('business_owner', 'branch_manager', 'accountant')
  );
create policy sale_items_assigned on public.sale_items
  for select using (
    exists (
      select 1 from public.sales s
      where s.id = sale_id
        and (
          s.cashier_id = auth.uid()
          or public.business_role(s.business_id) in ('business_owner', 'branch_manager', 'accountant')
        )
    )
  );
create policy sale_payments_assigned on public.sale_payments
  for select using (
    exists (
      select 1 from public.sales s
      where s.id = sale_id
        and (
          s.cashier_id = auth.uid()
          or public.business_role(s.business_id) in ('business_owner', 'branch_manager', 'accountant')
        )
    )
  );
