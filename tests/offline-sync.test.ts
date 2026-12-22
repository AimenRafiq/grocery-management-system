import { describe, expect, it } from "vitest";
import { deduplicateOperations, type PendingOperation } from "../src/lib/offline/indexeddb";

describe("offline operation queue", () => {
  it("deduplicates operations by operation id", () => {
    const operation: PendingOperation = {
      operationId: "sale-123",
      operationType: "post_sale",
      createdAt: "2026-12-25T10:00:00.000Z",
      payload: {},
      attemptCount: 0,
      status: "pending",
    };
    expect(deduplicateOperations([operation, { ...operation, attemptCount: 1 }])).toEqual([
      { ...operation, attemptCount: 1 },
    ]);
  });
});
