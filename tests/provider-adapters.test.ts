import { describe, expect, it } from "vitest";
import { MockPaymentProvider, MockTaxProvider } from "../src/lib/providers/mock-adapters";
import { verifyHmacSha256 } from "../src/lib/providers/signature";

describe("provider adapters", () => {
  it("keeps payment and tax operations in sandbox adapters", async () => {
    const payment = await new MockPaymentProvider().submitPayment({
      amount: "100",
      methodCode: "cash",
      saleId: "sale-1",
    });
    const tax = await new MockTaxProvider().submitSale({
      invoiceNumber: "INV-00000001",
      grandTotal: "100",
    });
    expect(payment.status).toBe("confirmed");
    expect(tax.reference).toContain("MOCK-TAX");
  });

  it("verifies HMAC signatures", () => {
    expect(verifyHmacSha256("{}", "sha256=invalid", "secret")).toBe(false);
  });
});
