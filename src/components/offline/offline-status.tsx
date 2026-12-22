"use client";

import { useCallback, useEffect, useState } from "react";
import {
  deletePendingOperation,
  exportPendingOperations,
  getPendingOperations,
  putPendingOperation,
  type PendingOperation,
} from "@/lib/offline/indexeddb";

export default function OfflineStatus() {
  const [online, setOnline] = useState(() =>
    typeof navigator === "undefined" ? true : navigator.onLine,
  );
  const [pending, setPending] = useState<PendingOperation[]>([]);

  const refresh = useCallback(async () => {
    if (!("indexedDB" in window)) return;
    setPending(await getPendingOperations());
  }, []);

  const syncAll = useCallback(async () => {
    if (!navigator.onLine) return;
    const operations = await getPendingOperations();
    for (const operation of operations) {
      try {
        const response = await fetch("/api/offline/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(operation.payload),
        });
        if (!response.ok) {
          await putPendingOperation({
            ...operation,
            attemptCount: operation.attemptCount + 1,
            status: "failed",
            lastError: "Server rejected or could not process the operation",
          });
          continue;
        }
        await deletePendingOperation(operation.operationId);
      } catch {
        await putPendingOperation({
          ...operation,
          attemptCount: operation.attemptCount + 1,
          status: "failed",
          lastError: "Network sync failed",
        });
      }
    }
    await refresh();
  }, [refresh]);

  async function exportQueue() {
    const data = await exportPendingOperations();
    const url = URL.createObjectURL(new Blob([data], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "grocery-pos-pending-operations.json";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  useEffect(() => {
    queueMicrotask(() => {
      void refresh();
    });
    const onOnline = () => { setOnline(true); syncAll(); };
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("grocery-pos-operation-queued", refresh);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("grocery-pos-operation-queued", refresh);
    };
  }, [refresh, syncAll]);

  return (
    <div className="fixed bottom-4 right-4 z-40 flex max-w-sm flex-wrap items-center gap-2 rounded-xl border border-border bg-white p-2 shadow-lg">
      <span className={online ? "text-sm font-bold text-success" : "text-sm font-bold text-warning"}>
        {online ? "Online" : "Offline"}
      </span>
      <span className="text-sm text-muted">{pending.length} pending</span>
      <button className="button-secondary" type="button" onClick={syncAll}>Sync now</button>
      {pending.length ? (
        <button className="button-secondary" type="button" onClick={exportQueue}>Export</button>
      ) : null}
    </div>
  );
}
