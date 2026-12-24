import { createRequire } from "node:module";
import { isIP } from "node:net";

/**
 * The visitor's country (two letters, like IL), or "" when unknown. Vercel used to add it as a header; on Railway
 * the site looks the visitor's address up itself in a country table kept on the server (geoip-country), so the
 * address goes nowhere. DEMO_COUNTRY overrides it for testing, and a country header from a proxy is used if present.
 */
let geo: { lookup: (ip: string) => { country?: string } | null } | null = null;
export function countryOf(h: { get(name: string): string | null }): string {
  const given = (process.env.DEMO_COUNTRY || h.get("x-vercel-ip-country") || h.get("cf-ipcountry") || "").toUpperCase();
  if (/^[A-Z]{2}$/.test(given) && given !== "XX") return given;
  // the address Railway's edge sets (x-real-ip) first: x-forwarded-for can be written by the visitor
  const ip = ((h.get("x-real-ip") || "").trim() || (h.get("x-forwarded-for") || "").split(",")[0].trim()).slice(0, 64);
  if (!ip || !isIP(ip)) return "";
  try {
    geo ??= createRequire(import.meta.url)("geoip-country");
    const c = String(geo!.lookup(ip)?.country || "").toUpperCase();
    return /^[A-Z]{2}$/.test(c) ? c : "";
  } catch (e) { console.error("country lookup", e); return ""; }
}
