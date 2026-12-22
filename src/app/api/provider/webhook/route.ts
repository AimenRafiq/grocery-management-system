import { NextResponse, type NextRequest } from "next/server";
import { verifyHmacSha256 } from "@/lib/providers/signature";

export async function POST(request: NextRequest) {
  const secret = process.env.PROVIDER_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "Webhook secret is not configured" }, { status: 503 });
  }
  const rawBody = await request.text();
  const signature = request.headers.get("x-provider-signature");
  if (!verifyHmacSha256(rawBody, signature, secret)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }
  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  return NextResponse.json({ received: true, event: payload });
}
