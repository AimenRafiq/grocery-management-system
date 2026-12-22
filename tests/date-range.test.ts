import { describe, expect, it } from "vitest";
import { getKarachiDateRange } from "../src/lib/formatting/date-range";

describe("Asia/Karachi date boundaries", () => {
  it("converts a Pakistan calendar day to UTC boundaries", () => {
    expect(getKarachiDateRange("2026-12-26")).toEqual({
      start: "2026-12-25T19:00:00.000Z",
      end: "2026-12-26T18:59:59.999Z",
    });
  });

  it("rejects invalid date input", () => {
    expect(() => getKarachiDateRange("12/26/2026")).toThrow("Invalid date");
  });
});
