/**
 * Links that come from users (or from feeds they gave us) are fetched only from the public internet:
 * not the server itself, not private networks, not cloud metadata addresses. Checked before every hop of a redirect.
 * On a developer's machine (not on Vercel) local addresses are allowed, for the local test servers.
 */
import { lookup } from "node:dns/promises";
import net from "node:net";

const enforce = () => !!process.env.VERCEL || !!process.env.RAILWAY_ENVIRONMENT || process.env.NETGUARD === "1";

function privateV4(ip: string) {
  const [a, b] = ip.split(".").map(Number);
  return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19));
}
function privateIp(ip: string) {
  if (net.isIPv4(ip)) return privateV4(ip);
  const v = ip.toLowerCase();
  const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return privateV4(mapped[1]);
  // the same, as URL() writes it: ::ffff:7f00:1
  const hex = v.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (hex) { const a = parseInt(hex[1], 16), b = parseInt(hex[2], 16); return privateV4(`${a >> 8}.${a & 255}.${b >> 8}.${b & 255}`); }
  if (v.startsWith("::ffff:") || v.startsWith("64:ff9b:")) return true;
  return v === "::" || v === "::1" || /^f[cd]/.test(v) || /^fe[89ab]/.test(v) || v.startsWith("ff");
}

export class UnsafeUrlError extends Error {}

/** Throws if the link isn't a public http(s) address. */
export async function assertPublicUrl(url: string): Promise<URL> {
  let u: URL;
  try { u = new URL(url); } catch { throw new UnsafeUrlError("כתובת לא תקינה"); }
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new UnsafeUrlError("אפשר רק קישורים שמתחילים ב-http או https");
  if (!enforce()) return u;
  if (u.username || u.password) throw new UnsafeUrlError("כתובת לא תקינה");
  const host = u.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) throw new UnsafeUrlError("כתובת לא נגישה");
  const ips = net.isIP(host) ? [host] : (await lookup(host, { all: true }).catch(() => [] as { address: string }[])).map((a) => a.address);
  if (!ips.length || ips.some(privateIp)) throw new UnsafeUrlError("כתובת לא נגישה");
  return u;
}

/** fetch() for user-given links: the address and every redirect are checked first. */
export async function safeFetch(url: string, init: RequestInit = {}, hops = 6): Promise<Response> {
  let cur = url;
  for (let i = 0; i <= hops; i++) {
    await assertPublicUrl(cur);
    const r = await fetch(cur, { ...init, redirect: "manual" });
    const loc = r.headers.get("location");
    if (r.status >= 300 && r.status < 400 && loc) { cur = new URL(loc, cur).toString(); continue; }
    if (cur !== url) Object.defineProperty(r, "url", { value: cur });
    return r;
  }
  throw new UnsafeUrlError("יותר מדי הפניות");
}
