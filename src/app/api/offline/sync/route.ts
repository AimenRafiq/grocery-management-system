import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const syncSchema = z.object({
  operationId: z.string().min(1).max(100),
  businessId: z.string().uuid(),
  branchId: z.string().uuid(),
  terminalId: z.string().uuid().nullable(),
  shiftId: z.string().uuid().nullable(),
  items: z.array(z.object({
    product_id: z.string().uuid(),
    unit_id: z.string().uuid(),
    quantity: z.number().positive(),
    unit_price: z.string(),
    discount: z.string(),
    tax: z.string(),
    cost_basis: z.string(),
  })),
  payments: z.array(z.object({
    method_code: z.string(),
    amount: z.string(),
    reference: z.string().nullable(),
  })),
});

export async function POST(request: NextRequest) {
  const parsed = syncSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid operation" }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const enqueue = await supabase.rpc("enqueue_offline_operation", {
    p_business_id: parsed.data.businessId,
    p_branch_id: parsed.data.branchId,
    p_operation_id: parsed.data.operationId,
    p_operation_type: "post_sale",
    p_payload: parsed.data,
  });
  if (enqueue.error) {
    return NextResponse.json({ error: "Operation could not be queued" }, { status: 403 });
  }

  await supabase.rpc("complete_offline_operation", {
    p_business_id: parsed.data.businessId,
    p_operation_id: parsed.data.operationId,
    p_status: "processing",
  });

  const result = await supabase.rpc("post_sale", {
    p_business_id: parsed.data.businessId,
    p_branch_id: parsed.data.branchId,
    p_terminal_id: parsed.data.terminalId,
    p_shift_id: parsed.data.shiftId,
    p_items: parsed.data.items,
    p_payments: parsed.data.payments,
    p_idempotency_key: parsed.data.operationId,
  });
  if (result.error) {
    await supabase.rpc("complete_offline_operation", {
      p_business_id: parsed.data.businessId,
      p_operation_id: parsed.data.operationId,
      p_status: "failed",
      p_error: "Sale could not be posted",
    });
    return NextResponse.json({ error: "Sale could not be posted" }, { status: 409 });
  }

  await supabase.rpc("complete_offline_operation", {
    p_business_id: parsed.data.businessId,
    p_operation_id: parsed.data.operationId,
    p_status: "synced",
    p_server_entity_id: result.data,
  });
  return NextResponse.json({ saleId: result.data });
}
