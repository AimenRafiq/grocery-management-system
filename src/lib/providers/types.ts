export type AdapterResult = {
  status: "confirmed" | "failed";
  reference: string;
  message: string;
};

export interface PaymentProviderAdapter {
  readonly name: string;
  readonly environment: "sandbox";
  submitPayment(input: {
    amount: string;
    methodCode: string;
    saleId: string;
  }): Promise<AdapterResult>;
  verifyWebhook(rawBody: string, signature: string | null): boolean;
}

export interface TaxProviderAdapter {
  readonly name: string;
  readonly environment: "sandbox";
  submitSale(input: {
    invoiceNumber: string;
    grandTotal: string;
  }): Promise<AdapterResult>;
}
