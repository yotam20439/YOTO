/** "IL" → 🇮🇱 (two regional-indicator letters). Anything else → "". */
export function flag(cc?: string | null): string {
  if (!cc || !/^[A-Za-z]{2}$/.test(cc)) return "";
  return String.fromCodePoint(...cc.toUpperCase().split("").map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}
/** The country's name in Hebrew, for a tooltip. */
export function countryName(cc?: string | null): string {
  if (!cc) return "";
  try { return new Intl.DisplayNames(["he"], { type: "region" }).of(cc.toUpperCase()) || cc; } catch { return cc; }
}
