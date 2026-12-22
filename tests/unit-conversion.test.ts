import { describe, expect, it } from "vitest";
import {
  convertToBaseQuantity,
  formatDecimal,
} from "../src/lib/inventory/unit-conversion";

describe("unit conversion", () => {
  it("converts cartons to pieces without floating-point arithmetic", () => {
    expect(convertToBaseQuantity("12", "24")).toBe("288");
  });

  it("converts fractional kilograms", () => {
    expect(convertToBaseQuantity("2.5", "1000")).toBe("2500");
  });

  it("formats decimal values without trailing zeroes", () => {
    expect(formatDecimal("12.500000")).toBe("12.5");
  });
});
