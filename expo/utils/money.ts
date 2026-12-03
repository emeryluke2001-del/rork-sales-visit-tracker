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
