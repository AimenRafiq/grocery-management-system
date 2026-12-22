export function roundMoney(value: string, scale = 4): string {
  const normalized = value.trim();
  if (!/^-?\d+(?:\.\d+)?$/.test(normalized)) {
    throw new Error("Invalid money value");
  }
  const negative = normalized.startsWith("-");
  const unsigned = normalized.replace("-", "");
  const [whole, fraction = ""] = unsigned.split(".");
  const roundedFraction = fraction.padEnd(scale, "0").slice(0, scale);
  const factor = 10n ** BigInt(scale);
  let scaled = BigInt(whole || "0") * factor + BigInt(roundedFraction || "0");
  if (negative) scaled = -scaled;
  const digits = (scaled < 0n ? -scaled : scaled).toString().padStart(scale + 1, "0");
  const integer = digits.slice(0, -scale);
  const decimal = digits.slice(-scale).replace(/0+$/, "");
  return `${scaled < 0n ? "-" : ""}${integer}${decimal ? `.${decimal}` : ""}`;
}

export function calculateLineTotal(
  quantity: string,
  unitPrice: string,
  discount = "0",
  tax = "0",
): string {
  const toScaled = (value: string, scale: number): bigint => {
    const [whole, fraction = ""] = value.replace(/^-/, "").split(".");
    return BigInt(whole || "0") * (10n ** BigInt(scale))
      + BigInt(fraction.padEnd(scale, "0").slice(0, scale) || "0");
  };
  const quantityScaled = toScaled(quantity, 6);
  const priceScaled = toScaled(unitPrice, 4);
  const discountScaled = toScaled(discount, 4);
  const taxScaled = toScaled(tax, 4);
  const lineScaled =
    (quantityScaled * priceScaled) / (10n ** 6n)
    - discountScaled
    + taxScaled;
  const negative = lineScaled < 0n;
  const digits = (negative ? -lineScaled : lineScaled).toString().padStart(5, "0");
  const whole = digits.slice(0, -4);
  const decimal = digits.slice(-4).replace(/0+$/, "");
  return `${negative ? "-" : ""}${whole}${decimal ? `.${decimal}` : ""}`;
}
