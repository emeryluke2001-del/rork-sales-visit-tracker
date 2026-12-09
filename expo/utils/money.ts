/** Highest amount the money input accepts. */
export const MONEY_MAX = 9999999.99;
const MONEY_MAX_LABEL = "9,999,999.99";

/**
 * Human message for a non-blank amount that doesn't parse, or null when it's
 * valid. Over-limit values get a clear limit; malformed values get the
 * format example.
 */
export function moneyInputError(text: string): string | null {
  const t = text.trim().replace(/^\$/, "");
  if (t === "") return null;
  if (/^\d{8,}(\.\d{0,2})?$/.test(t) || parseMoneyInput(text) === null) {
    if (/^\d{8,}(\.\d{0,2})?$/.test(t)) return `Max is $${MONEY_MAX_LABEL}`;
    return "Dollars only, e.g. 42.50";
  }
  return null;
}

/**
 * Message for an amount already known to be invalid (parse failed and the
 * text isn't blank). Callers use this so every screen shows moneyInputError's
 * wording instead of keeping its own copy.
 */
export function moneyInvalidMessage(text: string): string {
  return moneyInputError(text) ?? "Dollars only, e.g. 42.50";
}

/**
 * Shared money-input validation. Accepts plain digits with at most one
 * decimal point and up to two decimals (an optional leading $ is allowed).
 * Rejects negatives, thousands separators and other characters by returning
 * null — callers show an inline error instead of silently coercing.
 */
export function parseMoneyInput(text: string): number | null {
  const t = text.trim().replace(/^\$/, "");
  if (t === "") return null;
  if (!/^\d{1,7}(\.\d{0,2})?$/.test(t)) return null;
  const v = parseFloat(t);
  return isNaN(v) ? null : v;
}
