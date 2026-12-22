create or replace function public.owner_dashboard(
  p_business_id uuid,
  p_branch_id uuid default null,
  p_start timestamptz default null,
  p_end timestamptz default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.app_role;
  v_start timestamptz := coalesce(
    p_start,
    timezone('Asia/Karachi', date_trunc('day', now() at time zone 'Asia/Karachi'))
  );
  v_end timestamptz := coalesce(p_end, now());
  v_sales numeric(18,4);
  v_cash numeric(18,4);
  v_digital numeric(18,4);
  v_khata numeric(18,4);
  v_low_stock numeric;
  v_expired numeric;
  v_near_expiry numeric;
  v_margin numeric(18,4);
  v_variance numeric(18,4);
  v_pending_sync bigint;
begin
  v_role := public.business_role(p_business_id);
  if v_role not in ('business_owner', 'branch_manager', 'accountant') then
    raise exception 'Permission denied';
  end if;
  if p_branch_id is not null and not public.can_access_branch(p_branch_id) then
    raise exception 'Permission denied';
  end if;

  select coalesce(sum(s.grand_total), 0)
  into v_sales
  from public.sales s
  where s.business_id = p_business_id
    and s.status = 'completed'
    and s.created_at >= v_start and s.created_at < v_end
    and (p_branch_id is null or s.branch_id = p_branch_id);

  select coalesce(sum(sp.amount), 0)
  into v_cash
  from public.sale_payments sp
  join public.sales s on s.id = sp.sale_id
  where s.business_id = p_business_id
    and sp.method_code = 'cash'
    and s.created_at >= v_start and s.created_at < v_end
    and (p_branch_id is null or s.branch_id = p_branch_id);

  select coalesce(sum(sp.amount), 0)
  into v_digital
  from public.sale_payments sp
  join public.sales s on s.id = sp.sale_id
  where s.business_id = p_business_id
    and sp.method_code <> 'cash'
    and s.created_at >= v_start and s.created_at < v_end
    and (p_branch_id is null or s.branch_id = p_branch_id);

  select coalesce(sum(debit - credit), 0)
  into v_khata
  from public.customer_ledger_entries
  where business_id = p_business_id;

  select count(*)
  into v_low_stock
  from public.inventory_balances ib
  join public.products p on p.id = ib.product_id
  where ib.business_id = p_business_id
    and p.active
    and ib.quantity <= p.reorder_point
    and (p_branch_id is null or ib.branch_id = p_branch_id);

  select coalesce(sum(quantity), 0)
  into v_expired
  from public.inventory_batches
  where business_id = p_business_id
    and expiry_date < current_date
    and active
    and (p_branch_id is null or branch_id = p_branch_id);

  select coalesce(sum(quantity), 0)
  into v_near_expiry
  from public.inventory_batches
  where business_id = p_business_id
    and expiry_date >= current_date
    and expiry_date <= current_date + 30
    and active
    and (p_branch_id is null or branch_id = p_branch_id);

  select coalesce(sum(si.line_total - (si.cost_basis * si.quantity)), 0)
  into v_margin
  from public.sale_items si
  join public.sales s on s.id = si.sale_id
  where s.business_id = p_business_id
    and s.status = 'completed'
    and s.created_at >= v_start and s.created_at < v_end
    and (p_branch_id is null or s.branch_id = p_branch_id);

  select coalesce(sum(cs.counted_cash - cs.expected_cash), 0)
  into v_variance
  from public.cashier_shifts cs
  where cs.business_id = p_business_id
    and cs.status = 'closed'
    and cs.closed_at >= v_start and cs.closed_at < v_end
    and (p_branch_id is null or cs.branch_id = p_branch_id);

  select count(*)
  into v_pending_sync
  from public.offline_sync_operations
  where business_id = p_business_id
    and status in ('pending', 'processing', 'failed', 'conflict')
    and (p_branch_id is null or branch_id = p_branch_id);

  return jsonb_build_object(
    'sales', v_sales,
    'cash', v_cash,
    'digital', v_digital,
    'khata', v_khata,
    'low_stock', v_low_stock,
    'expired_quantity', v_expired,
    'near_expiry_quantity', v_near_expiry,
    'gross_margin', v_margin,
    'cash_variance', v_variance,
    'pending_sync', v_pending_sync
  );
end;
$$;
grant execute on function public.owner_dashboard(uuid, uuid, timestamptz, timestamptz) to authenticated;

create or replace function public.expiry_report(
  p_business_id uuid,
  p_branch_id uuid default null
) returns table (
  batch_id uuid,
  product_id uuid,
  branch_id uuid,
  batch_number text,
  expiry_date date,
  quantity numeric,
  state text
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.business_role(p_business_id) not in ('business_owner', 'branch_manager', 'accountant', 'inventory_staff') then
    raise exception 'Permission denied';
  end if;
  if p_branch_id is not null and not public.can_access_branch(p_branch_id) then
    raise exception 'Permission denied';
  end if;

  return query
  select
    b.id,
    b.product_id,
    b.branch_id,
    b.batch_number,
    b.expiry_date,
    b.quantity,
    case
      when b.expiry_date is null then 'No expiry'
      when b.expiry_date < current_date then 'Expired'
      when b.expiry_date <= current_date + 30 then 'Near expiry'
      else 'Good'
    end
  from public.inventory_batches b
  where b.business_id = p_business_id
    and b.active
    and (p_branch_id is null or b.branch_id = p_branch_id)
  order by b.expiry_date nulls last;
end;
$$;
grant execute on function public.expiry_report(uuid, uuid) to authenticated;
