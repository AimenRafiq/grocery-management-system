export function calculateCategoryPercent(
  subtotal: string,
  percent: string,
): string {
  const subtotalScaled = toScaled(subtotal, 4);
  const percentScaled = toScaled(percent, 2);
  const discountScaled =
    (subtotalScaled * percentScaled) / (100n * 100n);
  const digits = discountScaled.toString().padStart(5, "0");
  const whole = digits.slice(0, -4);
  const fraction = digits.slice(-4).replace(/0+$/, "");
  return `${whole}${fraction ? `.${fraction}` : ""}`;
}

function toScaled(value: string, scale: number): bigint {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole || "0") * (10n ** BigInt(scale))
    + BigInt(fraction.padEnd(scale, "0").slice(0, scale) || "0");
}
