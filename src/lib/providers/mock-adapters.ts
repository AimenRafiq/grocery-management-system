import type {
  AdapterResult,
  PaymentProviderAdapter,
  TaxProviderAdapter,
} from "./types";

export class MockPaymentProvider implements PaymentProviderAdapter {
  readonly name = "Mock Payment Provider";
  readonly environment = "sandbox" as const;

  async submitPayment(input: {
    amount: string;
    methodCode: string;
    saleId: string;
  }): Promise<AdapterResult> {
    return {
      status: "confirmed",
      reference: `MOCK-PAY-${input.saleId}`,
      message: `Sandbox confirmation for PKR ${input.amount} via ${input.methodCode}`,
    };
  }

  verifyWebhook(rawBody: string, signature: string | null): boolean {
    return rawBody.length > 0 && signature === "sandbox-signature";
  }
}

export class MockTaxProvider implements TaxProviderAdapter {
  readonly name = "Mock Tax Provider";
  readonly environment = "sandbox" as const;

  async submitSale(input: {
    invoiceNumber: string;
    grandTotal: string;
  }): Promise<AdapterResult> {
    return {
      status: "confirmed",
      reference: `MOCK-TAX-${input.invoiceNumber}`,
      message: `Sandbox acknowledgement for PKR ${input.grandTotal}; not tax compliance`,
    };
  }
}
