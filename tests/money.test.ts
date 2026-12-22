import { describe, expect, it } from "vitest";
import { roundMoney, calculateLineTotal } from "../src/lib/financial/money";

describe("money calculations", () => {
  it("rounds PKR values to four decimal places", () => {
    expect(roundMoney("125.49996")).toBe("125.4999");
  });

  it("calculates a line total with discount and tax", () => {
    expect(calculateLineTotal("3", "50", "10", "5")).toBe("145");
  });

  it("does not allow negative line total in the caller", () => {
    expect(calculateLineTotal("1", "10", "20", "0")).toBe("-10");
  });
});
