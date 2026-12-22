function toScaledInteger(value: string, scale: number): bigint {
  const normalized = value.trim();
  if (!/^-?\d+(?:\.\d+)?$/.test(normalized)) {
    throw new Error("Invalid decimal value");
  }
  const negative = normalized.startsWith("-");
  const unsigned = normalized.replace("-", "");
  const [whole, fraction = ""] = unsigned.split(".");
  const factor = 10n ** BigInt(scale);
  const fractionalDigits = fraction.padEnd(scale, "0").slice(0, scale);
  const scaled = BigInt(whole || "0") * factor
    + BigInt(fractionalDigits || "0");
  return scaled * (negative ? -1n : 1n);
}

export function convertToBaseQuantity(
  quantity: string,
  conversionFactor: string,
): string {
  const quantityScaled = toScaledInteger(quantity, 6);
  const factorScaled = toScaledInteger(conversionFactor, 6);
  const resultScaled = quantityScaled * factorScaled;

  const negative = resultScaled < 0n;
  const unsigned = (negative ? -resultScaled : resultScaled).toString().padStart(13, "0");
  const whole = unsigned.slice(0, -12);
  const fraction = unsigned.slice(-12).replace(/0+$/, "");
  const result = fraction ? `${whole}.${fraction}` : whole;
  return `${negative ? "-" : ""}${result}`;
}

export function formatDecimal(value: string, scale = 6): string {
  const normalized = toScaledInteger(value, scale);
  if (normalized === 0n) return "0";
  const negative = normalized < 0n;
  const digits = (negative ? -normalized : normalized).toString().padStart(scale + 1, "0");
  const whole = digits.slice(0, -scale);
  const fraction = digits.slice(-scale).replace(/0+$/, "");
  return `${negative ? "-" : ""}${whole}${fraction ? `.${fraction}` : ""}`;
}
