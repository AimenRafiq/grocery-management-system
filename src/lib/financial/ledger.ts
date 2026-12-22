export function calculateCustomerBalance(
  entries: ReadonlyArray<{ debit: string; credit: string }>,
): string {
  let balance = 0n;
  for (const entry of entries) {
    const debit = entry.debit.includes(".")
      ? entry.debit
      : `${entry.debit}.0`;
    const credit = entry.credit.includes(".")
      ? entry.credit
      : `${entry.credit}.0`;
    balance += toScaled(debit, 4) - toScaled(credit, 4);
  }
  const negative = balance < 0n;
  const digits = (negative ? -balance : balance).toString().padStart(5, "0");
  const whole = digits.slice(0, -4);
  const fraction = digits.slice(-4).replace(/0+$/, "");
  return `${negative ? "-" : ""}${whole}${fraction ? `.${fraction}` : ""}`;
}

function toScaled(value: string, scale: number): bigint {
  const [whole, fraction = ""] = value.replace(/^-/, "").split(".");
  return BigInt(whole || "0") * (10n ** BigInt(scale))
    + BigInt(fraction.padEnd(scale, "0").slice(0, scale) || "0");
}
