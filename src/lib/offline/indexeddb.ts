export type PendingOperation = {
  operationId: string;
  operationType: "post_sale";
  createdAt: string;
  payload: Record<string, unknown>;
  attemptCount: number;
  status: "pending" | "failed" | "conflict";
  lastError?: string;
};

const DATABASE_NAME = "grocery-pos";
const STORE_NAME = "pending_operations";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: "operationId" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function putPendingOperation(operation: PendingOperation): Promise<void> {
  const database = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).put(operation);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
  database.close();
}

export async function getPendingOperations(): Promise<PendingOperation[]> {
  const database = await openDatabase();
  const operations = await new Promise<PendingOperation[]>((resolve, reject) => {
    const request = database.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).getAll();
    request.onsuccess = () => resolve(request.result as PendingOperation[]);
    request.onerror = () => reject(request.error);
  });
  database.close();
  return operations.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function deletePendingOperation(operationId: string): Promise<void> {
  const database = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).delete(operationId);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
  database.close();
}

export async function exportPendingOperations(): Promise<string> {
  return JSON.stringify(await getPendingOperations(), null, 2);
}

export function deduplicateOperations(
  operations: ReadonlyArray<PendingOperation>,
): PendingOperation[] {
  const unique = new Map<string, PendingOperation>();
  for (const operation of operations) {
    const existing = unique.get(operation.operationId);
    if (
      !existing
      || operation.createdAt > existing.createdAt
      || (operation.createdAt === existing.createdAt
        && operation.attemptCount >= existing.attemptCount)
    ) {
      unique.set(operation.operationId, operation);
    }
  }
  return Array.from(unique.values()).sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt),
  );
}
