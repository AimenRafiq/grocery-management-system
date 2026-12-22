import { describe, expect, it } from "vitest";
import { calculateCategoryPercent } from "../src/lib/promotions/promotion";

describe("deterministic promotions", () => {
  it("calculates a category percentage discount exactly", () => {
    expect(calculateCategoryPercent("100", "10")).toBe("10");
  });

  it("supports fractional percentages", () => {
    expect(calculateCategoryPercent("75", "12.5")).toBe("9.375");
  });
});
