/**
 * Links that come from users (or from feeds they gave us) are fetched only from the public internet:
 * not the server itself, not private networks, not cloud metadata addresses. Checked before every hop of a redirect.
 * On a developer's machine (not on Vercel) local addresses are allowed, for the local test servers.
 *
 * The check happens where the connection is made: the address a name resolves to is checked by the same lookup the
 * socket then connects to (guardedLookup, on a dedicated agent). A separate lookup before fetch() would not be enough,
 * because fetch() looks the name up again and could get a different answer.
 */
import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import { lookup } from "node:dns/promises";
import net from "node:net";
import { Agent, fetch as undiciFetch } from "undici";

const enforce = () => !!process.env.VERCEL || !!process.env.RAILWAY_ENVIRONMENT || process.env.NETGUARD === "1";

function privateV4(ip: string) {
  const [a, b] = ip.split(".").map(Number);
  return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19));
}
export function privateIp(ip: string) {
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

type Resolve = (host: string, cb: (err: NodeJS.ErrnoException | null, addresses: LookupAddress[]) => void) => void;
const systemResolve: Resolve = (host, cb) => dnsLookup(host, { all: true }, cb);

/**
 * A lookup for the socket: resolves the name and refuses it when any of its addresses isn't public, so the
 * address that was checked is the address that is connected to. Answers in either shape Node asks for.
 */
export function guardedLookup(resolve: Resolve = systemResolve) {
  return (host: string, options: any, cb: (...a: any[]) => void) => {
    if (typeof options === "function") { cb = options; options = {}; }
    resolve(host, (err, list) => {
      if (err) return cb(err);
      const fam = Number(options?.family) || 0;
      const addrs = (list || []).filter((a) => !fam || a.family === fam);
      if (!addrs.length || addrs.some((a) => privateIp(a.address))) {
        return cb(Object.assign(new UnsafeUrlError("כתובת לא נגישה"), { code: "EUNSAFEADDR" }));
      }
      if (options?.all) cb(null, addrs);
      else cb(null, addrs[0].address, addrs[0].family);
    });
  };
}

let agent: Agent | null = null;
const guardedAgent = () => (agent ??= new Agent({ connect: { lookup: guardedLookup() as any } }));

/** Throws if the link isn't a public http(s) address. (A first, friendly check; the connection checks again.) */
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

/** fetch() for user-given links: the address and every redirect are checked first, and the connection checks the address it uses. */
export async function safeFetch(url: string, init: RequestInit = {}, hops = 6): Promise<Response> {
  let cur = url;
  const dispatcher = enforce() ? guardedAgent() : undefined;
  for (let i = 0; i <= hops; i++) {
    await assertPublicUrl(cur);
    let r: Response;
    try {
      r = (await undiciFetch(cur, { ...(init as any), redirect: "manual", dispatcher })) as unknown as Response;
    } catch (e: any) {
      // refused by the connection's own check: the same friendly error as the first check
      if (e?.cause instanceof UnsafeUrlError || e?.cause?.code === "EUNSAFEADDR") throw new UnsafeUrlError("כתובת לא נגישה");
      throw e;
    }
    const loc = r.headers.get("location");
    if (r.status >= 300 && r.status < 400 && loc) { await r.body?.cancel().catch(() => {}); cur = new URL(loc, cur).toString(); continue; }
    if (cur !== url) Object.defineProperty(r, "url", { value: cur });
    return r;
  }
  throw new UnsafeUrlError("יותר מדי הפניות");
}
