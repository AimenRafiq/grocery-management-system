"use client";

import { useMemo, useState } from "react";
import { putPendingOperation } from "@/lib/offline/indexeddb";

type ProductUnit = {
  id: string;
  product_id: string;
  name: string;
  code: string;
  conversion_factor: string;
};

type Product = {
  id: string;
  name: string;
  sku: string;
  selling_price: string;
};

export default function PosCheckout({
  products,
  units,
  branchId,
  terminalId,
  shiftId,
  businessId,
  postSale,
}: {
  products: Product[];
  units: ProductUnit[];
  branchId: string;
  terminalId: string | null;
  shiftId: string | null;
  businessId: string;
  postSale: (formData: FormData) => Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<Record<string, { quantity: number; unitId: string }>>({});
  const [cashPaid, setCashPaid] = useState("0");

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return products;
    return products.filter((product) =>
      product.name.toLowerCase().includes(normalized)
      || product.sku.toLowerCase().includes(normalized),
    );
  }, [products, query]);

  const cartLines = Object.entries(cart).map(([productId, line]) => {
    const product = products.find((item) => item.id === productId);
    return { productId, product, ...line };
  }).filter((line) => line.product);

  const total = cartLines.reduce((sum, line) => {
    const product = line.product;
    return sum + line.quantity * Number(product?.selling_price ?? "0");
  }, 0);
  const paid = Number(cashPaid) || 0;
  const change = Math.max(paid - total, 0);

  function addProduct(productId: string) {
    const unit = units.find((item) => item.product_id === productId);
    setCart((current) => ({
      ...current,
      [productId]: {
        quantity: (current[productId]?.quantity ?? 0) + 1,
        unitId: current[productId]?.unitId ?? unit?.id ?? "",
      },
    }));
  }

  function removeProduct(productId: string) {
    setCart((current) => {
      const next = { ...current };
      delete next[productId];
      return next;
    });
  }

  async function submitSale(formData: FormData) {
    const operationId = crypto.randomUUID();
    const items = cartLines.map((line) => ({
      product_id: line.productId,
      unit_id: line.unitId,
      quantity: line.quantity,
      unit_price: line.product?.selling_price ?? "0",
      discount: "0",
      tax: "0",
      cost_basis: "0",
    }));
    formData.set("items", JSON.stringify(items));
    formData.set("payments", JSON.stringify([{ method_code: "cash", amount: cashPaid, reference: null }]));
    formData.set("branchId", branchId);
    formData.set("terminalId", terminalId ?? "");
    formData.set("shiftId", shiftId ?? "");
    if (!navigator.onLine) {
      await putPendingOperation({
        operationId,
        operationType: "post_sale",
        createdAt: new Date().toISOString(),
        payload: {
          operationId,
          businessId,
          branchId,
          terminalId,
          shiftId,
          items,
          payments: [{ method_code: "cash", amount: cashPaid, reference: null }],
        },
        attemptCount: 0,
        status: "pending",
      });
      setCart({});
      setCashPaid("0");
      window.dispatchEvent(new Event("grocery-pos-operation-queued"));
      return;
    }
    formData.set("idempotencyKey", operationId);
    await postSale(formData);
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
      <section className="surface p-4">
        <label className="block text-sm font-medium" htmlFor="pos-search">Search product or SKU</label>
        <input
          className="mt-2 min-h-12 w-full rounded-lg border border-border px-4"
          id="pos-search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Name or SKU"
          autoComplete="off"
        />
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((product) => (
            <button
              className="min-h-16 rounded-lg border border-border p-3 text-left hover:bg-app"
              type="button"
              key={product.id}
              onClick={() => addProduct(product.id)}
            >
              <span className="block font-medium">{product.name}</span>
              <span className="text-sm text-muted">{product.sku}</span>
            </button>
          ))}
        </div>
      </section>
      <aside className="surface h-fit p-4">
        <h2 className="text-lg font-bold">Checkout</h2>
        <div className="mt-4 grid min-h-28 gap-2">
          {cartLines.length ? cartLines.map((line) => (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3" key={line.productId}>
              <div>
                <p className="font-medium">{line.product?.name}</p>
                <p className="text-sm text-muted">Qty {line.quantity}</p>
              </div>
              <button className="text-sm font-bold text-error" type="button" onClick={() => removeProduct(line.productId)}>Remove</button>
            </div>
          )) : <p className="text-sm text-muted">Cart is empty</p>}
        </div>
        <div className="mt-4 border-t border-border pt-4">
          <div className="flex justify-between text-lg font-bold"><span>Total</span><span>PKR {total}</span></div>
          <label className="mt-4 block text-sm font-medium" htmlFor="cash-paid">Cash paid</label>
          <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="cash-paid" name="cashPaid" inputMode="decimal" value={cashPaid} onChange={(event) => setCashPaid(event.target.value)} />
          <div className="mt-2 flex justify-between text-sm"><span className="text-muted">Change</span><span>PKR {change}</span></div>
          <form action={submitSale}>
            <input type="hidden" name="idempotencyKey" value={crypto.randomUUID()} />
            <button className="button-primary mt-4 w-full" type="submit" disabled={!cartLines.length || paid < total}>Complete sale</button>
          </form>
        </div>
      </aside>
    </div>
  );
}
