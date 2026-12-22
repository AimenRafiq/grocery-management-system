import { describe, expect, it } from "vitest";
import { calculateCustomerBalance } from "../src/lib/financial/ledger";

describe("customer khata ledger", () => {
  it("computes debit minus credit balance", () => {
    expect(calculateCustomerBalance([
      { debit: "100", credit: "0" },
      { debit: "0", credit: "30" },
    ])).toBe("70");
  });

  it("supports reversal by reversing debit and credit", () => {
    expect(calculateCustomerBalance([
      { debit: "50", credit: "0" },
      { debit: "0", credit: "50" },
    ])).toBe("0");
  });
});
